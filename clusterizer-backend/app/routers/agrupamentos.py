import json
from collections import Counter
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..deps import Acesso, AcessoAtual, Db, Escrita
from ..models import Agrupamento, DescricaoSubmissao, Grupo, Submissao
from ..schemas import (
    AgrupamentoAlterar,
    AgrupamentoCriar,
    AgrupamentoDetalhe,
    AgrupamentoResumo,
    ComparacaoSaida,
    DescricaoEntrada,
    DescricaoSaida,
    DescricoesEntrada,
    GrupoAlterar,
    GrupoNome,
    GrupoSaida,
    LadoComparacao,
    SubmissaoResumo,
)
from ..services.comparacao import adjusted_rand_index, matriz_contingencia
from .exercicios import buscar_exercicio

router = APIRouter(prefix="/api", tags=["agrupamentos"])


def _carregar(db: Db, agrupamento_id: UUID, acesso: Acesso) -> Agrupamento:
    agrupamento = db.scalar(
        select(Agrupamento)
        .where(Agrupamento.id == agrupamento_id)
        .options(
            selectinload(Agrupamento.grupos).selectinload(Grupo.submissoes),
            selectinload(Agrupamento.descricoes).selectinload(DescricaoSubmissao.submissao),
        )
    )
    if agrupamento is None or not acesso.pode_ver(agrupamento.exercicio):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Agrupamento não encontrado.")
    return agrupamento


GruposVisiveis = list[tuple[Grupo, list[Submissao]]]


def _codigo_visivel(submissao: Submissao, acesso: Acesso) -> bool:
    return acesso.total or submissao.codigo_publico


def _grupos_visiveis(agrupamento: Agrupamento, acesso: Acesso) -> GruposVisiveis:
    pares = [
        (g, [s for s in g.submissoes if _codigo_visivel(s, acesso)])
        for g in agrupamento.grupos
    ]
    return [(g, subs) for g, subs in pares if subs or acesso.total]


def _contagem(grupos: GruposVisiveis) -> Counter:
    return Counter(s.id for _, subs in grupos for s in subs)


def _descricoes_visiveis(agrupamento: Agrupamento, acesso: Acesso) -> list[DescricaoSubmissao]:
    if acesso.total:
        return list(agrupamento.descricoes)
    em_grupo_oculto = {
        s.id for g in agrupamento.grupos if not g.rotulo_publico for s in g.submissoes
    }
    return [
        d
        for d in agrupamento.descricoes
        if d.submissao.codigo_publico and d.submissao_id not in em_grupo_oculto
    ]


def _rotulo_oculto(grupo: Grupo, acesso: Acesso) -> bool:
    return not acesso.total and not grupo.rotulo_publico


def _nome_do_grupo(grupo: Grupo, indice: int, acesso: Acesso) -> str:
    return f"Grupo {indice + 1}" if _rotulo_oculto(grupo, acesso) else grupo.nome


def _grupo_saida(
    grupo: Grupo, submissoes: list[Submissao], indice: int, acesso: Acesso
) -> GrupoSaida:
    oculto = _rotulo_oculto(grupo, acesso)
    return GrupoSaida(
        id=grupo.id,
        nome=_nome_do_grupo(grupo, indice, acesso),
        descricao=None if oculto else grupo.descricao,
        atende_ao_enunciado=None if oculto else grupo.atende_ao_enunciado,
        rotulo_publico=grupo.rotulo_publico,
        submissoes=[SubmissaoResumo.model_validate(s) for s in submissoes],
    )


def _detalhe(db: Db, agrupamento: Agrupamento, acesso: Acesso) -> AgrupamentoDetalhe:
    grupos = _grupos_visiveis(agrupamento, acesso)
    contagem = _contagem(grupos)
    todas = db.scalars(
        select(Submissao)
        .where(Submissao.exercicio_id == agrupamento.exercicio_id)
        .order_by(Submissao.identificador)
    ).all()
    visiveis = [s for s in todas if _codigo_visivel(s, acesso)]
    esconder_resposta = not acesso.total and (
        len(visiveis) < len(todas) or not all(g.rotulo_publico for g in agrupamento.grupos)
    )
    return AgrupamentoDetalhe(
        id=agrupamento.id,
        exercicio_id=agrupamento.exercicio_id,
        exercicio_titulo=agrupamento.exercicio.titulo,
        exercicio_enunciado=agrupamento.exercicio.enunciado,
        exercicio_publico=agrupamento.exercicio.publico,
        modelo=agrupamento.modelo,
        observacao=agrupamento.observacao,
        criado_em=agrupamento.criado_em,
        resposta_llm=None if esconder_resposta else agrupamento.resposta_llm,
        grupos=[_grupo_saida(g, subs, i, acesso) for i, (g, subs) in enumerate(grupos)],
        descricoes=sorted(
            (
                DescricaoSaida(
                    submissao_id=d.submissao_id,
                    identificador=d.submissao.identificador,
                    descricao=d.descricao,
                    atende_ao_enunciado=d.atende_ao_enunciado,
                )
                for d in _descricoes_visiveis(agrupamento, acesso)
            ),
            key=lambda d: d.identificador,
        ),
        nao_agrupadas=[
            SubmissaoResumo.model_validate(s) for s in visiveis if contagem[s.id] == 0
        ],
        duplicadas=[
            SubmissaoResumo.model_validate(s) for s in visiveis if contagem[s.id] > 1
        ],
    )


