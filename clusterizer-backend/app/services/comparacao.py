"""Comparação entre dois agrupamentos: matriz de contingência e Adjusted Rand Index."""

from math import comb


def matriz_contingencia(
    rotulos_a: dict[int, int], rotulos_b: dict[int, int], n_a: int, n_b: int
) -> list[list[int]]:
    """rotulos_x mapeia id da submissão -> índice do grupo. Usa só as submissões em comum."""
    matriz = [[0] * n_b for _ in range(n_a)]
    for submissao_id in rotulos_a.keys() & rotulos_b.keys():
        matriz[rotulos_a[submissao_id]][rotulos_b[submissao_id]] += 1
    return matriz


def adjusted_rand_index(matriz: list[list[int]]) -> float | None:
    """ARI calculado a partir da matriz de contingência (mesmo resultado do scikit-learn)."""
    n = sum(map(sum, matriz))
    if n < 2:
        return None
    soma_ij = sum(comb(x, 2) for linha in matriz for x in linha)
    soma_a = sum(comb(sum(linha), 2) for linha in matriz)
    soma_b = sum(comb(sum(coluna), 2) for coluna in zip(*matriz))
    esperado = soma_a * soma_b / comb(n, 2)
    maximo = (soma_a + soma_b) / 2
    if maximo == esperado:  # casos degenerados (ex.: tudo num grupo só nos dois lados)
        return 1.0
    return (soma_ij - esperado) / (maximo - esperado)
