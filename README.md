# Ascendra

Sistema de gestão inteligente de processos e tarefas com controle de sobrecarga, perfil de eficiência, feedback ponderado e exportação portátil em PDF.

O projeto é um **monorepo** (npm workspaces) com três pacotes: o app (`mobile`), a API (`backend`) e o domínio compartilhado (`shared`). Regras robustas e dados ficam no back-end; o app é um cliente HTTP. `@ascendra/shared` é TypeScript puro (tipos + regras), sem Fastify e sem React Native — deve permanecer separado.

## Stack

| Camada | Tecnologia |
|--------|------------|
| Mobile (front-end) | React Native + Expo (SDK 56) |
| API (back-end) | Fastify + TypeScript |
| Domínio/Tipos compartilhados | TypeScript puro (`@ascendra/shared`) |
| Linguagem | TypeScript |
| Navegação | Expo Router |
| UI | React Native Paper |
| Estado | Zustand |
| Dados (API) | PostgreSQL relacional (31 tabelas, gravação incremental; working set em memória) |
| Auth | JWT emitido pela API |
| PDF | expo-print + expo-sharing |
| Testes de domínio | Vitest em `@ascendra/shared` (`npm test`) |

## Arquitetura (monorepo)

```
ascendra/                    # Raiz do monorepo (npm workspaces)
├── package.json             # Workspaces + atalhos (dev, postgres, test)
├── dev.js                   # npm run dev: Postgres → API → app
├── docker-compose.yml       # PostgreSQL (e API opcional)
├── Dockerfile               # Imagem da API
│
├── mobile/                  # @ascendra/mobile — app Expo
│   ├── app/                 # Rotas (Expo Router)
│   │   ├── (auth)/          # Login, cadastro, esqueceu a senha
│   │   ├── (app)/           # App autenticado + configurações
│   │   └── privacy.tsx      # Política de privacidade
│   ├── src/
│   │   ├── components/      # UI reutilizável
│   │   ├── config/          # Tema, estilos, URL da API
│   │   ├── i18n/            # pt / en
│   │   ├── services/        # Cliente HTTP tipado + serviços
│   │   ├── stores/          # Zustand
│   │   └── types/           # Reexporta @ascendra/shared
│   └── .env.example         # Copie para .env no aparelho novo
│
├── shared/                  # @ascendra/shared — tipos + domínio puro
│   └── src/
│       ├── types.ts
│       ├── privacy-policy.ts
│       └── domain/          # Regras puras + testes Vitest
│
├── backend/                 # @ascendra/backend — API REST
│   └── src/
│       ├── server.ts        # Fastify + CORS + /api + /health
│       ├── db/              # PostgreSQL (esquema relacional, mapeamento e persistência)
│       ├── store/           # Working set em memória
│       ├── services/        # Regras de negócio
│       ├── routes/          # Endpoints REST
│       └── security/        # JWT, senhas, cofre, SMTP reset
│   └── .env.example         # Copie para .env no aparelho novo
│
└── docs/                    # Arquitetura, Play Store, etc.
```

### Fluxo de dados

```
App (Expo)  ──HTTP──▶  API (Fastify)  ──▶  store (RAM)  ──▶  PostgreSQL
   │                        │
   └── src/services/api.ts  └── usa @ascendra/shared (tipos + regras)
```

## Diferenciais implementados na base

- **Distribuição**: o gestor atribui etapas a colaboradores, a si mesmo ou a outros gestores
- **Conclusão compartilhada**: todos os responsáveis concluem a etapa; o gestor pode concluir em nome de alguém (o destinatário concorda ou discorda)
- **Comentários na etapa**: participantes comentam; editar/apagar só nas 3 horas seguintes; os demais são notificados
- **Desvio de esforço**: se o colaborador informa realizado ≥ 30% acima ou abaixo da estimativa, o gestor recebe aviso
- **Conflito de edição**: se outra pessoa salvou antes, a API responde 409 e o app pede para recarregar
- **Offline**: sem rede o app fica só leitura (faixa de aviso)
- **Motor de sobrecarga**: acima de 95% a nova atribuição a um colaborador exige aceite ou recusa, com mensagem; gestores assumem a carga extra sem pedido de aceite
- **Categorização**: tarefas ativas, reativas e preventivas
- **Etapas sem estimativa**: opcional; não entram em urgência, carga nem avaliação
- **Estimativa só para o gestor**: o colaborador não vê a estimativa; informa só o valor realizado na conclusão
- **Unidade de esforço**: o fundador escolhe o tipo (**Tempo** ou **Outro**) e o texto ao lado (`h`, `min`, `cliques`…). Urgência só entra no cálculo quando a métrica é por tempo; em “Outro”, a carga usa o número puro
- **Cores da organização**: opcionais no cadastro (só depois de um clique); o tema pode seguir a marca
- **Idioma, tema e tamanho da fonte**: preferências da conta (pt/en, claro/escuro/organização)
- **Perfil de eficiência**: ponderado por categoria, mínimo 10 etapas avaliadas; histórico mensal interno
- **Avaliação coletiva da gestão**: colaboradores dão nota e justificativa por tópico (anônimo para o gestor)
- **Exportação PDF**: pelo próprio usuário — faixas em texto e cor, sem avaliações internas do gestor
- **Lista de processos**: em andamento, modelos reativos, histórico e exclusão com restauração em 7 dias
- **Senha**: mínimo 12 caracteres, campo + repetir no cadastro, convite, troca e redefinição; esqueceu a senha envia código de 6 dígitos (15 min, SMTP)
- **Convites**: o gestor informa e-mail, papel, **cargo** e **carga semanal** (na unidade da organização); link de 12 horas, uso único. Ao aceitar, cargo e capacidade passam para a conta
- **Organizações**: o mesmo app atende várias empresas; cada sessão só vê a própria (`organizationId` no JWT)
- **Segurança**: hash scrypt, JWT, PostgreSQL com `organization_id`, textos sensíveis cifrados (AES-GCM), eficiência assinada no servidor
- **Segredos**: `AUTH_SECRET` e `DATA_SECRET` vazios são gerados e ficam no cofre do SO (não no `.env` do OneDrive)

