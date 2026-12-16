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
python -m app.criar_admin        # em outro terminal: cria o primeiro admin (uma vez)
```

Senhas e chaves ficam só no `.env`, que não vai para o git: o `compose.yaml` e a API
leem tudo dele. O `.env.example` é o modelo versionado, sem valores reais.

As tabelas são criadas automaticamente na primeira execução.
A documentação interativa fica em **http://localhost:8000/docs**.

Sem Docker? Use SQLite no `.env`: `DATABASE_URL=sqlite:///./agrupamentos.db`.

Dados de exemplo (fictícios), com a API rodando:

```bash
python exemplo/carregar_exemplo.py --chave <API_KEY do .env>
```

Testes: `pytest` (usam SQLite em memória, não precisam do Postgres).

## Modelo de dados

```
exercicio        (id, titulo, enunciado, publico, criado_em)
submissao        (id, exercicio_id, identificador, codigo, metadados JSONB)
agrupamento      (id, exercicio_id, modelo, observacao, resposta_llm JSONB, criado_em)
grupo            (id, agrupamento_id, nome, descricao, ordem)
grupo_submissao  (grupo_id, submissao_id)
descricao_submissao (id, agrupamento_id, submissao_id, descricao, atende_ao_enunciado)
usuario          (id, email, nome, senha_hash, admin, ativo, criado_em)
sessao           (id, usuario_id, token_hash, criada_em, expira_em)
```

- Todos os `id` são UUIDs (v4), gerados pela API, ex.:
  `8daf1527-fd80-4df1-9ae6-6badbcb23577`. Bancos antigos, com ids numéricos, são
  convertidos sozinhos ao iniciar a API, mantendo os dados
  ([`migracoes/001_ids_uuid.sql`](migracoes/001_ids_uuid.sql)); faça um `pg_dump` antes.
- `identificador` é o ID que o LLM enxerga (ex.: `S01` ou o ID do CodeBench). Use
  IDs curtos e sem dados do aluno no prompt.
- Cada execução de um modelo é um `agrupamento` novo; nada é sobrescrito. Assim dá
  para comparar modelos e prompts no mesmo exercício.
- `resposta_llm` guarda a resposta bruta do LLM inteira.
- `descricao_submissao` guarda as descrições que a IA fez de cada código e que
  serviram de base para o agrupamento (uma por submissão, por agrupamento).
- Um agrupamento manual (referência humana) pode ser enviado como qualquer outro,
  com `modelo: "humano"`, e comparado com os dos LLMs.

## Login e acesso

- **Sem login, só os exercícios públicos.** Quem não está logado vê apenas os
  exercícios marcados como públicos (com seus agrupamentos e códigos), só para
  leitura; é o link que vai para os professores avaliarem. Os privados respondem
  404, como se não existissem. Logado, vê tudo e pode criar, importar e apagar.
  Qualquer usuário logado torna um exercício público ou privado
  (`PATCH /api/exercicios/{id}` com `{"publico": true}`, ou pela página dele no site).
- **Cada rótulo e cada código.** Num exercício público, dá para esconder do público
  o rótulo de cada grupo (`PATCH /api/grupos/{id}` com `{"rotulo_publico": false}`):
  o grupo aparece como "Grupo N", sem descrição nem avaliação. Também dá para esconder
  cada submissão (`PATCH /api/submissoes/{id}` com `{"codigo_publico": false}`): ela
  some por completo para o público, em todos os agrupamentos do exercício (listas,
  grupos, avisos, contagens e comparação), como se não existisse. Um grupo que fica
  sem nenhuma submissão visível também some. A descrição individual da IA só
  aparece se o código for público e o rótulo do grupo dele também. A resposta bruta
  do LLM só aparece se todos os rótulos e todos os códigos forem públicos, porque ela
  cita os nomes e os identificadores. Tudo começa público e pode ser marcado no site,
  nas páginas do exercício e do agrupamento.
- **Contas.** Não há cadastro aberto: o primeiro admin é criado no terminal com
  `python -m app.criar_admin` e depois os admins cadastram os outros no site
  (página "Usuários"). O mesmo comando, com um e-mail que já existe, redefine a
  senha e torna a conta admin (útil se o único admin esquecer a senha).
- **Sessão.** O login gera um token aleatório, guardado num cookie `HttpOnly`
  e `SameSite=Lax` que dura `SESSAO_DIAS` (14 por padrão). O banco guarda só o hash
  do token. Sair, trocar a senha ou ser desativado encerra as sessões.
