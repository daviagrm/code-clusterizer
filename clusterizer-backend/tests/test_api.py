import json
import os
import uuid
from datetime import UTC, datetime, timedelta

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["API_KEY"] = "segredo"

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.models import Sessao, Usuario
from app.seguranca import hash_senha, limite_login
from app.services.comparacao import adjusted_rand_index

CHAVE = {"X-API-Key": "segredo"}


@pytest.fixture
def cliente():
    Base.metadata.drop_all(engine)
    limite_login._falhas.clear()
    with TestClient(app, headers=CHAVE) as c:
        yield c


@pytest.fixture
def anonimo(cliente):
    return TestClient(app)


def _novo_cliente() -> TestClient:
    return TestClient(app)


def _criar_usuario(email="ana@exemplo.com", senha="senha-da-ana", admin=False) -> None:
    with SessionLocal() as db:
        db.add(Usuario(email=email, nome=email.split("@")[0], senha_hash=hash_senha(senha), admin=admin))
        db.commit()


def _entrar(email="ana@exemplo.com", senha="senha-da-ana") -> TestClient:
    c = _novo_cliente()
    r = c.post("/api/auth/login", json={"email": email, "senha": senha})
    assert r.status_code == 200, r.text
    return c


def _preparar(cliente) -> str:
    ex = cliente.post("/api/exercicios", json={"titulo": "Inverter lista"}, headers=CHAVE)
    assert ex.status_code == 201
    eid = ex.json()["id"]
    subs = [{"identificador": f"S{i}", "codigo": f"int main(){{return {i};}}"} for i in range(1, 5)]
    r = cliente.post(f"/api/exercicios/{eid}/submissoes", json=subs, headers=CHAVE)
    assert r.json() == {"criadas": 4, "atualizadas": 0}
    return eid


def test_ids_sao_uuid(cliente):
    eid = _preparar(cliente)
    assert uuid.UUID(eid).version == 4
    sid = cliente.get(f"/api/exercicios/{eid}/submissoes").json()[0]["id"]
    assert uuid.UUID(sid)
    assert cliente.get("/api/exercicios/1").status_code == 422
    assert cliente.get(f"/api/exercicios/{uuid.uuid4()}").status_code == 404
    assert cliente.get(f"/api/agrupamentos/{uuid.uuid4()}").status_code == 404


def test_escrita_exige_chave(anonimo):
    assert anonimo.post("/api/exercicios", json={"titulo": "x"}).status_code == 401
    errada = {"X-API-Key": "errada"}
    assert anonimo.post("/api/exercicios", json={"titulo": "x"}, headers=errada).status_code == 401


def test_fluxo_completo(cliente):
    eid = _preparar(cliente)

    r = cliente.post(
        f"/api/exercicios/{eid}/submissoes",
        json=[{"identificador": "S1", "codigo": "novo"}],
        headers=CHAVE,
    )
    assert r.json() == {"criadas": 0, "atualizadas": 1}

    corpo = {
        "exercicio_id": eid,
        "modelo": "modelo-a",
        "resposta_llm": '{"grupos": []}',
        "grupos": [
            {"nome": "Iterativa", "descricao": "laço", "submissoes": ["S1", "S2"]},
            {"nome": "Recursiva", "submissoes": ["S3", "S2"]},
        ],
    }
    r = cliente.post("/api/agrupamentos", json=corpo, headers=CHAVE)
    assert r.status_code == 201, r.text
    det = r.json()
    assert det["resposta_llm"] == {"grupos": []}
    assert [s["identificador"] for s in det["nao_agrupadas"]] == ["S4"]
    assert [s["identificador"] for s in det["duplicadas"]] == ["S2"]
    aid = det["id"]

    lista = cliente.get(f"/api/exercicios/{eid}/agrupamentos").json()
    assert lista[0]["n_grupos"] == 2 and lista[0]["n_agrupadas"] == 3

    ex = cliente.get(f"/api/exercicios/{eid}").json()
    assert ex["n_submissoes"] == 4 and ex["n_agrupamentos"] == 1

    sid = det["grupos"][0]["submissoes"][0]["id"]
    assert cliente.get(f"/api/submissoes/{sid}").json()["codigo"] == "novo"

    comp = cliente.get(f"/api/agrupamentos/comparar?a={aid}&b={aid}").json()
    assert comp["ari"] == 1.0
    assert comp["n_comparadas"] == 2

    assert cliente.delete(f"/api/agrupamentos/{aid}", headers=CHAVE).status_code == 204
    assert cliente.get(f"/api/agrupamentos/{aid}").status_code == 404

    assert cliente.delete(f"/api/exercicios/{eid}", headers=CHAVE).status_code == 204
    assert cliente.get("/api/exercicios").json() == []


