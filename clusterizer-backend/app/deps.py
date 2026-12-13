from secrets import compare_digest
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db

Db = Annotated[Session, Depends(get_db)]


def exigir_chave(x_api_key: Annotated[str | None, Header()] = None) -> None:
    """Protege as rotas de escrita quando API_KEY estiver definida no .env."""
    if settings.api_key and not compare_digest(x_api_key or "", settings.api_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Chave de API inválida.")


Escrita = Depends(exigir_chave)
