from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from sqlalchemy.pool import StaticPool

from .config import settings


def _com_driver(url: str) -> str:
    esquema, resto = url.split("://", 1)
    if esquema in ("postgres", "postgresql"):
        return f"postgresql+psycopg://{resto}"
    return url


def _criar_engine(url: str):
    url = _com_driver(url)
    if url.startswith("sqlite"):
        opcoes = {"connect_args": {"check_same_thread": False}}
        if ":memory:" in url:
            opcoes["poolclass"] = StaticPool
        engine = create_engine(url, **opcoes)

        @event.listens_for(engine, "connect")
        def _ligar_fk(conexao, _):
            conexao.execute("PRAGMA foreign_keys=ON")

        return engine
    return create_engine(url, pool_pre_ping=True)


engine = _criar_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