## Como executar

Requer **Node 18+** e **Docker** (PostgreSQL). A instalação é uma vez na raiz.

```bash
cd ascendra
npm install
```

No aparelho novo, copie os templates (não vão senha SMTP nem cofre no Git):

```
backend/.env.example  →  backend/.env
mobile/.env.example   →  mobile/.env
```

### 1) Suba tudo (Postgres, API e app)

```bash
npm run dev
```

Isso executa `dev.js`: sobe o Postgres, espera aceitar conexão (até 180 s) e então API + app. Health: `http://localhost:4000/health` (`persistence: postgres`). À parte: `npm run postgres`, `npm run backend`, `npm run mobile`.

`npm run postgres` usa Docker em `localhost:5432`. Os dados ficam no volume Docker e **permanecem** ao reiniciar o PC ou parar os containers. Sem esse banco a API não inicia. Não rode `docker compose down -v` se quiser manter as organizações.

Em `backend/.env` (a partir do `.env.example`): `DATABASE_URL`, `PUBLIC_APP_URL` (links de convite; padrão `http://localhost:8081`) e **SMTP** para convite e código de senha. `AUTH_SECRET` / `DATA_SECRET` vazios geram o cofre automaticamente.

### 2) Aponte o app para a API

`mobile/.env` (copie de `mobile/.env.example`):

```bash
# Web / iOS Simulator
EXPO_PUBLIC_API_URL=http://localhost:4000/api
# Emulador Android
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api
# Dispositivo físico (Expo Go): IP do PC na LAN
EXPO_PUBLIC_API_URL=http://192.168.0.10:4000/api
```

No celular, veja também `mobile/CELULAR.md`.

### 3) Suba só o app (se a API já estiver no ar)

```bash
npm run mobile
# na primeira vez após atualizar: cd mobile && npx expo start -c
```

Depois: **`w`** no navegador ou QR no **Expo Go** (SDK 56).

### Verificação e testes

```bash
npm run typecheck:shared
npm run typecheck:backend
npm test                      # 240 testes: shared, backend e app (lógica)
npm run test:coverage         # mesma suíte com cobertura; falha abaixo de 90%
```

A suíte de integração com PostgreSQL real usa um banco de teste separado (o nome precisa conter "test"). Sem essa variável, os testes de banco são ignorados:

```powershell
$env:TEST_DATABASE_URL="postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra_test"
npm run test:coverage
```

Cobertura medida: domínio compartilhado 95,9%, backend 90,05% (com a integração) e lógica do app 90,57%. As telas (componentes e rotas) não entram na medição: testá-las exige um ambiente de renderização próprio.

### Primeiro acesso

Na tela de login, crie uma organização ou entre com uma conta já cadastrada. Há **Esqueceu a senha** (código no e-mail, se o SMTP estiver configurado). O banco começa vazio.

Para publicar na Google Play, siga `docs/PLAY_STORE.md`. Arquitetura e regras: `docs/ARQUITETURA_E_REGRAS.md`.

O Git do projeto é a pasta **`ascendra/`**. Commite de lá.

## Solução de problemas

| Problema | Causa | Solução |
|----------|-------|---------|
| Tela branca no navegador | Dependências ou cache | `npm install` e `npx expo start -c` |
| Erro no celular (Expo Go) | Build antigo | Feche o Expo Go, `npx expo start -c` e escaneie de novo |
| `babel-preset-expo` não encontrado | Instalação incompleta | `npm install` dentro de `ascendra` |
| API não sobe / Postgres | Docker parado ou banco ainda não aceita conexão | Abra o Docker Desktop e rode `npm run dev` (espera até 180 s) |
| Convite ou código de senha não chega | SMTP vazio ou senha de app incorreta | Preencha `SMTP_*` no `backend/.env` (Gmail: senha de app) |

Se ainda falhar, copie a mensagem de erro do terminal e peça ajuda.

## Licença

Projeto acadêmico — FATEC Mogi das Cruzes, 2026.
