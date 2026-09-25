# Publicar o Ascendra na Google Play

O código já está preparado para um AAB de produção. O que falta é conta, servidor HTTPS e a ficha da loja — isso não dá para fazer só no repositório.

## Já está no projeto

- Perfil EAS `production` gera **Android App Bundle** (exigência da Play).
- Build de produção **recusa HTTP**: defina `EXPO_PUBLIC_API_URL` com `https://.../api`.
- `usesCleartextTraffic` só no preview/dev; produção usa HTTPS.
- Política de privacidade no app (`/privacy`) e na API (`GET /privacy`) — use essa URL na ficha da Play.
- Exclusão de conta (exigência da política de dados da Google): Configurações → Privacidade.
- Deep link de convite (`ascendra://register`) e página `/invite` na API.
- Conta do revisor: `REVIEWER_EMAIL` + `REVIEWER_PASSWORD` (mín. 12 caracteres) na API.
- Docker da API: `docker compose up --build` na pasta `ascendra/` (com `backend/.env` preenchido).
- `expo-notifications` removido do binário nativo (não há push; só o inbox interno).

## 1. Subir a API na internet

1. Copie `backend/.env.example` para `backend/.env`.
2. Se `AUTH_SECRET` e `DATA_SECRET` não vierem do ambiente do servidor, a API gera e guarda fora do git (no Windows, DPAPI). Não coloque essas chaves no `.env` versionado nem no OneDrive.
3. `PUBLIC_APP_URL=https://api.seudominio.com` (origem pública da API, sem `/api`).
4. `SUPPORT_EMAIL`, SMTP (convites) e a conta `REVIEWER_*`.
5. `NODE_ENV=production`.
6. Publique com Docker, Railway, Render ou um VPS. Confira `https://api.seudominio.com/health` e `https://api.seudominio.com/privacy`.
7. Coloque HTTPS na frente (Caddy, nginx, o próprio provedor).

Disco persistente no PostgreSQL (`DATABASE_URL` + volume do Postgres). Sem volume, cada redeploy apaga as organizações.

## 2. Conta Expo e EAS

Na pasta `ascendra/mobile`:

```bash
npm i -g eas-cli
eas login
eas init
```

O `eas init` gera um `projectId`. Cole em `EAS_PROJECT_ID` no ambiente de build ou rode de novo o init para o EAS gravar o id.

Secret da API no EAS (obrigatório no profile production):

```bash
eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.seudominio.com/api
```

Opcional: `eas secret:create --name EXPO_PUBLIC_PRIVACY_URL --value https://api.seudominio.com/privacy`

Build e envio:

```bash
eas build --platform android --profile production
eas submit --platform android --profile production
```

O submit sobe em **rascunho na faixa interna**. A primeira vez a Play pede conta de serviço Google (JSON) — `eas credentials` guia o upload. O keystore fica no EAS; não apague.

## 3. Play Console (você precisa fazer)

1. Conta de desenvolvedor Google Play (taxa única) e verificação de identidade.
2. Criar o app **Ascendra**, pacote `com.ascendra.app` (se o nome estiver tomado, troque `android.package` no `app.config.js` **antes** do primeiro AAB).
3. Play App Signing: escolha chave gerada pela Google.
4. Faixa de teste **interno** ou **fechado**: envie o AAB (`eas submit` já deixa rascunho interno).
5. **Acesso ao app**: informe e-mail e senha do `REVIEWER_*` para a Google testar o login.
6. Política de privacidade: `https://api.seudominio.com/privacy`.
7. Data safety: coleta nome, e-mail, senha (hash), dados de atividade da organização; não vende dados; não tem anúncios; exclusão de conta no app.
8. Classificação etária, público 18+, sem anúncios, categoria Produtividade.
9. Assets da loja (não estão no git; gere no celular/Figma):
   - Ícone 512×512
   - Feature graphic 1024×500
   - Pelo menos 2 screenshots de telefone
10. Se a conta Play for **pessoal criada depois de 13/11/2023**: teste fechado com **12 pessoas inscritas por 14 dias** antes de pedir produção.

## Textos sugeridos para a ficha

**Nome:** Ascendra

**Descrição curta (PT, máx. 80):** Gestão de processos e carga de equipe, com feedback e eficiência.

**Descrição longa (PT):**
Ascendra ajuda gestores e colaboradores a organizar processos em etapas, distribuir responsáveis, acompanhar sobrecarga e registrar feedback de desempenho. Cada organização vê só os próprios dados. Contas são criadas no app; convites vão por e-mail.

**Short description (EN):** Process and workload management with feedback and efficiency tracking.

## Data safety (resumo)

- Coletado: e-mail, nome, senha (hash), dados de processos/avaliações da organização.
- Finalidade: funcionalidade do app (conta e gestão).
- Compartilhado: não (fica na organização da instância).
- Criptografia em trânsito: sim (HTTPS).
- Usuário pode pedir exclusão: sim (no app).
- Meninos: o app não é dirigido a crianças.

## Depois do primeiro AAB

Cada atualização: `eas build --platform android --profile production` (o `autoIncrement` sobe o `versionCode` no EAS). Não reutilize o mesmo versionCode.
