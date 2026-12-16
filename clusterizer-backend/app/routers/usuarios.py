from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, select

from ..deps import AdminAtual, Db
from ..models import Sessao, Usuario
from ..schemas import UsuarioAlterar, UsuarioCriar, UsuarioSaida
from ..seguranca import hash_senha

router = APIRouter(prefix="/api/usuarios", tags=["usuários"])


def _buscar(db: Db, usuario_id: UUID) -> Usuario:
    usuario = db.get(Usuario, usuario_id)
    if usuario is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuário não encontrado.")
    return usuario


@router.get("", response_model=list[UsuarioSaida])
def listar_usuarios(_: AdminAtual, db: Db):
    return db.scalars(select(Usuario).order_by(Usuario.nome, Usuario.email)).all()


@router.post("", response_model=UsuarioSaida, status_code=status.HTTP_201_CREATED)
def criar_usuario(dados: UsuarioCriar, _: AdminAtual, db: Db):
    email = dados.email.strip().lower()
    if db.scalar(select(Usuario.id).where(Usuario.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um usuário com este e-mail.")
    usuario = Usuario(
        email=email,
        nome=dados.nome.strip(),
        senha_hash=hash_senha(dados.senha),
        admin=dados.admin,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    return usuario


@router.patch("/{usuario_id}", response_model=UsuarioSaida)
def alterar_usuario(usuario_id: UUID, dados: UsuarioAlterar, admin: AdminAtual, db: Db):
    """Muda nome, papel, situação ou senha. Desativar ou trocar a senha encerra os logins."""
    usuario = _buscar(db, usuario_id)
    if usuario.id == admin.id and (dados.admin is False or dados.ativo is False):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Você não pode tirar seu próprio acesso de admin nem desativar sua conta.",
        )
    if dados.nome is not None:
        usuario.nome = dados.nome.strip()
    if dados.admin is not None:
        usuario.admin = dados.admin
    if dados.ativo is not None:
        usuario.ativo = dados.ativo
    if dados.senha is not None:
        usuario.senha_hash = hash_senha(dados.senha)
    if dados.senha is not None or dados.ativo is False:
        db.execute(delete(Sessao).where(Sessao.usuario_id == usuario.id))
    db.commit()
    db.refresh(usuario)
    return usuario


@router.delete("/{usuario_id}", status_code=status.HTTP_204_NO_CONTENT)
def remover_usuario(usuario_id: UUID, admin: AdminAtual, db: Db):
    usuario = _buscar(db, usuario_id)
    if usuario.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Você não pode remover sua própria conta.")
    db.delete(usuario)
    db.commit()
