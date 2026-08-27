# @ascendra/backend

API REST do Ascendra em **Fastify + TypeScript**. Concentra as regras de negócio, as lógicas robustas e o acesso a dados. O app mobile é um cliente que consome esta API.

## Executar

A instalação é feita na **raiz do monorepo** (`ascendra/`):

```bash
cd ascendra
npm install
npm run backend        # sobe a API em modo dev (ts-node-dev, reload automático)
```

- Base: `http://localhost:4000/api`
- Health: `http://localhost:4000/health`

Configuração opcional (`backend/.env`, copie de `.env.example`):

```
PORT=4000
CORS_ORIGIN=*
AUTH_SECRET=
DATA_SECRET=
PUBLIC_APP_URL=http://localhost:8081
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
```

O convite de colaborador/gestor só é enviado se o SMTP estiver preenchido. No Gmail, use uma **senha de app** (não a senha da conta).

## Build de produção

```bash
npm run backend:build   # gera dist/ com tsup
npm run backend:start   # node dist/server.js
```

## Estrutura

```
src/
├── server.ts     Bootstrap Fastify + CORS + registro de rotas (prefixo /api)
├── config.ts     PORT / CORS_ORIGIN
├── errors.ts     HttpError → status HTTP
├── db/           Repositório (in-memory; único ponto a trocar por Firestore/Postgres)
├── services/     Regras de negócio (auth, processes, feedback)
└── routes/       Endpoints REST
```

## Dados

Hoje o repositório é **em memória**, populado com o seed de demonstração de `mock/`. Como os serviços dependem apenas de `src/db`, migrar para Firestore/Postgres significa reimplementar somente `src/db/index.ts`.

Tipos e regras de domínio vêm de `@ascendra/shared`, compartilhados com o app.

Veja a referência completa de endpoints em `../docs/ARQUITETURA_E_REGRAS.md` (seção 13).
