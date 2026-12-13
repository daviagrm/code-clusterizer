from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from .config import settings
from .database import Base, engine
from .routers import agrupamentos, exercicios


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Cria as tabelas que ainda não existem. Se o modelo mudar depois,
    # vale adotar o Alembic para migrações.
    Base.metadata.create_all(engine)
    _adicionar_colunas_novas()
    yield


def _adicionar_colunas_novas():
    """create_all não altera tabelas existentes; adiciona aqui colunas criadas depois."""
    colunas = {c["name"] for c in inspect(engine).get_columns("grupo")}
    if "atende_ao_enunciado" not in colunas:
        with engine.begin() as conexao:
            conexao.execute(text("ALTER TABLE grupo ADD COLUMN atende_ao_enunciado BOOLEAN"))


app = FastAPI(
    title="API de Agrupamentos",
    description="Agrupamentos de estratégias de programação gerados por LLMs.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(exercicios.router)
app.include_router(agrupamentos.router)


@app.get("/api/saude", tags=["sistema"])
def saude():
    return {"status": "ok"}
