import re
import sys
from getpass import getpass

from sqlalchemy import delete, select

from .database import Base, SessionLocal, engine
from .models import Sessao, Usuario
from .seguranca import hash_senha


def _perguntar(texto: str) -> str:
    valor = input(texto).strip()
    if not valor:
        sys.exit("Cancelado: nada foi informado.")
    return valor


def main() -> None:
    Base.metadata.create_all(engine)
    email = _perguntar("E-mail: ").lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        sys.exit("E-mail inválido.")

    with SessionLocal() as db:
        usuario = db.scalar(select(Usuario).where(Usuario.email == email))
        if usuario:
            print(f"Já existe uma conta para {email}: ela vira admin e recebe a senha nova.")
        else:
            nome = _perguntar("Nome: ")

        senha = getpass("Senha (mínimo 8 caracteres): ")
        if len(senha) < 8:
            sys.exit("Senha curta demais.")
        if getpass("Repita a senha: ") != senha:
            sys.exit("As senhas não conferem.")

        if usuario:
            usuario.senha_hash = hash_senha(senha)
            usuario.admin = usuario.ativo = True
            db.execute(delete(Sessao).where(Sessao.usuario_id == usuario.id))
        else:
            db.add(Usuario(email=email, nome=nome, senha_hash=hash_senha(senha), admin=True))
        db.commit()
    print(f"Pronto: {email} é admin.")


if __name__ == "__main__":
    main()
