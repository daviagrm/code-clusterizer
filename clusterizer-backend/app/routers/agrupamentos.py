import json
from collections import Counter

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..deps import Db, Escrita
from ..models import Agrupamento, DescricaoSubmissao, Grupo, Submissao
from ..schemas import (
    AgrupamentoCriar,
    AgrupamentoDetalhe,
    AgrupamentoResumo,
    ComparacaoSaida,
    DescricaoEntrada,
    DescricaoSaida,
    DescricoesEntrada,
    GrupoNome,
    GrupoSaida,
    LadoComparacao,
    SubmissaoResumo,
)
from ..services.comparacao import adjusted_rand_index, matriz_contingencia
from .exercicios import buscar_exercicio

router = APIRouter(prefix="/api", tags=["agrupamentos"])


def _carregar(db: Db, agrupamento_id: int) -> Agrupamento:
    agrupamento = db.scalar(
        select(Agrupamento)
        .where(Agrupamento.id == agrupamento_id)
        .options(
            selectinload(Agrupamento.grupos).selectinload(Grupo.submissoes),
            selectinload(Agrupamento.descricoes).selectinload(DescricaoSubmissao.submissao),
        )
    )
    if agrupamento is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Agrupamento não encontrado.")
    return agrupamento


def _contagem(agrupamento: Agrupamento) -> Counter:
    """Quantas vezes cada submissão aparece nos grupos do agrupamento."""
    return Counter(s.id for g in agrupamento.grupos for s in g.submissoes)


def _detalhe(db: Db, agrupamento: Agrupamento) -> AgrupamentoDetalhe:
    contagem = _contagem(agrupamento)
    todas = db.scalars(
        select(Submissao)
        .where(Submissao.exercicio_id == agrupamento.exercicio_id)
        .order_by(Submissao.identificador)
    ).all()
    return AgrupamentoDetalhe(
        id=agrupamento.id,
        exercicio_id=agrupamento.exercicio_id,
        exercicio_titulo=agrupamento.exercicio.titulo,
        modelo=agrupamento.modelo,
        observacao=agrupamento.observacao,
        criado_em=agrupamento.criado_em,
        resposta_llm=agrupamento.resposta_llm,
        grupos=[
            GrupoSaida(
                id=g.id,
                nome=g.nome,
                descricao=g.descricao,
                atende_ao_enunciado=g.atende_ao_enunciado,
                submissoes=[SubmissaoResumo.model_validate(s) for s in g.submissoes],
            )
            for g in agrupamento.grupos
        ],
        descricoes=sorted(
            (
                DescricaoSaida(
                    submissao_id=d.submissao_id,
                    identificador=d.submissao.identificador,
                    descricao=d.descricao,
                    atende_ao_enunciado=d.atende_ao_enunciado,
                )
                for d in agrupamento.descricoes
            ),
            key=lambda d: d.identificador,
        ),
        nao_agrupadas=[
            SubmissaoResumo.model_validate(s) for s in todas if contagem[s.id] == 0
        ],
        duplicadas=[
            SubmissaoResumo.model_validate(s) for s in todas if contagem[s.id] > 1
        ],
    )


@router.get(
    "/exercicios/{exercicio_id}/agrupamentos", response_model=list[AgrupamentoResumo]
)
def listar_agrupamentos(exercicio_id: int, db: Db):
    buscar_exercicio(db, exercicio_id)
    agrupamentos = db.scalars(
        select(Agrupamento)
        .where(Agrupamento.exercicio_id == exercicio_id)
        .order_by(Agrupamento.criado_em.desc(), Agrupamento.id.desc())
        .options(
            selectinload(Agrupamento.grupos).selectinload(Grupo.submissoes),
            selectinload(Agrupamento.descricoes),
        )
    ).all()
    return [
        AgrupamentoResumo(
            id=a.id,
            exercicio_id=a.exercicio_id,
            modelo=a.modelo,
            observacao=a.observacao,
            criado_em=a.criado_em,
            n_grupos=len(a.grupos),
            n_agrupadas=len(_contagem(a)),
            n_descricoes=len(a.descricoes),
        )
        for a in agrupamentos
    ]


