from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str

    cors_origins: list[str] = ["http://localhost:5173"]

    api_key: str | None = None

    sessao_dias: int = 14
    cookie_seguro: bool = False

    frontend_dir: Path | None = None


settings = Settings()
