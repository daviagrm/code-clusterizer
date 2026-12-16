from dataclasses import dataclass
from datetime import UTC, datetime
from secrets import compare_digest
from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import Exercicio, Sessao, Usuario
from .seguranca import hash_token

Db = Annotated[Session, Depends(get_db)]

COOKIE_SESSAO = "sessao"


def como_utc(momento: datetime) -> datetime:
    return momento if momento.tzinfo else momento.replace(tzinfo=UTC)


def sessao_do_token(db: Session, token: str) -> Sessao | None:
    sessao = db.scalar(select(Sessao).where(Sessao.token_hash == hash_token(token)))
    if sessao is None or not sessao.usuario.ativo:
        return None
    if como_utc(sessao.expira_em) <= datetime.now(UTC):
        return None
    return sessao


@dataclass
class Acesso:
    usuario: Usuario | None
    chave: bool

    @property
    def total(self) -> bool:
        return self.chave or self.usuario is not None

    def pode_ver(self, exercicio: Exercicio) -> bool:
        return self.total or exercicio.publico


def obter_acesso(
    db: Db,
    sessao: Annotated[str | None, Cookie(alias=COOKIE_SESSAO)] = None,
    x_api_key: Annotated[str | None, Header()] = None,
) -> Acesso:
    chave = bool(
        settings.api_key and x_api_key and compare_digest(x_api_key, settings.api_key)
    )
    encontrada = sessao_do_token(db, sessao) if sessao else None
    return Acesso(usuario=encontrada.usuario if encontrada else None, chave=chave)


AcessoAtual = Annotated[Acesso, Depends(obter_acesso)]


def exigir_login(acesso: AcessoAtual) -> Acesso:
    if not acesso.total:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre para continuar.")
    return acesso


Escrita = Depends(exigir_login)


def exigir_usuario(acesso: AcessoAtual) -> Usuario:
    if acesso.usuario is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre para continuar.")
    return acesso.usuario


UsuarioAtual = Annotated[Usuario, Depends(exigir_usuario)]


def exigir_admin(usuario: UsuarioAtual) -> Usuario:
    if not usuario.admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Só administradores podem fazer isso.")
    return usuario


AdminAtual = Annotated[Usuario, Depends(exigir_admin)]