def test_identificador_desconhecido(cliente):
    eid = _preparar(cliente)
    corpo = {
        "exercicio_id": eid,
        "modelo": "m",
        "grupos": [{"nome": "G", "submissoes": ["S1", "S99"]}],
    }
    r = cliente.post("/api/agrupamentos", json=corpo, headers=CHAVE)
    assert r.status_code == 422
    assert r.json()["detail"]["identificadores"] == ["S99"]


def test_formato_do_llm(cliente):
    eid = _preparar(cliente)
    corpo = {
        "exercicio_id": eid,
        "modelo": "gpt",
        "grupos": [
            {"rotulo": "Início", "descricao": "d", "atende_ao_enunciado": True, "codigos": ["S1", "S2"]},
            {"rotulo": "Final", "atende_ao_enunciado": False, "codigos": ["S3"]},
            {"nome": "Sem avaliação", "submissoes": ["S4"]},
        ],
    }
    r = cliente.post("/api/agrupamentos", json=corpo, headers=CHAVE)
    assert r.status_code == 201, r.text
    grupos = r.json()["grupos"]
    assert [g["nome"] for g in grupos] == ["Início", "Final", "Sem avaliação"]
    assert [g["atende_ao_enunciado"] for g in grupos] == [True, False, None]
    assert [len(g["submissoes"]) for g in grupos] == [2, 1, 1]


def test_descricoes_da_ia(cliente, anonimo):
    eid = _preparar(cliente)
    corpo = {
        "exercicio_id": eid,
        "modelo": "gpt",
        "grupos": [{"rotulo": "G", "codigos": ["S1", "S2"]}],
        "descricoes": [
            {
                "data": [
                    {"codigo_id": "S2", "descricao": "recursiva", "atende_ao_enunciado": False},
                    {"codigo_id": "S1", "descricao": "iterativa", "atende_ao_enunciado": True},
                ]
            }
        ],
    }
    r = cliente.post("/api/agrupamentos", json=corpo, headers=CHAVE)
    assert r.status_code == 201, r.text
    det = r.json()
    aid = det["id"]
    assert [(d["identificador"], d["descricao"], d["atende_ao_enunciado"]) for d in det["descricoes"]] == [
        ("S1", "iterativa", True),
        ("S2", "recursiva", False),
    ]
    assert cliente.get(f"/api/exercicios/{eid}/agrupamentos").json()[0]["n_descricoes"] == 2

    r = cliente.put(
        f"/api/agrupamentos/{aid}/descricoes",
        json={"descricoes": [{"codigo_id": "S99", "descricao": "x"}]},
        headers=CHAVE,
    )
    assert r.status_code == 422
    assert r.json()["detail"]["identificadores"] == ["S99"]

    r = cliente.put(
        f"/api/agrupamentos/{aid}/descricoes",
        json={"descricoes": {"data": [{"codigo_id": "S1", "descricao": "nova"}, {"identificador": "S3", "descricao": "outra"}]}},
        headers=CHAVE,
    )
    assert r.status_code == 200, r.text
    assert [(d["identificador"], d["descricao"]) for d in r.json()["descricoes"]] == [
        ("S1", "nova"),
        ("S3", "outra"),
    ]
    assert cliente.get(f"/api/agrupamentos/{aid}").json()["descricoes"][0]["descricao"] == "nova"
    r = anonimo.put(f"/api/agrupamentos/{aid}/descricoes", json={"descricoes": [{"codigo_id": "S1", "descricao": "x"}]})
    assert r.status_code == 401