- **Senhas** são guardadas com scrypt (com sal). Depois de 5 senhas erradas para o
  mesmo e-mail, o login fica bloqueado por 15 minutos (contagem em memória:
  reiniciar a API zera).
- **Máquinas (n8n).** `API_KEY` no `.env` + cabeçalho `X-API-Key` dão o mesmo acesso
  de um usuário logado (ler tudo e escrever), mas não à gestão de usuários. Sem
  `API_KEY`, só há acesso por login.

## Rotas

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/exercicios` | lista exercícios (com contagens; sem login, só os públicos) |
| POST | `/api/exercicios` | cria exercício |
| GET/DELETE | `/api/exercicios/{id}` | detalhe / remove (com tudo dentro) |
| PATCH | `/api/exercicios/{id}` | torna público ou privado (`{"publico": true}`) |
| GET | `/api/exercicios/{id}/submissoes` | lista submissões |
| POST | `/api/exercicios/{id}/submissoes` | importa submissões em lote (atualiza se o identificador já existir) |
| GET | `/api/submissoes/{id}` | submissão com o código (sem login, 404 se o código for privado) |
| PATCH | `/api/submissoes/{id}` | código público ou não (`{"codigo_publico": false}`) |
| PATCH | `/api/exercicios/{id}/submissoes` | vários códigos de uma vez (`{"codigo_publico": false, "ids": [...]}`; sem `ids`, todos) |
| GET | `/api/exercicios/{id}/agrupamentos` | agrupamentos do exercício |
| POST | `/api/agrupamentos` | recebe um agrupamento (n8n) |
| GET/DELETE | `/api/agrupamentos/{id}` | detalhe com grupos, descrições e avisos / remove |
| PATCH | `/api/agrupamentos/{id}` | todos os rótulos do agrupamento públicos ou não (`{"rotulos_publicos": false}`) |
| PATCH | `/api/grupos/{id}` | rótulo do grupo público ou não (`{"rotulo_publico": false}`) |
| PUT | `/api/agrupamentos/{id}/descricoes` | guarda as descrições da IA (substitui as anteriores) |
| GET | `/api/agrupamentos/comparar?a=1&b=2` | matriz de contingência + ARI |
| POST | `/api/auth/login` | entra (`{"email", "senha"}`) e recebe o cookie de sessão |
| POST | `/api/auth/logout` | sai |
| GET | `/api/auth/eu` | usuário logado (401 se ninguém) |
| PUT | `/api/auth/senha` | troca a própria senha (`{"senha_atual", "senha_nova"}`) |
| GET/POST | `/api/usuarios` | lista / cadastra usuários (só admin) |
| PATCH/DELETE | `/api/usuarios/{id}` | altera nome, papel, situação ou senha / remove (só admin) |

Rotas de escrita pedem login ou `X-API-Key` (401 sem isso). Leituras de exercícios
privados respondem 404 para quem não está logado.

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
cada vez que o túnel é reiniciado. Enquanto o túnel estiver aberto, qualquer pessoa
alcança a API, mas sem login ou `X-API-Key` só vê os exercícios públicos.

### Montando à mão

No fim do fluxo, um nó **HTTP Request**:

- Method: `POST`, URL: `http://<servidor>:8000/api/agrupamentos`
- Body (JSON):

```json
{
  "exercicio_id": "8daf1527-fd80-4df1-9ae6-6badbcb23577",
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

- Header `X-API-Key` com o valor de `API_KEY` do `.env`. Ele é necessário em **todos**
  os nós HTTP que chamam a API, inclusive os `GET` (sem ele, o n8n só enxerga os
  exercícios públicos e não acharia o exercício pelo título).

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

- Sirva por HTTPS e ligue `COOKIE_SEGURO=true` no `.env`, para o cookie de login só
  trafegar em conexões seguras.
- Sirva o site e a API no mesmo endereço (ex.: um proxy que repassa `/api` para a API).
  O cookie é `SameSite=Lax`: com a API em outro domínio, o navegador não o envia.
- Use uma `API_KEY` longa e aleatória (ex.: `python -c "import secrets; print(secrets.token_urlsafe(32))"`).
- Use uma senha forte no `.env` (`POSTGRES_PASSWORD` e em `DATABASE_URL`). O Postgres
  só aplica a senha ao criar o volume; para trocar depois, use `ALTER USER` no banco
  ou recrie o volume (`docker compose down -v` apaga os dados).