@router.get(
    "/exercicios/{exercicio_id}/agrupamentos", response_model=list[AgrupamentoResumo]
)
def listar_agrupamentos(exercicio_id: UUID, db: Db, acesso: AcessoAtual):
    buscar_exercicio(db, exercicio_id, acesso)
    agrupamentos = db.scalars(
        select(Agrupamento)
        .where(Agrupamento.exercicio_id == exercicio_id)
        .order_by(Agrupamento.criado_em.desc(), Agrupamento.id.desc())
        .options(
            selectinload(Agrupamento.grupos).selectinload(Grupo.submissoes),
            selectinload(Agrupamento.descricoes).selectinload(DescricaoSubmissao.submissao),
        )
    ).all()

    def resumo(a: Agrupamento) -> AgrupamentoResumo:
        grupos = _grupos_visiveis(a, acesso)
        return AgrupamentoResumo(
            id=a.id,
            exercicio_id=a.exercicio_id,
            modelo=a.modelo,
            observacao=a.observacao,
            criado_em=a.criado_em,
            n_grupos=len(grupos),
            n_rotulos_publicos=sum(g.rotulo_publico for g, _ in grupos),
            n_agrupadas=len(_contagem(grupos)),
            n_descricoes=len(_descricoes_visiveis(a, acesso)),
        )

    return [resumo(a) for a in agrupamentos
    ]


@router.post(
    "/agrupamentos",
    response_model=AgrupamentoDetalhe,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Escrita],
)
def criar_agrupamento(dados: AgrupamentoCriar, db: Db, acesso: AcessoAtual):
    """Recebe o resultado do agrupamento (ex.: enviado pelo n8n).

    Os grupos referenciam as submissões pelo `identificador`. Se o LLM devolver
    algum identificador que não existe no exercício, nada é salvo e a resposta (422)
    lista os identificadores desconhecidos.
    """
    exercicio = buscar_exercicio(db, dados.exercicio_id, acesso)
    submissoes = _submissoes_por_identificador(db, exercicio.id)
    _validar_identificadores(
        submissoes,
        [i for g in dados.grupos for i in g.submissoes]
        + [d.identificador for d in dados.descricoes],
    )

    resposta = dados.resposta_llm
    if isinstance(resposta, str):
        try:
            resposta = json.loads(resposta)
        except ValueError:
            pass

    agrupamento = Agrupamento(
        exercicio=exercicio,
        modelo=dados.modelo,
        observacao=dados.observacao,
        resposta_llm=resposta,
    )
    for ordem, g in enumerate(dados.grupos):
        membros = dict.fromkeys(g.submissoes)
        agrupamento.grupos.append(
            Grupo(
                nome=g.nome,
                descricao=g.descricao,
                atende_ao_enunciado=g.atende_ao_enunciado,
                ordem=ordem,
                submissoes=[submissoes[i] for i in membros],
            )
        )
    agrupamento.descricoes = _novas_descricoes(submissoes, dados.descricoes)
    db.add(agrupamento)
    db.commit()
    return _detalhe(db, _carregar(db, agrupamento.id, acesso), acesso)


@router.put(
    "/agrupamentos/{agrupamento_id}/descricoes",
    response_model=AgrupamentoDetalhe,
    dependencies=[Escrita],
)
def substituir_descricoes(
    agrupamento_id: UUID, dados: DescricoesEntrada, db: Db, acesso: AcessoAtual
):
    """Guarda (substituindo as anteriores) as descrições da IA usadas no agrupamento.

    Aceita a lista no formato do LLM: `[{"data": [{"codigo_id", "descricao",
    "atende_ao_enunciado"}]}]`.
    """
    agrupamento = _carregar(db, agrupamento_id, acesso)
    submissoes = _submissoes_por_identificador(db, agrupamento.exercicio_id)
    _validar_identificadores(submissoes, [d.identificador for d in dados.descricoes])
    agrupamento.descricoes.clear()
    db.flush()
    agrupamento.descricoes.extend(_novas_descricoes(submissoes, dados.descricoes))
    db.commit()
    db.expire_all()
    return _detalhe(db, _carregar(db, agrupamento.id, acesso), acesso)