def test_comparar_exercicios_diferentes(cliente):
    e1, e2 = _preparar(cliente), _preparar(cliente)
    ids = []
    for eid in (e1, e2):
        r = cliente.post(
            "/api/agrupamentos",
            json={"exercicio_id": eid, "modelo": "m", "grupos": [{"nome": "G", "submissoes": ["S1"]}]},
            headers=CHAVE,
        )
        ids.append(r.json()["id"])
    r = cliente.get(f"/api/agrupamentos/comparar?a={ids[0]}&b={ids[1]}")
    assert r.status_code == 400


def test_ari_conhecido():
    matriz = [[2, 0, 0], [0, 1, 1]]
    assert abs(adjusted_rand_index(matriz) - 4 / 7) < 1e-9


def _exercicio_com_agrupamento(cliente) -> tuple[str, str, str]:
    eid = _preparar(cliente)
    r = cliente.post(
        "/api/agrupamentos",
        json={"exercicio_id": eid, "modelo": "m", "grupos": [{"nome": "G", "submissoes": ["S1", "S2"]}]},
    )
    det = r.json()
    return eid, det["id"], det["grupos"][0]["submissoes"][0]["id"]


def test_privado_so_com_login(cliente, anonimo):
    eid, aid, sid = _exercicio_com_agrupamento(cliente)
    assert cliente.get(f"/api/exercicios/{eid}").json()["publico"] is False
    assert anonimo.get("/api/exercicios").json() == []
    for caminho in (
        f"/api/exercicios/{eid}",
        f"/api/exercicios/{eid}/submissoes",
        f"/api/exercicios/{eid}/agrupamentos",
        f"/api/agrupamentos/{aid}",
        f"/api/agrupamentos/comparar?a={aid}&b={aid}",
        f"/api/submissoes/{sid}",
    ):
        assert anonimo.get(caminho).status_code == 404, caminho


def test_exercicio_publico(cliente, anonimo):
    eid, aid, sid = _exercicio_com_agrupamento(cliente)
    privado = _preparar(cliente)
    assert anonimo.patch(f"/api/exercicios/{eid}", json={"publico": True}).status_code == 401

    r = cliente.patch(f"/api/exercicios/{eid}", json={"publico": True})
    assert r.status_code == 200 and r.json()["publico"] is True

    assert [e["id"] for e in anonimo.get("/api/exercicios").json()] == [eid]
    assert anonimo.get(f"/api/exercicios/{privado}").status_code == 404
    assert anonimo.get(f"/api/exercicios/{eid}/agrupamentos").json()[0]["id"] == aid
    assert anonimo.get(f"/api/agrupamentos/{aid}").status_code == 200
    assert anonimo.get(f"/api/submissoes/{sid}").json()["codigo"]
    assert anonimo.delete(f"/api/agrupamentos/{aid}").status_code == 401
    assert anonimo.delete(f"/api/exercicios/{eid}").status_code == 401
    r = anonimo.post(f"/api/exercicios/{eid}/submissoes", json=[{"identificador": "X", "codigo": "x"}])
    assert r.status_code == 401
    assert len(cliente.get("/api/exercicios").json()) == 2

    cliente.patch(f"/api/exercicios/{eid}", json={"publico": False})
    assert anonimo.get(f"/api/agrupamentos/{aid}").status_code == 404


