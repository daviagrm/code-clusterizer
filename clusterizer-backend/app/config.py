from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configurações lidas de variáveis de ambiente ou do arquivo .env."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Obrigatória, sem valor padrão, para nenhuma senha ficar no código. Ver .env.example.
    # Postgres do compose.yaml: postgresql+psycopg://USUARIO:SENHA@localhost:5433/BANCO
    # Para usar SQLite: sqlite:///./agrupamentos.db
    database_url: str

    # Origens do front autorizadas (CORS). No .env, use formato JSON:
    # CORS_ORIGINS=["http://localhost:5173"]
    cors_origins: list[str] = ["http://localhost:5173"]

    # Se definida, as rotas de escrita (POST/DELETE) exigem o cabeçalho X-API-Key.
    api_key: str | None = None


settings = Settings()
