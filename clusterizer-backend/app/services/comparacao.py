from collections.abc import Hashable
from math import comb


def matriz_contingencia(
    rotulos_a: dict[Hashable, int], rotulos_b: dict[Hashable, int], n_a: int, n_b: int
) -> list[list[int]]:
    matriz = [[0] * n_b for _ in range(n_a)]
    for submissao_id in rotulos_a.keys() & rotulos_b.keys():
        matriz[rotulos_a[submissao_id]][rotulos_b[submissao_id]] += 1
    return matriz


def adjusted_rand_index(matriz: list[list[int]]) -> float | None:
    n = sum(map(sum, matriz))
    if n < 2:
        return None
    soma_ij = sum(comb(x, 2) for linha in matriz for x in linha)
    soma_a = sum(comb(sum(linha), 2) for linha in matriz)
    soma_b = sum(comb(sum(coluna), 2) for coluna in zip(*matriz))
    esperado = soma_a * soma_b / comb(n, 2)
    maximo = (soma_a + soma_b) / 2
    if maximo == esperado:
        return 1.0
    return (soma_ij - esperado) / (maximo - esperado)
