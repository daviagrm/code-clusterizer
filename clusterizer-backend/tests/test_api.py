import os

# Os testes usam SQLite em memória; precisa ser definido antes de importar o app.
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["API_KEY"] = "segredo"

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app
from app.services.comparacao import adjusted_rand_index

CHAVE = {"X-API-Key": "segredo"}


@pytest.fixture
def cliente():
    Base.metadata.drop_all(engine)
    with TestClient(app) as c:
        yield c


def _preparar(cliente) -> int:
    ex = cliente.post("/api/exercicios", json={"titulo": "Inverter lista"}, headers=CHAVE)
    assert ex.status_code == 201
    eid = ex.json()["id"]
    subs = [{"identificador": f"S{i}", "codigo": f"int main(){{return {i};}}"} for i in range(1, 5)]
    r = cliente.post(f"/api/exercicios/{eid}/submissoes", json=subs, headers=CHAVE)
    assert r.json() == {"criadas": 4, "atualizadas": 0}
    return eid


def test_escrita_exige_chave(cliente):
    assert cliente.post("/api/exercicios", json={"titulo": "x"}).status_code == 401


def test_fluxo_completo(cliente):
    eid = _preparar(cliente)

    # reimportar atualiza em vez de duplicar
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
    assert det["resposta_llm"] == {"grupos": []}  # texto JSON vira objeto
    assert [s["identificador"] for s in det["nao_agrupadas"]] == ["S4"]
    assert [s["identificador"] for s in det["duplicadas"]] == ["S2"]
    aid = det["id"]

    lista = cliente.get(f"/api/exercicios/{eid}/agrupamentos").json()
    assert lista[0]["n_grupos"] == 2 and lista[0]["n_agrupadas"] == 3

    ex = cliente.get(f"/api/exercicios/{eid}").json()
    assert ex["n_submissoes"] == 4 and ex["n_agrupamentos"] == 1

    sid = det["grupos"][0]["submissoes"][0]["id"]
    assert cliente.get(f"/api/submissoes/{sid}").json()["codigo"] == "novo"

    # comparação de um agrupamento com ele mesmo: ARI = 1
    comp = cliente.get(f"/api/agrupamentos/comparar?a={aid}&b={aid}").json()
    assert comp["ari"] == 1.0
    assert comp["n_comparadas"] == 2  # S1 e S3 (S2 duplicada, S4 fora)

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
    """O JSON do LLM (rotulo/codigos/atende_ao_enunciado) é aceito como está."""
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


def test_descricoes_da_ia(cliente):
    """As descrições individuais (formato do LLM: [{"data": [...]}]) ficam no agrupamento."""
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

    # identificador desconhecido nas descrições: nada é salvo
    r = cliente.put(
        f"/api/agrupamentos/{aid}/descricoes",
        json={"descricoes": [{"codigo_id": "S99", "descricao": "x"}]},
        headers=CHAVE,
    )
    assert r.status_code == 422
    assert r.json()["detail"]["identificadores"] == ["S99"]

    # PUT substitui as anteriores (inclusive de códigos que já tinham descrição)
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
    assert cliente.put(f"/api/agrupamentos/{aid}/descricoes", json={"descricoes": []}).status_code == 401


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
    # Exemplo clássico: [0,0,1,1] vs [0,0,1,2] -> ARI = 0,571428...
    matriz = [[2, 0, 0], [0, 1, 1]]
    assert abs(adjusted_rand_index(matriz) - 4 / 7) < 1e-9
