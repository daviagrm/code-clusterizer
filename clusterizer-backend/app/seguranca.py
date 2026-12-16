import base64
import hashlib
import secrets
import threading
import time
from hmac import compare_digest

_N, _R, _P = 2**15, 8, 3
_MAXMEM = 64 * 1024 * 1024


def _b64(dados: bytes) -> str:
    return base64.b64encode(dados).decode("ascii")


def _scrypt(senha: str, sal: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        senha.encode("utf-8"), salt=sal, n=n, r=r, p=p, maxmem=_MAXMEM, dklen=32
    )


def hash_senha(senha: str) -> str:
    sal = secrets.token_bytes(16)
    return f"scrypt${_N}${_R}${_P}${_b64(sal)}${_b64(_scrypt(senha, sal, _N, _R, _P))}"


def verificar_senha(senha: str, guardado: str) -> bool:
    try:
        algoritmo, n, r, p, sal, esperado = guardado.split("$")
        if algoritmo != "scrypt":
            return False
        obtido = _scrypt(senha, base64.b64decode(sal), int(n), int(r), int(p))
    except ValueError:
        return False
    return compare_digest(obtido, base64.b64decode(esperado))


HASH_FALSO = hash_senha(secrets.token_urlsafe(16))


def novo_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("ascii", "replace")).hexdigest()


class LimiteTentativas:
    def __init__(self, maximo: int = 5, janela_s: float = 15 * 60):
        self.maximo = maximo
        self.janela_s = janela_s
        self._falhas: dict[str, list[float]] = {}
        self._trava = threading.Lock()

    def _recentes(self, chave: str, agora: float) -> list[float]:
        falhas = [t for t in self._falhas.get(chave, []) if agora - t < self.janela_s]
        if falhas:
            self._falhas[chave] = falhas
        else:
            self._falhas.pop(chave, None)
        return falhas

    def bloqueado(self, chave: str) -> bool:
        with self._trava:
            return len(self._recentes(chave, time.monotonic())) >= self.maximo

    def registrar_falha(self, chave: str) -> None:
        with self._trava:
            agora = time.monotonic()
            self._falhas[chave] = [*self._recentes(chave, agora), agora]

    def limpar(self, chave: str) -> None:
        with self._trava:
            self._falhas.pop(chave, None)


limite_login = LimiteTentativas()
