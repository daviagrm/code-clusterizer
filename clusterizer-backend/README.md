# clusterizer-backend

API em FastAPI + PostgreSQL que guarda exercícios, submissões e os agrupamentos de
estratégias gerados por LLMs. O agrupamento em si é feito fora daqui (ex.: n8n),
que envia o resultado para a API.

## Rodando

Requisitos: Python 3.11+ e Docker (para o Postgres).

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env             # defina a senha do Postgres (2 lugares)
docker compose up -d             # sobe o Postgres
uvicorn app.main:app --reload    # http://localhost:8000
```

Senhas e chaves ficam só no `.env`, que não vai para o git: o `compose.yaml` e a API
leem tudo dele. O `.env.example` é o modelo versionado, sem valores reais.

As tabelas são criadas automaticamente na primeira execução.
A documentação interativa fica em **http://localhost:8000/docs**.

Sem Docker? Use SQLite no `.env`: `DATABASE_URL=sqlite:///./agrupamentos.db`.

Dados de exemplo (fictícios), com a API rodando:

```bash
python exemplo/carregar_exemplo.py
```

Testes: `pytest` (usam SQLite em memória, não precisam do Postgres).

## Modelo de dados

```
exercicio        (id, titulo, enunciado, criado_em)
submissao        (id, exercicio_id, identificador, codigo, metadados JSONB)
agrupamento      (id, exercicio_id, modelo, observacao, resposta_llm JSONB, criado_em)
grupo            (id, agrupamento_id, nome, descricao, ordem)
grupo_submissao  (grupo_id, submissao_id)
descricao_submissao (id, agrupamento_id, submissao_id, descricao, atende_ao_enunciado)
```

- `identificador` é o ID que o LLM enxerga (ex.: `S01` ou o ID do CodeBench). Use
  IDs curtos e sem dados do aluno no prompt.
- Cada execução de um modelo é um `agrupamento` novo; nada é sobrescrito. Assim dá
  para comparar modelos e prompts no mesmo exercício.
- `resposta_llm` guarda a resposta bruta do LLM inteira.
- `descricao_submissao` guarda as descrições que a IA fez de cada código e que
  serviram de base para o agrupamento (uma por submissão, por agrupamento).
- Um agrupamento manual (referência humana) pode ser enviado como qualquer outro,
  com `modelo: "humano"`, e comparado com os dos LLMs.

## Rotas

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/exercicios` | lista exercícios (com contagens) |
| POST | `/api/exercicios` | cria exercício |
| GET/DELETE | `/api/exercicios/{id}` | detalhe / remove (com tudo dentro) |
| GET | `/api/exercicios/{id}/submissoes` | lista submissões |
| POST | `/api/exercicios/{id}/submissoes` | importa submissões em lote (atualiza se o identificador já existir) |
| GET | `/api/submissoes/{id}` | submissão com o código |
| GET | `/api/exercicios/{id}/agrupamentos` | agrupamentos do exercício |
| POST | `/api/agrupamentos` | recebe um agrupamento (n8n) |
| GET/DELETE | `/api/agrupamentos/{id}` | detalhe com grupos, descrições e avisos / remove |
| PUT | `/api/agrupamentos/{id}/descricoes` | guarda as descrições da IA (substitui as anteriores) |
| GET | `/api/agrupamentos/comparar?a=1&b=2` | matriz de contingência + ARI |

## Enviando do n8n

### Workflow "Análise de Códigos de Alunos (Drive + LLM)"

O workflow do n8n já está integrado com a API. Depois de descrever cada `.log` com o LLM, ele:

1. procura na API um exercício com o título do campo `titulo_exercicio` (nó
   **Enunciado da Questão**) e o cria se não existir;
2. importa os códigos como submissões (`identificador` = nome do arquivo `.log`);
3. pede a um segundo LLM que agrupe as descrições por estratégia;
4. envia grupos + descrições + resposta bruta para `POST /api/agrupamentos`.

Cada execução gera um agrupamento novo. A `observacao` registra o número da execução
no n8n, o modelo das descrições e quantos códigos entraram.

Para trocar de exercício, edite no n8n o `enunciado`, o `titulo_exercicio` e a pasta do
Drive. A URL da API fica no nó **Configuração da API** (`api_url`, sem barra no final).

**Acesso pela nuvem.** O n8n roda em `app.n8n.cloud` e não alcança `localhost`. Para
testar com a API no seu PC, abra um túnel:

```bash
winget install Cloudflare.cloudflared      # uma vez
cloudflared tunnel --url http://localhost:8000
```

Copie a URL `https://....trycloudflare.com` que aparecer para o `api_url`. A URL muda
cada vez que o túnel é reiniciado. Enquanto o túnel estiver aberto, a API fica pública:
defina `API_KEY` (ver abaixo) ou feche o túnel quando não estiver usando.

