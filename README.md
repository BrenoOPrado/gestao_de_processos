# Ascendra (SIGPTA)

Sistema de gestão inteligente de processos e tarefas com controle de sobrecarga, perfil de eficiência, feedback ponderado e exportação portátil em PDF.

O projeto é um **monorepo** (npm workspaces) com o front-end (app mobile) separado do back-end (API REST). As regras de negócio, lógicas robustas e o acesso a dados vivem no back-end; o app é um cliente que consome a API.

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
| Dados (API) | Repositório em memória (seed de demonstração), pronto para trocar por Firestore/Postgres |
| Auth (opcional) | Firebase Auth |
| PDF | expo-print + expo-sharing |

## Arquitetura (monorepo)

```
ascendra/                    # Raiz do monorepo (npm workspaces)
├── package.json             # Raiz de workspaces + scripts atalho
│
├── mobile/                  # @ascendra/mobile — app Expo (front-end)
│   ├── app/                 # Rotas (Expo Router) — camada de apresentação
│   │   ├── (auth)/          # Login e cadastro
│   │   └── (app)/           # App autenticado (manager/ e employee/)
│   ├── src/
│   │   ├── components/      # UI reutilizável
│   │   ├── config/          # Tema, Firebase e URL da API (config/api.ts)
│   │   ├── domain/          # Reexporta @ascendra/shared (compatibilidade)
│   │   ├── services/        # api.ts (cliente HTTP tipado) + serviços legados
│   │   ├── stores/          # Estado global (Zustand)
│   │   └── types/           # Reexporta @ascendra/shared
│   ├── app.json · metro.config.js · babel.config.js · tsconfig.json
│   └── .env.example
│
├── shared/                  # @ascendra/shared — fonte ÚNICA de tipos + domínio puro
│   └── src/
│       ├── types.ts         # Entidades e contratos canônicos
│       └── domain/          # Regras puras (sobrecarga, feedback, etapas, datas...)
│
├── backend/                 # @ascendra/backend — API REST (Fastify)
│   └── src/
│       ├── server.ts        # Bootstrap Fastify + CORS + rotas (prefixo /api)
│       ├── config.ts        # Porta e CORS
│       ├── db/              # Repositório (in-memory, seed via mock) — único ponto a trocar
│       ├── services/        # Regras de negócio (processos, feedback, auth)
│       └── routes/          # Endpoints REST
│
├── mock/                    # Dados de demonstração (seed do repositório da API)
├── docs/                    # Documentação
└── firebase/                # Regras Firestore
```

### Fluxo de dados

```
App (Expo)  ──HTTP──▶  API (Fastify)  ──▶  Repositório (in-memory / futuro Firestore)
   │                        │
   └── src/services/api.ts  └── usa @ascendra/shared (tipos + regras de domínio)
```

Front-end e back-end compartilham exatamente os mesmos tipos e regras puras via `@ascendra/shared`, sem duplicação.

## Diferenciais implementados na base

- **Distribuição**: o gestor atribui etapas a colaboradores, a si mesmo ou a outros gestores
- **Motor de sobrecarga**: acima de 95% a nova atribuição a um colaborador exige aceite ou recusa, com mensagem; gestores assumem a carga extra sem pedido de aceite
- **Categorização**: tarefas ativas, reativas e preventivas
- **Etapas sem estimativa**: opcional; não entram em urgência, carga nem avaliação
- **Estimativa só para o gestor**: o colaborador não vê a estimativa de cada etapa nem o total do processo; informa só o valor realizado na conclusão, na unidade definida pela organização
- **Unidade de esforço**: números genéricos; o gestor que criou a organização escolhe o texto ao lado (`h`, `min`, `cliques`, `atendimentos`…)
- **Perfil de eficiência**: ponderado por categoria, mínimo 10 etapas avaliadas
- **Avaliação coletiva da gestão**: colaboradores dão nota e justificativa por tópico (anônimo para o gestor); o tópico padrão é `Como avalia a gestão de '{nome}'?`; disparo manual ou por frequência; as notas viram eficiência em gestão
- **Exportação PDF**: pelo próprio usuário — símbolo Ascendra, eficiências em texto e cor (sem percentual), processos realizados, período em atividade e evolução mensal; sem avaliações internas do gestor
- **Lista de processos**: em andamento, modelos reativos aguardando ativação (retrátil), histórico de concluídos (retrátil) e exclusão com restauração em 7 dias — o colaborador vê só o que o envolve, os reativos que pode ativar e os cancelados em que atuou
- **Dashboard**: KPIs de carga, gráficos de eficiência da equipe e do colaborador, e status da equipe
- **Notificações**: o colaborador recebe atualizações dos processos em que atua e das avaliações; o gestor recebe alterações da equipe e solicitações (impedimento, avaliação, ativação)
- **Papéis**: gestor e funcionário com navegação distinta
- **Organizações**: o mesmo app atende várias empresas; cada sessão só vê a própria (`organizationId` no JWT)
- **Convites**: o gestor chama colaboradores/gestores por e-mail; a API envia o link (12 horas, uso único)
- **Segurança**: senha com hash scrypt, sessão JWT, feedback cifrado (AES-GCM) só para o gestor, eficiência do perfil assinada e recalculada no servidor
- **Modo demo**: funciona sem Firebase configurado

