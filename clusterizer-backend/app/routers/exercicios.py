from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from ..deps import Acesso, AcessoAtual, Db, Escrita
from ..models import Agrupamento, Exercicio, Submissao
from ..schemas import (
    ExercicioAlterar,
    ExercicioCriar,
    ExercicioSaida,
    ImportacaoSaida,
    SubmissaoEntrada,
    SubmissaoResumo,
    SubmissaoSaida,
)

router = APIRouter(prefix="/api", tags=["exercícios e submissões"])


def _consulta_exercicios():
    n_sub = (
        select(func.count(Submissao.id))
        .where(Submissao.exercicio_id == Exercicio.id)
        .scalar_subquery()
    )
    n_agr = (
        select(func.count(Agrupamento.id))
        .where(Agrupamento.exercicio_id == Exercicio.id)
        .scalar_subquery()
    )
    return select(Exercicio, n_sub, n_agr).order_by(Exercicio.criado_em, Exercicio.id)


def _saida(exercicio: Exercicio, n_sub: int, n_agr: int) -> ExercicioSaida:
    return ExercicioSaida(
        id=exercicio.id,
        titulo=exercicio.titulo,
        enunciado=exercicio.enunciado,
        publico=exercicio.publico,
        criado_em=exercicio.criado_em,
        n_submissoes=n_sub,
        n_agrupamentos=n_agr,
    )


def exigir_visivel(exercicio: Exercicio | None, acesso: Acesso) -> Exercicio:
    if exercicio is None or not acesso.pode_ver(exercicio):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercício não encontrado.")
    return exercicio


def buscar_exercicio(db: Db, exercicio_id: UUID, acesso: Acesso) -> Exercicio:
    return exigir_visivel(db.get(Exercicio, exercicio_id), acesso)


@router.get("/exercicios", response_model=list[ExercicioSaida])
def listar_exercicios(db: Db, acesso: AcessoAtual):
    """Sem login, lista só os exercícios públicos."""
    consulta = _consulta_exercicios()
    if not acesso.total:
        consulta = consulta.where(Exercicio.publico.is_(True))
    return [_saida(*linha) for linha in db.execute(consulta).all()]


@router.get("/exercicios/{exercicio_id}", response_model=ExercicioSaida)
def obter_exercicio(exercicio_id: UUID, db: Db, acesso: AcessoAtual):
    linha = db.execute(
        _consulta_exercicios().where(Exercicio.id == exercicio_id)
    ).first()
    exigir_visivel(linha[0] if linha else None, acesso)
    return _saida(*linha)


@router.patch("/exercicios/{exercicio_id}", response_model=ExercicioSaida)
def alterar_exercicio(
    exercicio_id: UUID, dados: ExercicioAlterar, db: Db, acesso: Acesso = Escrita
):
    """Torna o exercício público ou privado."""
    exercicio = buscar_exercicio(db, exercicio_id, acesso)
    exercicio.publico = dados.publico
    db.commit()
    return obter_exercicio(exercicio_id, db, acesso)


@router.post(
    "/exercicios",
    response_model=ExercicioSaida,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Escrita],
)
def criar_exercicio(dados: ExercicioCriar, db: Db):
    exercicio = Exercicio(titulo=dados.titulo, enunciado=dados.enunciado)
    db.add(exercicio)
    db.commit()
    db.refresh(exercicio)
    return _saida(exercicio, 0, 0)


@router.delete(
    "/exercicios/{exercicio_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Escrita],
)
def remover_exercicio(exercicio_id: UUID, db: Db, acesso: AcessoAtual):
    db.delete(buscar_exercicio(db, exercicio_id, acesso))
    db.commit()


@router.get(
    "/exercicios/{exercicio_id}/submissoes", response_model=list[SubmissaoResumo]
)
def listar_submissoes(exercicio_id: UUID, db: Db, acesso: AcessoAtual):
    buscar_exercicio(db, exercicio_id, acesso)
    return db.scalars(
        select(Submissao)
        .where(Submissao.exercicio_id == exercicio_id)
        .order_by(Submissao.identificador)
    ).all()


@router.post(
    "/exercicios/{exercicio_id}/submissoes",
    response_model=ImportacaoSaida,
    dependencies=[Escrita],
)
def importar_submissoes(
    exercicio_id: UUID, dados: list[SubmissaoEntrada], db: Db, acesso: AcessoAtual
):
    """Cria as submissões; se o identificador já existir no exercício, atualiza o código."""
    buscar_exercicio(db, exercicio_id, acesso)
    existentes = {
        s.identificador: s
        for s in db.scalars(
            select(Submissao).where(Submissao.exercicio_id == exercicio_id)
        )
    }
    criadas = atualizadas = 0
    for item in dados:
        submissao = existentes.get(item.identificador)
        if submissao is None:
            submissao = Submissao(exercicio_id=exercicio_id, identificador=item.identificador)
            db.add(submissao)
            existentes[item.identificador] = submissao
            criadas += 1
        else:
            atualizadas += 1
        submissao.codigo = item.codigo
        submissao.metadados = item.metadados
    db.commit()
    return ImportacaoSaida(criadas=criadas, atualizadas=atualizadas)


@router.get("/submissoes/{submissao_id}", response_model=SubmissaoSaida)
def obter_submissao(submissao_id: UUID, db: Db, acesso: AcessoAtual):
    submissao = db.get(Submissao, submissao_id)
    if submissao is None or not acesso.pode_ver(submissao.exercicio):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Submissão não encontrada.")
    return submissao