def _submissoes_por_identificador(db: Db, exercicio_id: UUID) -> dict[str, Submissao]:
    return {
        s.identificador: s
        for s in db.scalars(select(Submissao).where(Submissao.exercicio_id == exercicio_id))
    }


def _validar_identificadores(submissoes: dict[str, Submissao], ids: list[str]) -> None:
    desconhecidos = sorted({i for i in ids if i not in submissoes})
    if desconhecidos:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            {
                "mensagem": "Identificadores que não existem neste exercício.",
                "identificadores": desconhecidos,
            },
        )


def _novas_descricoes(
    submissoes: dict[str, Submissao], descricoes: list[DescricaoEntrada]
) -> list[DescricaoSubmissao]:
    por_id = {d.identificador: d for d in descricoes}
    return [
        DescricaoSubmissao(
            submissao=submissoes[i],
            descricao=d.descricao,
            atende_ao_enunciado=d.atende_ao_enunciado,
        )
        for i, d in por_id.items()
    ]


@router.get("/agrupamentos/comparar", response_model=ComparacaoSaida)
def comparar_agrupamentos(
    db: Db,
    acesso: AcessoAtual,
    a: UUID = Query(description="id do primeiro agrupamento"),
    b: UUID = Query(description="id do segundo agrupamento"),
):
    agr_a, agr_b = _carregar(db, a, acesso), _carregar(db, b, acesso)
    if agr_a.exercicio_id != agr_b.exercicio_id:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Só é possível comparar agrupamentos do mesmo exercício.",
        )

    grupos_a, grupos_b = _grupos_visiveis(agr_a, acesso), _grupos_visiveis(agr_b, acesso)

    def rotulos(grupos: GruposVisiveis) -> dict[UUID, int]:
        contagem = _contagem(grupos)
        return {
            s.id: indice
            for indice, (_, subs) in enumerate(grupos)
            for s in subs
            if contagem[s.id] == 1
        }

    rot_a, rot_b = rotulos(grupos_a), rotulos(grupos_b)
    matriz = matriz_contingencia(rot_a, rot_b, len(grupos_a), len(grupos_b))

    def lado(agr: Agrupamento, grupos: GruposVisiveis) -> LadoComparacao:
        return LadoComparacao(
            id=agr.id,
            modelo=agr.modelo,
            criado_em=agr.criado_em,
            grupos=[
                GrupoNome(id=g.id, nome=_nome_do_grupo(g, i, acesso))
                for i, (g, _) in enumerate(grupos)
            ],
        )

    return ComparacaoSaida(
        a=lado(agr_a, grupos_a),
        b=lado(agr_b, grupos_b),
        matriz=matriz,
        ari=adjusted_rand_index(matriz),
        n_comparadas=len(rot_a.keys() & rot_b.keys()),
    )


@router.get("/agrupamentos/{agrupamento_id}", response_model=AgrupamentoDetalhe)
def obter_agrupamento(agrupamento_id: UUID, db: Db, acesso: AcessoAtual):
    return _detalhe(db, _carregar(db, agrupamento_id, acesso), acesso)


@router.patch(
    "/agrupamentos/{agrupamento_id}",
    response_model=AgrupamentoDetalhe,
    dependencies=[Escrita],
)
def alterar_agrupamento(
    agrupamento_id: UUID, dados: AgrupamentoAlterar, db: Db, acesso: AcessoAtual
):
    """Torna públicos (ou esconde) de uma vez os rótulos de todos os grupos."""
    agrupamento = _carregar(db, agrupamento_id, acesso)
    for grupo in agrupamento.grupos:
        grupo.rotulo_publico = dados.rotulos_publicos
    db.commit()
    return _detalhe(db, agrupamento, acesso)


@router.patch("/grupos/{grupo_id}", response_model=GrupoSaida, dependencies=[Escrita])
def alterar_grupo(grupo_id: UUID, dados: GrupoAlterar, db: Db, acesso: AcessoAtual):
    """Define se o rótulo deste grupo aparece para quem não está logado."""
    grupo = db.get(Grupo, grupo_id)
    if grupo is None or not acesso.pode_ver(grupo.agrupamento.exercicio):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Grupo não encontrado.")
    grupo.rotulo_publico = dados.rotulo_publico
    db.commit()
    return _grupo_saida(
        grupo, grupo.submissoes, grupo.agrupamento.grupos.index(grupo), acesso
    )


@router.delete(
    "/agrupamentos/{agrupamento_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Escrita],
)
def remover_agrupamento(agrupamento_id: UUID, db: Db, acesso: AcessoAtual):
    db.delete(_carregar(db, agrupamento_id, acesso))
    db.commit()
