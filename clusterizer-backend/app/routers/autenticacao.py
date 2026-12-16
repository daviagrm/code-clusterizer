from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Response, status
from sqlalchemy import delete, select

from ..config import settings
from ..deps import COOKIE_SESSAO, Db, UsuarioAtual
from ..models import Sessao, Usuario
from ..schemas import Login, TrocaSenha, UsuarioSaida
from ..seguranca import (
    HASH_FALSO,
    hash_senha,
    hash_token,
    limite_login,
    novo_token,
    verificar_senha,
)

router = APIRouter(prefix="/api/auth", tags=["autenticação"])

CookieSessao = Annotated[str | None, Cookie(alias=COOKIE_SESSAO)]


def _definir_cookie(resposta: Response, token: str) -> None:
    resposta.set_cookie(
        COOKIE_SESSAO,
        token,
        max_age=settings.sessao_dias * 24 * 3600,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_seguro,
        path="/",
    )


@router.post("/login", response_model=UsuarioSaida)
def entrar(dados: Login, resposta: Response, db: Db):
    email = dados.email.strip().lower()
    if limite_login.bloqueado(email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Muitas tentativas erradas. Espere 15 minutos e tente de novo.",
        )
    usuario = db.scalar(select(Usuario).where(Usuario.email == email))
    senha_certa = verificar_senha(dados.senha, usuario.senha_hash if usuario else HASH_FALSO)
    if usuario is None or not senha_certa:
        limite_login.registrar_falha(email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    if not usuario.ativo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Esta conta está desativada.")
    limite_login.limpar(email)

    agora = datetime.now(UTC)
    db.execute(delete(Sessao).where(Sessao.expira_em < agora))
    token = novo_token()
    db.add(
        Sessao(
            usuario=usuario,
            token_hash=hash_token(token),
            criada_em=agora,
            expira_em=agora + timedelta(days=settings.sessao_dias),
        )
    )
    db.commit()
    _definir_cookie(resposta, token)
    return usuario


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def sair(resposta: Response, db: Db, sessao: CookieSessao = None):
    if sessao:
        db.execute(delete(Sessao).where(Sessao.token_hash == hash_token(sessao)))
        db.commit()
    resposta.delete_cookie(COOKIE_SESSAO, path="/")


@router.get("/eu", response_model=UsuarioSaida)
def quem_sou(usuario: UsuarioAtual):
    """Usuário logado (401 se ninguém estiver logado)."""
    return usuario


@router.put("/senha", status_code=status.HTTP_204_NO_CONTENT)
def trocar_senha(dados: TrocaSenha, usuario: UsuarioAtual, db: Db, sessao: CookieSessao = None):
    """Troca a própria senha e encerra os logins em outros navegadores."""
    if not verificar_senha(dados.senha_atual, usuario.senha_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Senha atual incorreta.")
    usuario.senha_hash = hash_senha(dados.senha_nova)
    db.execute(
        delete(Sessao).where(
            Sessao.usuario_id == usuario.id, Sessao.token_hash != hash_token(sessao or "")
        )
    )
    db.commit()