def test_rotulos_e_codigos_privados(cliente, anonimo):
    eid = _preparar(cliente)
    r = cliente.post(
        "/api/agrupamentos",
        json={
            "exercicio_id": eid,
            "modelo": "m",
            "resposta_llm": {"segredo": "Usa recursão"},
            "grupos": [
                {"nome": "Usa recursão", "descricao": "chama a si mesma", "atende_ao_enunciado": True, "submissoes": ["S1"]},
                {"nome": "Usa laço", "submissoes": ["S2", "S3"]},
            ],
            "descricoes": [
                {"identificador": "S1", "descricao": "recursiva", "atende_ao_enunciado": True},
                {"identificador": "S2", "descricao": "com for"},
                {"identificador": "S3", "descricao": "com while"},
            ],
        },
    )
    det = r.json()
    aid = det["id"]
    g1, g2 = det["grupos"][0]["id"], det["grupos"][1]["id"]
    s1, s2, s3 = (s["id"] for g in det["grupos"] for s in g["submissoes"])
    assert all(g["rotulo_publico"] for g in det["grupos"])
    assert all(s["codigo_publico"] for g in det["grupos"] for s in g["submissoes"])
    cliente.patch(f"/api/exercicios/{eid}", json={"publico": True})
    assert anonimo.patch(f"/api/grupos/{g1}", json={"rotulo_publico": False}).status_code == 401
    assert anonimo.patch(f"/api/submissoes/{s1}", json={"codigo_publico": False}).status_code == 401

    r = cliente.patch(f"/api/grupos/{g1}", json={"rotulo_publico": False})
    assert r.status_code == 200 and r.json()["nome"] == "Usa recursão" and r.json()["rotulo_publico"] is False

    visto = anonimo.get(f"/api/agrupamentos/{aid}").json()
    assert "recurs" not in json.dumps(visto, ensure_ascii=False).lower()
    assert [g["nome"] for g in visto["grupos"]] == ["Grupo 1", "Usa laço"]
    assert visto["grupos"][0]["descricao"] is None and visto["grupos"][0]["atende_ao_enunciado"] is None
    assert [len(g["submissoes"]) for g in visto["grupos"]] == [1, 2]
    assert [d["identificador"] for d in visto["descricoes"]] == ["S2", "S3"]
    assert visto["resposta_llm"] is None
    comparacao = anonimo.get(f"/api/agrupamentos/comparar?a={aid}&b={aid}").json()
    assert [g["nome"] for g in comparacao["a"]["grupos"]] == ["Grupo 1", "Usa laço"]
    assert cliente.get(f"/api/agrupamentos/{aid}").json()["grupos"][0]["nome"] == "Usa recursão"
    assert anonimo.get(f"/api/exercicios/{eid}/agrupamentos").json()[0]["n_rotulos_publicos"] == 1

    cliente.patch(f"/api/grupos/{g1}", json={"rotulo_publico": True})
    r = cliente.patch(f"/api/submissoes/{s2}", json={"codigo_publico": False})
    assert r.status_code == 200 and r.json()["codigo_publico"] is False
    assert anonimo.get(f"/api/submissoes/{s2}").status_code == 404
    assert anonimo.get(f"/api/submissoes/{s3}").json()["codigo"]
    assert cliente.get(f"/api/submissoes/{s2}").json()["codigo"]
    visto = anonimo.get(f"/api/agrupamentos/{aid}").json()
    assert "S2" not in json.dumps(visto) and s2 not in json.dumps(visto)
    assert [[s["identificador"] for s in g["submissoes"]] for g in visto["grupos"]] == [["S1"], ["S3"]]
    assert [s["identificador"] for s in visto["nao_agrupadas"]] == ["S4"]
    assert [d["identificador"] for d in visto["descricoes"]] == ["S1", "S3"]
    assert visto["resposta_llm"] is None
    assert [s["identificador"] for s in anonimo.get(f"/api/exercicios/{eid}/submissoes").json()] == ["S1", "S3", "S4"]
    assert anonimo.get(f"/api/exercicios/{eid}").json()["n_submissoes"] == 3
    assert cliente.get(f"/api/exercicios/{eid}").json()["n_submissoes"] == 4
    resumo = anonimo.get(f"/api/exercicios/{eid}/agrupamentos").json()[0]
    assert (resumo["n_agrupadas"], resumo["n_descricoes"]) == (2, 2)
    assert cliente.get(f"/api/agrupamentos/{aid}").json()["grupos"][1]["submissoes"][0]["identificador"] == "S2"

    cliente.patch(f"/api/submissoes/{s1}", json={"codigo_publico": False})
    visto = anonimo.get(f"/api/agrupamentos/{aid}").json()
    assert [g["nome"] for g in visto["grupos"]] == ["Usa laço"]
    assert anonimo.get(f"/api/exercicios/{eid}/agrupamentos").json()[0]["n_grupos"] == 1
    comparacao = anonimo.get(f"/api/agrupamentos/comparar?a={aid}&b={aid}").json()
    assert comparacao["matriz"] == [[1]] and comparacao["n_comparadas"] == 1

    r = cliente.patch(f"/api/exercicios/{eid}/submissoes", json={"codigo_publico": False, "ids": [s1, s3]})
    assert [s["codigo_publico"] for s in r.json()] == [False, False, False, True]
    r = cliente.patch(f"/api/exercicios/{eid}/submissoes", json={"codigo_publico": True})
    assert all(s["codigo_publico"] for s in r.json())

    r = cliente.patch(f"/api/agrupamentos/{aid}", json={"rotulos_publicos": False})
    assert not any(g["rotulo_publico"] for g in r.json()["grupos"])
    assert [g["nome"] for g in anonimo.get(f"/api/agrupamentos/{aid}").json()["grupos"]] == ["Grupo 1", "Grupo 2"]
    cliente.patch(f"/api/agrupamentos/{aid}", json={"rotulos_publicos": True})
    assert anonimo.get(f"/api/agrupamentos/{aid}").json()["resposta_llm"] == {"segredo": "Usa recursão"}

    outro = _preparar(cliente)
    sid_outro = cliente.get(f"/api/exercicios/{outro}/submissoes").json()[0]["id"]
    cliente.patch(f"/api/exercicios/{eid}/submissoes", json={"codigo_publico": False, "ids": [sid_outro]})
    assert cliente.get(f"/api/submissoes/{sid_outro}").json()["codigo_publico"] is True


