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
DATABASE_PATH=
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
├── db/           Repositório SQLite (schema, load/save)
├── services/     Regras de negócio (auth, processes, feedback)
└── routes/       Endpoints REST
```

## Dados

O repositório usa **SQLite**. Na primeira execução o arquivo é criado vazio; organizações, usuários e processos entram pelo cadastro e pelo uso da API. Depois disso, criações, edições e respostas sobrevivem ao restart da API.

O arquivo padrão fica em `%LOCALAPPDATA%/Ascendra/ascendra.sqlite` (Windows) ou `~/.local/share/ascendra/ascendra.sqlite`. Defina `DATABASE_PATH` para outro lugar. `DATABASE_RESET=1` apaga o arquivo e começa de novo, sem dados.

Senhas entram com hash scrypt; feedback, justificativas e textos sensíveis ficam cifrados no disco (`DATA_SECRET`). Cada tabela de negócio tem `organization_id`.

Tipos e regras de domínio vêm de `@ascendra/shared`, compartilhados com o app.

Veja a referência completa de endpoints em `../docs/ARQUITETURA_E_REGRAS.md` (seção 13).
