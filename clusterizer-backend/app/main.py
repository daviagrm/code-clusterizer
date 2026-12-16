from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import Integer, inspect, text

from .config import settings
from .database import Base, engine
from .routers import agrupamentos, autenticacao, exercicios, usuarios


@asynccontextmanager
async def lifespan(_: FastAPI):
    _migrar_ids_para_uuid()
    Base.metadata.create_all(engine)
    _adicionar_colunas_novas()
    yield


MIGRACOES = Path(__file__).resolve().parent.parent / "migracoes"


def _migrar_ids_para_uuid():
    inspetor = inspect(engine)
    if engine.dialect.name != "postgresql" or not inspetor.has_table("exercicio"):
        return
    tipo_id = next(c["type"] for c in inspetor.get_columns("exercicio") if c["name"] == "id")
    if isinstance(tipo_id, Integer):
        script = (MIGRACOES / "001_ids_uuid.sql").read_text(encoding="utf-8")
        with engine.begin() as conexao:
            conexao.exec_driver_sql(script)


COLUNAS_NOVAS = [
    ("grupo", "atende_ao_enunciado", "BOOLEAN"),
    ("exercicio", "publico", "BOOLEAN NOT NULL DEFAULT FALSE"),
    ("submissao", "codigo_publico", "BOOLEAN NOT NULL DEFAULT TRUE"),
    ("grupo", "rotulo_publico", "BOOLEAN NOT NULL DEFAULT TRUE"),
]


def _adicionar_colunas_novas():
    inspetor = inspect(engine)
    for tabela, coluna, definicao in COLUNAS_NOVAS:
        if coluna not in {c["name"] for c in inspetor.get_columns(tabela)}:
            with engine.begin() as conexao:
                conexao.execute(text(f"ALTER TABLE {tabela} ADD COLUMN {coluna} {definicao}"))


app = FastAPI(
    title="API de Agrupamentos",
    description="Agrupamentos de estratégias de programação gerados por LLMs.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(autenticacao.router)
app.include_router(usuarios.router)
app.include_router(exercicios.router)
app.include_router(agrupamentos.router)


@app.get("/api/saude", tags=["sistema"])
def saude():
    return {"status": "ok"}


if settings.frontend_dir and settings.frontend_dir.is_dir():
    FRONTEND = settings.frontend_dir.resolve()

    @app.get("/{caminho:path}", include_in_schema=False)
    def frontend(caminho: str):
        if caminho == "api" or caminho.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        arquivo = (FRONTEND / caminho).resolve()
        if caminho and arquivo.is_file() and arquivo.is_relative_to(FRONTEND):
            return FileResponse(arquivo)
        return FileResponse(FRONTEND / "index.html", headers={"Cache-Control": "no-cache"})