def test_login_e_logout(cliente, anonimo):
    eid = _preparar(cliente)
    _criar_usuario()
    errado = anonimo.post("/api/auth/login", json={"email": "ana@exemplo.com", "senha": "outra-senha"})
    assert errado.status_code == 401
    sem_conta = anonimo.post("/api/auth/login", json={"email": "ninguem@exemplo.com", "senha": "x"})
    assert sem_conta.status_code == 401
    assert errado.json() == sem_conta.json()
    assert anonimo.get("/api/auth/eu").status_code == 401

    ana = _entrar(email="  ANA@exemplo.com ")
    token = ana.cookies["sessao"]
    assert ana.get("/api/auth/eu").json()["email"] == "ana@exemplo.com"
    assert ana.get(f"/api/exercicios/{eid}").status_code == 200
    assert ana.post("/api/exercicios", json={"titulo": "Novo"}).status_code == 201
    with SessionLocal() as db:
        assert db.query(Sessao).one().token_hash != token

    assert ana.post("/api/auth/logout").status_code == 204
    assert ana.get("/api/auth/eu").status_code == 401
    velho = _novo_cliente()
    velho.cookies.set("sessao", token)
    assert velho.get("/api/auth/eu").status_code == 401


def test_sessao_expirada(cliente):
    _criar_usuario()
    ana = _entrar()
    with SessionLocal() as db:
        db.query(Sessao).update({Sessao.expira_em: datetime.now(UTC) - timedelta(minutes=1)})
        db.commit()
    assert ana.get("/api/auth/eu").status_code == 401


