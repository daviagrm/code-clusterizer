# code-clusterizer

Ferramenta para guardar, visualizar e comparar agrupamentos de códigos de alunos
por estratégia de solução.

| Pasta | O que é |
|---|---|
| [`clusterizer-backend/`](clusterizer-backend/) | API em FastAPI + PostgreSQL: exercícios, submissões, agrupamentos e comparação (ARI) |
| [`clusterizer-frontend/`](clusterizer-frontend/) | Site em React + Vite para ver os agrupamentos e importar arquivos |

O agrupamento em si é feito fora daqui: o n8n (ou a importação no site) envia o
resultado para a API, e o front lê da API.

O site exige login, exceto nos exercícios marcados como públicos, que qualquer pessoa
com o link vê, só para leitura. O n8n acessa com a `API_KEY` (veja o README do backend).

## Rodando tudo localmente

Requisitos: Python 3.11+, Node 20+ e Docker (para o Postgres; sem Docker, dá para
usar SQLite, veja o README do backend).

Terminal 1, a API em http://localhost:8000:

```bash
cd clusterizer-backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # defina a senha do Postgres (2 lugares)
docker compose up -d
uvicorn app.main:app --reload
python -m app.criar_admin        # uma vez, em outro terminal: cria o primeiro admin
```

Terminal 2, o site em http://localhost:5173:

```bash
cd clusterizer-frontend
npm install
npm run dev
```

Em desenvolvimento, o Vite repassa `/api` para a API, então não é preciso configurar
CORS.

Os detalhes de cada parte (modelo de dados, rotas, integração com o n8n, importação
de arquivos, publicação) estão nos READMEs de cada pasta:

- [clusterizer-backend/README.md](clusterizer-backend/README.md)
- [clusterizer-frontend/README.md](clusterizer-frontend/README.md)

## Deploy no Railway

Sobe tudo como um serviço só: o [`Dockerfile`](Dockerfile) da raiz compila o site e
o FastAPI serve as páginas e a API no mesmo domínio. Precisa ser o mesmo domínio:
em dois domínios `*.up.railway.app` o navegador não envia o cookie de login.

1. Faça commit e push do repositório no GitHub.
2. No Railway: **New Project → Deploy from GitHub repo** e escolha este repositório.
   O [`railway.json`](railway.json) já diz para usar o Dockerfile e checar `/api/saude`.
3. No mesmo projeto: **+ New → Database → PostgreSQL**.
4. No serviço da aplicação, em **Variables**:

   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (referência ao banco, pela rede interna) |
   | `COOKIE_SEGURO` | `true` |
   | `API_KEY` | uma chave nova e longa: `python -c "import secrets; print(secrets.token_urlsafe(32))"` |

5. Em **Settings → Networking → Generate Domain**, gere o endereço público.
6. Crie o primeiro admin pelo terminal do Railway (com a [CLI](https://docs.railway.com/guides/cli)):

   ```bash
   railway link          # escolha o projeto e o serviço da aplicação
   railway ssh
   python -m app.criar_admin
   ```

7. No n8n, troque a URL para `https://<seu-domínio>/api` e use a `API_KEY` nova.

Mantenha **1 réplica**: o limite de tentativas de login fica na memória do processo.

### Levar os dados locais (opcional)

No Postgres do Railway, aba **Variables**, copie a `DATABASE_PUBLIC_URL` e rode, com
o Postgres local ligado:

```bash
docker exec -e DESTINO="<DATABASE_PUBLIC_URL>" agrupamentos-api-postgres-1 sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl |
   pg_restore --clean --if-exists --no-owner --no-acl -d "$DESTINO"'
```

Isso substitui o que houver no banco do Railway pelos dados locais. Os exercícios
continuam privados ou públicos como estão aqui.

## Segredos

Senhas e chaves ficam só nos arquivos `.env`, que não vão para o git. Os
`.env.example` de cada pasta são os modelos versionados, sem valores reais.