@router.post(
    "/agrupamentos",
    response_model=AgrupamentoDetalhe,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Escrita],
)
def criar_agrupamento(dados: AgrupamentoCriar, db: Db):
    """Recebe o resultado do agrupamento (ex.: enviado pelo n8n).

    Os grupos referenciam as submissões pelo `identificador`. Se o LLM devolver
    algum identificador que não existe no exercício, nada é salvo e a resposta (422)
    lista os identificadores desconhecidos.
    """
    exercicio = buscar_exercicio(db, dados.exercicio_id)
    submissoes = _submissoes_por_identificador(db, exercicio.id)
    _validar_identificadores(
        submissoes,
        [i for g in dados.grupos for i in g.submissoes]
        + [d.identificador for d in dados.descricoes],
    )

    resposta = dados.resposta_llm
    if isinstance(resposta, str):  # o n8n às vezes entrega o JSON como texto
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
        membros = dict.fromkeys(g.submissoes)  # remove repetições dentro do mesmo grupo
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
    return _detalhe(db, _carregar(db, agrupamento.id))


@router.put(
    "/agrupamentos/{agrupamento_id}/descricoes",
    response_model=AgrupamentoDetalhe,
    dependencies=[Escrita],
)
def substituir_descricoes(agrupamento_id: int, dados: DescricoesEntrada, db: Db):
    """Guarda (substituindo as anteriores) as descrições da IA usadas no agrupamento.

    Aceita a lista no formato do LLM: `[{"data": [{"codigo_id", "descricao",
    "atende_ao_enunciado"}]}]`.
    """
    agrupamento = _carregar(db, agrupamento_id)
    submissoes = _submissoes_por_identificador(db, agrupamento.exercicio_id)
    _validar_identificadores(submissoes, [d.identificador for d in dados.descricoes])
    agrupamento.descricoes.clear()
    db.flush()  # apaga as antigas antes de inserir (restrição de unicidade)
    agrupamento.descricoes.extend(_novas_descricoes(submissoes, dados.descricoes))
    db.commit()
    db.expire_all()
    return _detalhe(db, _carregar(db, agrupamento.id))


def _submissoes_por_identificador(db: Db, exercicio_id: int) -> dict[str, Submissao]:
    return {
        s.identificador: s
        for s in db.scalars(select(Submissao).where(Submissao.exercicio_id == exercicio_id))
    }


def _validar_identificadores(submissoes: dict[str, Submissao], ids: list[str]) -> None:
    """Se algum identificador não existir no exercício, nada é salvo (422)."""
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
    # Se o mesmo código aparecer mais de uma vez, vale a última descrição.
    por_id = {d.identificador: d for d in descricoes}
    return [
        DescricaoSubmissao(
            submissao=submissoes[i],
            descricao=d.descricao,
            atende_ao_enunciado=d.atende_ao_enunciado,
        )
        for i, d in por_id.items()
    ]


# Declarada antes de /agrupamentos/{agrupamento_id} para "comparar" não ser lido como id.
@router.get("/agrupamentos/comparar", response_model=ComparacaoSaida)
def comparar_agrupamentos(
    db: Db,
    a: int = Query(description="id do primeiro agrupamento"),
    b: int = Query(description="id do segundo agrupamento"),
):
    agr_a, agr_b = _carregar(db, a), _carregar(db, b)
    if agr_a.exercicio_id != agr_b.exercicio_id:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Só é possível comparar agrupamentos do mesmo exercício.",
        )

    def rotulos(agr: Agrupamento) -> dict[int, int]:
        # Considera só submissões que estão em exatamente um grupo.
        contagem = _contagem(agr)
        return {
            s.id: indice
            for indice, g in enumerate(agr.grupos)
            for s in g.submissoes
            if contagem[s.id] == 1
        }

    rot_a, rot_b = rotulos(agr_a), rotulos(agr_b)
    matriz = matriz_contingencia(rot_a, rot_b, len(agr_a.grupos), len(agr_b.grupos))

    def lado(agr: Agrupamento) -> LadoComparacao:
        return LadoComparacao(
            id=agr.id,
            modelo=agr.modelo,
            criado_em=agr.criado_em,
            grupos=[GrupoNome(id=g.id, nome=g.nome) for g in agr.grupos],
        )

    return ComparacaoSaida(
        a=lado(agr_a),
        b=lado(agr_b),
        matriz=matriz,
        ari=adjusted_rand_index(matriz),
        n_comparadas=len(rot_a.keys() & rot_b.keys()),
    )


@router.get("/agrupamentos/{agrupamento_id}", response_model=AgrupamentoDetalhe)
def obter_agrupamento(agrupamento_id: int, db: Db):
    return _detalhe(db, _carregar(db, agrupamento_id))


@router.delete(
    "/agrupamentos/{agrupamento_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Escrita],
)
def remover_agrupamento(agrupamento_id: int, db: Db):
    db.delete(_carregar(db, agrupamento_id))
    db.commit()
