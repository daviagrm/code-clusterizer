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

## Segredos

Senhas e chaves ficam só nos arquivos `.env`, que não vão para o git. Os
`.env.example` de cada pasta são os modelos versionados, sem valores reais.