## Como executar

Requer **Node 18+**. A instalação é feita uma única vez na raiz (npm workspaces instala mobile, `shared` e `backend`).

```bash
cd ascendra
npm install
```

### 1) Suba a API (back-end)

```bash
npm run backend
# API em http://localhost:4000  (health: http://localhost:4000/health)
```

Configuração opcional em `backend/.env` (copie de `backend/.env.example`): `PORT`, `CORS_ORIGIN`, `AUTH_SECRET`, `DATA_SECRET`, `PUBLIC_APP_URL` (base dos links de convite; padrão `http://localhost:8081`) e **SMTP** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`) para o convite chegar na caixa de e-mail.

### 2) Aponte o app para a API

Crie um `.env` em **`mobile/`** definindo a URL base conforme o alvo:

```bash
# Web / iOS Simulator
EXPO_PUBLIC_API_URL=http://localhost:4000/api
# Emulador Android
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api
# Dispositivo físico (Expo Go): use o IP da sua máquina na rede local
EXPO_PUBLIC_API_URL=http://192.168.0.10:4000/api
```

### 3) Suba o app (front-end)

```bash
npm run mobile            # a partir da raiz (equivale a: cd mobile && npx expo start)
# na primeira vez, limpe o cache:  cd mobile && npx expo start -c
```

> **Importante:** use `-c` na primeira execução após atualizar o projeto (limpa o cache).

Depois:
- Pressione **`w`** para abrir no navegador
- Ou escaneie o QR Code no **Expo Go** (Android)

### Verificação de tipos

```bash
npm run typecheck:shared
npm run typecheck:backend
```

### Modo demonstração

Sem arquivo `.env`, use os botões na tela de login:
- **Entrar como Gestor**
- **Entrar como Funcionário**

Não é necessário Firebase para testar.

### Firebase (produção)

1. Copie `.env.example` para `.env`
2. Preencha as variáveis `EXPO_PUBLIC_FIREBASE_*` do console Firebase
3. Implante as regras: `firebase deploy --only firestore:rules`

## Design

Paleta e fluxos baseados no protótipo Figma SIGPTA Mobile App:

- Primary: `#3F51B5`
- Secondary: `#6C4CE8`
- Accent: `#F6B93B`
- Success: `#1FBF75`
- Background: `#F7F8FA`

## Solução de problemas

| Problema | Causa | Solução |
|----------|-------|---------|
| Tela branca no navegador | Dependências faltando ou cache antigo | `npm install` e `npx expo start -c` |
| Erro no celular (Expo Go) | Mesmo problema de build | Feche o Expo Go, rode `npx expo start -c` e escaneie de novo |
| `babel-preset-expo` não encontrado | Instalação incompleta | `npm install` dentro da pasta `ascendra` |

Se ainda falhar, copie a mensagem de erro do terminal e peça ajuda.

## Roadmap

- [ ] Cloud Functions (conflito de edição, histórico mensal)
- [ ] Integração FCM para notificações push
- [ ] Persistência Firestore em tempo real
- [ ] Avaliação mensal do gestor (0–10)
- [ ] Testes automatizados

## Licença

Projeto acadêmico — FATEC Mogi das Cruzes, 2026.