### Montando à mão

No fim do fluxo, um nó **HTTP Request**:

- Method: `POST`, URL: `http://<servidor>:8000/api/agrupamentos`
- Body (JSON):

```json
{
  "exercicio_id": 1,
  "modelo": "gpt-5-mini",
  "observacao": "prompt v3, temperatura 0",
  "resposta_llm": { "...": "resposta bruta do LLM" },
  "grupos": [
    {
      "nome": "Inversão iterativa",
      "descricao": "Usa três ponteiros...",
      "submissoes": ["S01", "S02"]
    }
  ]
}
```

- Se `API_KEY` estiver definida no `.env`, adicione o header `X-API-Key`.

Os grupos também podem vir no formato que o LLM devolve, sem conversão:
`rotulo` no lugar de `nome`, `codigos` no lugar de `submissoes`, e o campo opcional
`atende_ao_enunciado` (true/false), que é guardado e exibido no site.

### Descrições individuais

O agrupamento é feito a partir das descrições que a IA faz de cada código. Elas
podem ir no mesmo corpo, no campo opcional `descricoes`, exatamente no formato que o
LLM devolve:

```json
"descricoes": [
  {
    "data": [
      {
        "codigo_id": "4815_2879_4638.log",
        "descricao": "Implementa uma ABB manualmente...",
        "atende_ao_enunciado": true
      }
    ]
  }
]
```

Também é aceita uma lista simples de itens, e `identificador` no lugar de
`codigo_id`. Para adicionar ou trocar as descrições de um agrupamento já salvo,
use `PUT /api/agrupamentos/{id}/descricoes` com `{"descricoes": [...]}`.

A API valida os identificadores (dos grupos e das descrições). Se o LLM inventar algum que não existe no
exercício, nada é salvo e a resposta (422) lista quais são. Submissões que ficaram
fora de todos os grupos ou em mais de um grupo **são aceitas**, mas aparecem em
`nao_agrupadas` e `duplicadas` no detalhe, e o site mostra um aviso.

## Comparação (ARI)

`/api/agrupamentos/comparar` monta a matriz "grupo de A × grupo de B" e calcula o
Adjusted Rand Index (1 = agrupamentos idênticos; perto de 0 = concordância de
acaso). Entram no cálculo só as submissões presentes em exatamente um grupo nos
dois agrupamentos. O cálculo bate com o `adjusted_rand_score` do scikit-learn.

## Antes de colocar num servidor

- Defina `API_KEY` para proteger as rotas de escrita.
- As rotas de leitura são abertas: deixe o servidor acessível só à rede da equipe,
  ou adicione login, porque são códigos de alunos.
- Use uma senha forte no `.env` (`POSTGRES_PASSWORD` e em `DATABASE_URL`). O Postgres
  só aplica a senha ao criar o volume; para trocar depois, use `ALTER USER` no banco
  ou recrie o volume (`docker compose down -v` apaga os dados).
