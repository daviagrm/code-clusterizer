# clusterizer-frontend

Front em React + Vite para visualizar os agrupamentos guardados pela
API (`../clusterizer-backend`). Os dados chegam pelo n8n ou pela importação de arquivos no
próprio site.

## Rodando

Requisitos: Node 20+ e a API rodando em `http://localhost:8000`.

```bash
npm install
npm run dev        # http://localhost:5173
```

Em desenvolvimento, o Vite repassa `/api/...` para `localhost:8000`
(`vite.config.ts`), então não é preciso configurar CORS.

## Telas

- **Exercícios** (`/`): lista com nº de submissões e de agrupamentos; botão
  **Novo exercício**.
- **Exercício** (`/exercicios/:id`): enunciado e agrupamentos recebidos. O botão **Importar códigos / agrupamento** abre a importação.
- **Agrupamento** (`/agrupamentos/:id`): gráfico do tamanho dos grupos (clique numa
  barra), descrição de cada grupo, código de cada submissão com destaque de sintaxe,
  avisos de submissões fora de grupos ou repetidas e a resposta bruta do LLM.

## Importação

Na página do exercício, com prévia antes de gravar:

1. **Códigos** (arquivos ou uma pasta inteira): cada arquivo vira uma submissão, com
   o nome do arquivo como identificador (ex.: `5465_2840_4581.log`).
2. **Agrupamento**, em um destes formatos:
   - **JSON** do LLM: `{"grupos": [{"rotulo", "descricao", "atende_ao_enunciado",
     "codigos": [...]}]}`. O arquivo inteiro é guardado como resposta bruta.
   - **CSV ou XLSX** (1ª aba), com cabeçalho. Colunas: `grupo` (ou `rotulo`),
     `codigo` (ou `codigos`) e, opcionalmente, `descricao` e `atende_ao_enunciado`
     (sim/não). Pode ser uma linha por submissão, repetindo o grupo, ou uma linha
     por grupo com os códigos separados por vírgula ou `;`.

Os códigos citados no agrupamento precisam existir no exercício (já cadastrados ou
escolhidos no passo 1); a prévia lista os que faltam. A leitura dos arquivos é feita
no navegador (`src/importacao.ts`).

## Login

O site usa o login da API (cookie de sessão; ver o README do backend). Sem login,
aparecem só os exercícios públicos, para leitura. Logado, aparecem todos, junto com
as ações de criar, importar e tornar público ou privado. Admins também veem a página
"Usuários". O estado do login fica em `src/autenticacao.tsx`.

Não coloque a `API_KEY` da API no front: ela é só para máquinas, como o n8n.

## Estrutura

```
src/
  tipos.ts               tipos das respostas da API (espelham clusterizer-backend/app/schemas.py)
  api.ts                 fetch + hook useBusca + formatação de data
  autenticacao.tsx       quem está logado (contexto) + entrar / sair
  importacao.ts          leitura de JSON / CSV / XLSX e dos arquivos de código
  components/
    Campos.tsx           campos de formulário (Radix Label, para React Hook Form)
    Importacao.tsx       painel de importação com prévia
    CodigoFonte.tsx      código com highlight.js (C, C++, Java, Python)
    Estado.tsx           "carregando…" / mensagem de erro
  pages/                 uma página por rota
  estilos.css
```

A linguagem do destaque é detectada automaticamente. Para fixar, envie
`"metadados": {"linguagem": "c"}` ao cadastrar a submissão.

## Publicando

```bash
npm run typecheck  # só verifica os tipos (tsc)
npm run build      # verifica os tipos e gera a pasta dist/
```

`dist/` é um site estático. Se o front e a API ficarem no mesmo domínio (ex.:
Nginx servindo `dist/` e repassando `/api` para o uvicorn), não há nada a mudar.
Se a API ficar em outro endereço, crie um `.env` com
`VITE_API_URL=https://endereco-da-api/api` antes do build e inclua o endereço do
site em `CORS_ORIGINS` na API.
