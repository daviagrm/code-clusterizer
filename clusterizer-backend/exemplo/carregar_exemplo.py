"""Carrega dados FICTÍCIOS na API para testar o site.

Uso (com a API rodando):
    python exemplo/carregar_exemplo.py
    python exemplo/carregar_exemplo.py --url http://localhost:8000 --chave minha-chave
"""

import argparse
import json
import urllib.error
import urllib.request

CODIGOS = {
    "S01": """No* inverter(No* inicio) {
    No *anterior = NULL, *atual = inicio, *proximo;
    while (atual != NULL) {
        proximo = atual->prox;
        atual->prox = anterior;
        anterior = atual;
        atual = proximo;
    }
    return anterior;
}""",
    "S02": """void inverter(Lista* l) {
    No* ant = NULL;
    No* p = l->inicio;
    while (p) {
        No* seg = p->prox;
        p->prox = ant;
        ant = p;
        p = seg;
    }
    l->inicio = ant;
}""",
    "S03": """No* inverter(No* no) {
    if (no == NULL || no->prox == NULL)
        return no;
    No* nova_cabeca = inverter(no->prox);
    no->prox->prox = no;
    no->prox = NULL;
    return nova_cabeca;
}""",
    "S04": """No* inverte_rec(No* atual, No* anterior) {
    if (atual == NULL) return anterior;
    No* resto = atual->prox;
    atual->prox = anterior;
    return inverte_rec(resto, atual);
}

No* inverter(No* inicio) {
    return inverte_rec(inicio, NULL);
}""",
    "S05": """void inverter(No* inicio) {
    int v[1000], n = 0;
    for (No* p = inicio; p != NULL; p = p->prox)
        v[n++] = p->valor;
    for (No* p = inicio; p != NULL; p = p->prox)
        p->valor = v[--n];
}""",
    "S06": """No* inverter(No* inicio) {
    No* pilha[1000];
    int topo = 0;
    for (No* p = inicio; p; p = p->prox)
        pilha[topo++] = p;
    if (topo == 0) return NULL;
    for (int i = topo - 1; i > 0; i--)
        pilha[i]->prox = pilha[i - 1];
    pilha[0]->prox = NULL;
    return pilha[topo - 1];
}""",
    "S07": """No* inverter(No* inicio) {
    No* nova = NULL;
    for (No* p = inicio; p != NULL; p = p->prox) {
        No* n = malloc(sizeof(No));
        n->valor = p->valor;
        n->prox = nova;
        nova = n;
    }
    return nova;
}""",
    "S08": """int tamanho(No* l) { int n = 0; while (l) { n++; l = l->prox; } return n; }

No* posicao(No* l, int i) { while (i--) l = l->prox; return l; }

void inverter(No* inicio) {
    int n = tamanho(inicio);
    for (int i = 0; i < n / 2; i++) {
        No* a = posicao(inicio, i);
        No* b = posicao(inicio, n - 1 - i);
        int t = a->valor; a->valor = b->valor; b->valor = t;
    }
}""",
}

AGRUPAMENTO_A = [
    {
        "nome": "Inversão iterativa de ponteiros",
        "descricao": "Percorre a lista uma vez com três ponteiros (anterior, atual, próximo), religando cada nó.",
        "submissoes": ["S01", "S02"],
    },
    {
        "nome": "Inversão recursiva",
        "descricao": "Inverte o restante da lista recursivamente e religa o nó atual no retorno.",
        "submissoes": ["S03", "S04"],
    },
    {
        "nome": "Estrutura auxiliar (vetor ou pilha)",
        "descricao": "Copia valores ou nós para um vetor/pilha e reconstrói a ordem a partir dele.",
        "submissoes": ["S05", "S06"],
    },
    {
        "nome": "Construção de nova lista",
        "descricao": "Aloca nós novos inserindo sempre no início, sem alterar a lista original.",
        "submissoes": ["S07"],
    },
    {
        "nome": "Troca de valores por posição",
        "descricao": "Troca os valores dos extremos para o centro, buscando cada posição a partir do início.",
        "submissoes": ["S08"],
    },
]

# Segundo "modelo": junta grupos e deixa S08 de fora, para testar a comparação e os avisos.
AGRUPAMENTO_B = [
    {
        "nome": "Ponteiros em laço",
        "descricao": "Soluções iterativas que manipulam ponteiros.",
        "submissoes": ["S01", "S02", "S07"],
    },
    {
        "nome": "Recursão",
        "descricao": "Soluções recursivas.",
        "submissoes": ["S03", "S04"],
    },
    {
        "nome": "Cópia para estrutura auxiliar",
        "descricao": "Usam vetor ou pilha.",
        "submissoes": ["S05", "S06"],
    },
]


def enviar(url: str, metodo: str, corpo, chave: str | None):
    dados = json.dumps(corpo).encode()
    req = urllib.request.Request(url, data=dados, method=metodo)
    req.add_header("Content-Type", "application/json")
    if chave:
        req.add_header("X-API-Key", chave)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read() or b"null")
    except urllib.error.HTTPError as erro:
        raise SystemExit(f"Erro {erro.code} em {url}: {erro.read().decode()}") from None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--chave", default=None, help="valor de API_KEY, se definida")
    args = parser.parse_args()
    api = args.url.rstrip("/") + "/api"

    exercicio = enviar(
        f"{api}/exercicios",
        "POST",
        {
            "titulo": "Inverter lista encadeada simples (exemplo)",
            "enunciado": "Implemente uma função que inverta a ordem dos nós de uma lista encadeada simples.",
        },
        args.chave,
    )
    eid = exercicio["id"]
    submissoes = [{"identificador": k, "codigo": v} for k, v in CODIGOS.items()]
    enviar(f"{api}/exercicios/{eid}/submissoes", "POST", submissoes, args.chave)

    for modelo, grupos in [("exemplo-modelo-A", AGRUPAMENTO_A), ("exemplo-modelo-B", AGRUPAMENTO_B)]:
        enviar(
            f"{api}/agrupamentos",
            "POST",
            {
                "exercicio_id": eid,
                "modelo": modelo,
                "observacao": "Dados fictícios para teste",
                "resposta_llm": {"grupos": grupos},
                "grupos": grupos,
            },
            args.chave,
        )
    print(f"Pronto: exercício {eid} com {len(CODIGOS)} submissões e 2 agrupamentos.")


if __name__ == "__main__":
    main()