def test_limite_de_tentativas(cliente, anonimo):
    _criar_usuario()
    for _ in range(5):
        anonimo.post("/api/auth/login", json={"email": "ana@exemplo.com", "senha": "errada!!"})
    r = anonimo.post("/api/auth/login", json={"email": "ana@exemplo.com", "senha": "senha-da-ana"})
    assert r.status_code == 429


def test_trocar_senha(cliente):
    _criar_usuario()
    aqui, outro_navegador = _entrar(), _entrar()
    r = aqui.put("/api/auth/senha", json={"senha_atual": "errada", "senha_nova": "nova-senha-1"})
    assert r.status_code == 400
    r = aqui.put("/api/auth/senha", json={"senha_atual": "senha-da-ana", "senha_nova": "curta"})
    assert r.status_code == 422
    r = aqui.put("/api/auth/senha", json={"senha_atual": "senha-da-ana", "senha_nova": "nova-senha-1"})
    assert r.status_code == 204
    assert aqui.get("/api/auth/eu").status_code == 200
    assert outro_navegador.get("/api/auth/eu").status_code == 401
    assert _novo_cliente().post("/api/auth/login", json={"email": "ana@exemplo.com", "senha": "senha-da-ana"}).status_code == 401
    _entrar(senha="nova-senha-1")


def test_admin_gerencia_usuarios(cliente):
    _criar_usuario("admin@exemplo.com", "senha-do-admin", admin=True)
    admin = _entrar("admin@exemplo.com", "senha-do-admin")
    meu_id = admin.get("/api/auth/eu").json()["id"]

    r = admin.post("/api/usuarios", json={"email": "Bia@Exemplo.com", "nome": "Bia", "senha": "senha-da-bia"})
    assert r.status_code == 201, r.text
    bia_id = r.json()["id"]
    assert r.json()["email"] == "bia@exemplo.com" and r.json()["admin"] is False
    r = admin.post("/api/usuarios", json={"email": "bia@exemplo.com", "nome": "B", "senha": "12345678"})
    assert r.status_code == 409
    r = admin.post("/api/usuarios", json={"email": "sem-arroba", "nome": "B", "senha": "12345678"})
    assert r.status_code == 422

    bia = _entrar("bia@exemplo.com", "senha-da-bia")
    assert bia.get("/api/usuarios").status_code == 403
    assert bia.post("/api/usuarios", json={"email": "c@d.com", "nome": "C", "senha": "12345678"}).status_code == 403

    assert admin.patch(f"/api/usuarios/{meu_id}", json={"admin": False}).status_code == 400
    assert admin.patch(f"/api/usuarios/{meu_id}", json={"ativo": False}).status_code == 400
    assert admin.delete(f"/api/usuarios/{meu_id}").status_code == 400

    assert admin.patch(f"/api/usuarios/{bia_id}", json={"ativo": False}).json()["ativo"] is False
    assert bia.get("/api/auth/eu").status_code == 401
    r = _novo_cliente().post("/api/auth/login", json={"email": "bia@exemplo.com", "senha": "senha-da-bia"})
    assert r.status_code == 403

    admin.patch(f"/api/usuarios/{bia_id}", json={"ativo": True, "senha": "senha-nova-bia"})
    _entrar("bia@exemplo.com", "senha-nova-bia")

    assert len(admin.get("/api/usuarios").json()) == 2
    assert admin.delete(f"/api/usuarios/{bia_id}").status_code == 204
    assert len(admin.get("/api/usuarios").json()) == 1


def test_chave_nao_e_usuario(cliente):
    assert cliente.get("/api/auth/eu").status_code == 401
    assert cliente.get("/api/usuarios").status_code == 401
