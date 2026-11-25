# Ascendra — Arquitetura e Regras de Negócio

Documento de referência do sistema de gestão de processos, carga de trabalho e feedback de desempenho.

**Versão do app:** 1.0.0  
**Última atualização:** 25 de setembro de 2026

---

## 1. Visão geral

O **Ascendra** é uma aplicação multiplataforma (Expo / React Native) para gestão de atividades organizacionais. O gestor define processos compostos por etapas (sequenciais ou paralelas), distribui responsáveis, acompanha carga, analisa a evolução da equipe e avalia o resultado. Colaboradores executam etapas, reportam impedimentos e consultam seu histórico de eficiência — inclusive em PDF portátil, gerado pelo próprio usuário.

### Objetivos principais

- Modelar atividades nas classificações **Ativa**, **Reativa** e **Preventiva**
- Representar fluxos com dependências entre etapas (incluindo ramificações paralelas)
- Calcular carga de trabalho; quando a métrica da organização é **Tempo**, ponderar pela urgência do prazo
- Distribuir feedback do gestor de forma justa entre responsáveis, sem nota individual obrigatória por etapa
- Garantir rastreabilidade e auditoria das notas derivadas
- Exportar o perfil de eficiência em PDF (dados não sensíveis, apenas do próprio colaborador)
- Acompanhar a evolução mensal da equipe e do colaborador (Dashboard)

---

## 2. Stack tecnológica

O projeto é um **monorepo (npm workspaces)** com front-end e back-end separados.

| Camada                    | Tecnologia                                             |
|---------------------------|--------------------------------------------------------|
| Front-end (mobile)        | Expo ~56, React 19, React Native 0.85                  |
| Back-end (API)            | Fastify + TypeScript (`@ascendra/backend`)             |
| Tipos + domínio (shared)  | TypeScript puro (`@ascendra/shared`)                   |
| Navegação                 | Expo Router (file-based routing)                       |
| UI                        | React Native Paper, componentes em `src/components`    |
| Estado global (app)       | Zustand (`src/stores`)                                 |
| Cliente HTTP (app)        | `src/services/api.ts` (tipado sobre `fetch`)           |
| Dados (API)               | PostgreSQL + working set em `backend/src/store`        |
| Auth                      | JWT emitido pela API (`AUTH_SECRET`)                   |
| i18n (app)                | pt / en (`mobile/src/i18n`)                            |
| Testes de domínio         | Vitest em `@ascendra/shared` (`npm test`)              |

---

## 3. Arquitetura em camadas (front/back separados)

```
FRONT-END (app Expo)                         BACK-END (API Fastify)
┌───────────────────────────────┐            ┌───────────────────────────────┐
│ app/         Telas (Router)    │            │ routes/     Endpoints REST     │
├───────────────────────────────┤            ├───────────────────────────────┤
│ src/components/  UI            │            │ services/   Regras de negócio  │
├───────────────────────────────┤   HTTP     ├───────────────────────────────┤
│ src/stores/   Estado (Zustand)│  ───────▶  │ store/      Working set (RAM) │
├───────────────────────────────┤   /api     ├───────────────────────────────┤
│ src/services/api.ts  Cliente  │            │ db/         PostgreSQL         │
└───────────────────────────────┘            └───────────────────────────────┘
            │                                              │
            └──────────────┬───────────────────────────────┘
                           ▼
        @ascendra/shared  (tipos canônicos + domínio puro)
   types.ts · workload-engine · feedback-engine · process-* · step-* · date-format
```

### Princípios

1. **Separação front/back** — o app não acessa dados nem executa regras robustas diretamente; ele chama a API REST via `src/services/api.ts`.
2. **Domínio compartilhado** — fórmulas, validações e rotulagem vivem em `@ascendra/shared` e são usadas **igualmente** pelo back-end (autoridade) e pelo app (exibição/validação de formulário). Sem duplicação.
3. **Shared permanece separado** — pacote sem Fastify, sem React Native e sem banco. Não misturar em `backend/` nem em `mobile/`: é o contrato comum, não um terceiro runtime.
4. **Back-end dono da verdade** — `backend/src/services` orquestra as regras; `backend/src/db` persiste; `backend/src/store` é o working set em memória.
5. **Tipos centralizados** — entidades e contratos em `@ascendra/shared`; o app importa via `@/types` e `@/domain`.

---

## 4. Estrutura de pastas (monorepo)

```
ascendra/                    Raiz do monorepo (npm workspaces)
├── dev.js                   npm run dev (Postgres → API → app)
├── docker-compose.yml       PostgreSQL local (+ API em Docker)
├── docs/                    Este arquivo, PLAY_STORE.md
├── mobile/                  @ascendra/mobile — app Expo
│   ├── app/
│   │   ├── (auth)/          Login, cadastro, esqueceu a senha
│   │   ├── (app)/
│   │   │   ├── (manager)/   Dashboard, Carga, Processos, Equipe, Feedback, Perfil
│   │   │   ├── (employee)/  Tarefas, Processos, Gestão (se liberada), Perfil
│   │   │   └── settings/    Tema, fonte, idioma, senha, unidade (Tempo/Outro), cores
│   │   └── privacy.tsx
│   ├── src/
│   │   ├── components/      UI (process/, layout/, ui/, auth/)
│   │   ├── config/          Tema, estilos (styles.ts), URL da API
│   │   ├── i18n/            Catálogo pt/en
│   │   ├── services/        api.ts + serviços
│   │   ├── stores/          Zustand
│   │   └── types/           Reexporta @ascendra/shared
│   └── .env.example
│
├── shared/                  @ascendra/shared — tipos + domínio puro
│   └── src/
│       ├── types.ts
│       ├── privacy-policy.ts
│       ├── domain/          Regras puras + *.test.ts (Vitest)
│       └── index.ts
│
└── backend/                 @ascendra/backend — API REST
    ├── src/
    │   ├── server.ts        Fastify + CORS + /api + /health
    │   ├── config.ts        PORT, CORS, SMTP, DATABASE_URL
    │   ├── mail.ts          Convite e código de senha
    │   ├── db/              Contrato, schema, load/save PostgreSQL
    │   ├── store/           Working set em memória
    │   ├── security/        JWT, scrypt, cofre DPAPI, reset, tenant
    │   ├── services/        auth, invites, processes, comments, feedback…
    │   └── routes/          Endpoints REST
    └── .env.example
```

### Módulos de domínio (`shared/src/domain/`)

| Arquivo                 | Responsabilidade                                      |
|-------------------------|-------------------------------------------------------|
| `process-instance.ts`   | Ciclo de vida: reativo dormante, ativação, prazos     |
| `process-form.ts`       | Validação de formulário de processo                   |
| `process-distribution.ts` | Análise topológica, paralelismo, validação de carga |
| `step-labels.ts`        | Numeração visual das etapas (1, 2-A, 3-AB…)           |
| `step-completion.ts`    | Início/conclusão; etapa só fecha quando **todos** os assignees concluem |
| `step-assignees.ts`     | Múltiplos responsáveis por etapa                      |
| `step-comments.ts`      | Janela de 3 h para editar/apagar comentário           |
| `edit-conflict.ts`      | Conflito otimista (`expectedUpdatedAt` → 409)         |
| `workload-engine.ts`    | Urgência, peso, carga e capacidade                    |
| `feedback-engine.ts`    | Distribuição de notas e eficiência                    |
| `management-review.ts`  | Avaliação coletiva anônima da gestão                  |
| `monthly-history.ts`    | Upsert do histórico mensal interno                    |
| `process-deletion.ts`   | Exclusão, restauração 7 dias, consentimentos          |
| `overload-consent.ts`   | Aceite/recusa de sobrecarga                           |
| `effort-unit.ts`        | Texto da unidade, tipo Tempo/Outro, cargo e carga do convite |
| `date-format.ts`        | Formato único **DD-MM-AAAA**                          |
| `permissions.ts`        | Acessos do colaborador (criar/editar/excluir os próprios processos) |
| `efficiency-display.ts` | Faixas de eficiência na UI/PDF (texto e cor, sem percentual) |
| `app-theme.ts` / `app-font-size.ts` / `app-language.ts` | Preferências de aparência e idioma |
| `privacy-policy.ts`     | Texto da política (app e página pública da API)       |

---

## 5. Modelo de domínio

### 5.1 Entidades principais

#### Organização e usuários

- **Organization** — empresa/tenant. Várias organizações usam o mesmo app e a mesma API, sem ver dados umas das outras. Campos: `createdBy` (gestor fundador), `effortMetricKind` (`time` \| `other`, padrão `time`), `effortUnitLabel` (texto ao lado dos números, padrão `h`) e `brandColors` opcional (`primary`, `secondary`, `accent`). No cadastro as barras de cor só aparecem depois de um clique; sem cores a organização usa a paleta padrão.
- **User** — `manager` ou `employee`; possui `organizationId`, `jobTitle`, `maxCapacityHours` (capacidade semanal informada no convite; o fundador nasce com 40), `currentLoadHours` calculada e preferências `themePreference` / `fontSizePreference` / `languagePreference`. O e-mail é único no sistema (uma pessoa, uma organização). Colaboradores têm `permissions` (`createProcesses`, `editOwnProcesses`, `deleteOwnProcesses`), todas **desligadas** por padrão; o gestor liga ou desliga em **Equipe**. Gestores ignoram essas flags e têm acesso completo.
- Papéis definem rotas e permissões na UI
- **Cadastro:** o primeiro gestor cria a organização (senha + repetir, mín. 12). Colaboradores e outros gestores entram só por **convite** (e-mail + link; senha + repetir).
- **Unidade de esforço:** as etapas usam **números** (`estimatedHours` / `actualHours` no modelo). O fundador, em **Configurações**, escolhe o **tipo** (**Tempo** ou **Outro**) e o texto ao lado (`h`, `min`, `cliques`, `atendimentos`, etc.). Só ele pode editar. **Tempo** aplica urgência de prazo na carga; **Outro** não calcula urgência e usa o número puro.
- **Convite:** o gestor informa e-mail, papel, **cargo** (2–80 caracteres) e **carga semanal** (1–999 na unidade da organização). Token aleatório (32 bytes), guardado só como **SHA-256**; vale **12 horas**; **uso único**. Ao aceitar, `jobTitle` e `maxCapacityHours` passam para a conta. Se expirar, for usado ou vazar, o gestor envia outro (o anterior é revogado e copia cargo e carga).
- **Esqueceu a senha:** só se o e-mail já tiver conta (senão 404). Código de 6 dígitos por e-mail (hash SHA-256, 15 min, no máximo 5 pedidos / 5 tentativas por janela). Exige SMTP.

#### Processo (`Process`)

Representa uma **atividade** (ou modelo reativo). Campos relevantes:

| Campo               | Descrição |
|---------------------|-----------|
| `category`          | `active` \| `reactive` \| `preventive` |
| `scheduleMode`      | `occasional` \| `recurring` |
| `recurrence`        | Intervalo quando recorrente (diário, semanal, etc.) |
| `status`            | `draft` → `pending` → `in_progress` → `completed` (etc.) |
| `activationStatus`  | `dormant` \| `active` \| `completed` |
| `deadline`          | Prazo absoluto (DD-MM-AAAA), opcional |
| `deadlineRelative*` | Prazo relativo a `activatedAt` / `startedAt` |
| `urgency`           | % calculado a partir do prazo e horas restantes **somente** se a organização usa métrica **Tempo**; senão permanece 0 |
| `managerId`         | Gestor responsável pelo processo na organização (notificações, feedback) |
| `createdBy`         | Quem cadastrou o processo (colaborador só edita/exclui os que ele criou) |
| `isReactiveTemplate`| Modelo reativo aguardando ativação |
| `activatorIds`      | Colaboradores autorizados a ativar modelo reativo |
| `templateId`        | Referência ao modelo em instâncias reativas |
| `instanceDescription` | Descrição da ocorrência (mín. 50 caracteres) |

#### Etapa (`Step`)

Unidade executável dentro de um processo:

| Campo            | Descrição |
|------------------|-----------|
| `estimatedHours` | Estimativa numérica — **peso da etapa** no feedback |
| `hasTimeEstimate`| `false` = sem estimativa (não entra em urgência, carga nem avaliação). Padrão: `true` |
| `actualHours`    | Quantidade realizada informada na conclusão |
| `dependsOn`      | IDs das etapas predecessoras (grafo DAG) |
| `assigneeId` / `assigneeIds` | Um ou mais responsáveis |
| `completions[]`  | Conclusão por responsável (`userId`, `actualHours`, `completedAt`) |
| `status`         | Ver seção 6.3 |
| `updatedAt`      | Concorrência otimista (`expectedUpdatedAt`) |
| `weight`         | Peso dinâmico para carga (urgência do processo) |

#### Feedback de atividade (`ActivityFeedback`)

Registro da avaliação do gestor ao concluir um processo:

- `overallScore` — nota geral (0–10)
- `attributions` — causa por etapa (`neutral` \| `positive` \| `negative`)
- `derivedStepScores` — notas calculadas pela fórmula (auditoria)

#### Impedimento herdado (`InheritedProblemClaim`)

Reporte de problema na etapa anterior durante a conclusão:

- Status: `pending` → `confirmed` \| `rejected`
- Vincula `stepId` (atual), `attributedStepId` (anterior) e `reporterId`

---

## 6. Regras de negócio

### 6.1 Classificações de atividade

| Categoria    | Comportamento inicial                                              |
|--------------|--------------------------------------------------------------------|
| **Ativa**    | Entra em `in_progress` / `active` ao ser criada                    |
| **Reativa**  | Criada como **modelo dormante** (`dormant`); ativada sob demanda   |
| **Preventiva** | Entra em `in_progress` / `active` (sem modelo dormante)          |

A eficiência do colaborador é **sempre segmentada por categoria**.

### 6.2 Processos reativos

1. **Modelo dormante** — visível apenas para gestor ou colaboradores em `activatorIds`
2. **Ativação** — colaborador autorizado informa:
   - Título da instância (editável)
   - Descrição da ocorrência (mínimo **50 caracteres**)
   - Prazo opcional
3. **Unicidade** — não pode existir instância ativa com a mesma descrição do mesmo modelo
4. **Clonagem** — etapas do modelo são clonadas com novos IDs e mapeamento de `dependsOn`
5. Modelos reativos **não entram na carga** (`isProcessInWorkload` = false quando `dormant`)
6. Na lista **Gestão de Processos** do gestor, modelos dormantes ficam em seção retrátil **Aguardando ativação**, separada dos processos em andamento (ver seção 12.1)

### 6.3 Status de etapa

| Status                    | Significado |
|---------------------------|-------------|
| `pending`                 | Sem responsável |
| `assigned`                | Com responsável, não iniciada |
| `in_progress`             | Em execução |
| `completed`               | Concluída normalmente |
| `completed_with_caveat`   | Concluída com ressalva — aguarda validação do gestor |
| `blocked`                 | Bloqueada |

**Regras:**

- Etapas `completed` e `completed_with_caveat` **não contam** na carga ativa do colaborador
- Progresso do processo considera `completed` e `completed_with_caveat` como concluídas para exibição (%)
- O processo só vai para `completed` quando **todas** as etapas estão em `completed` (ressalvas pendentes impedem)

### 6.4 Dependências e conclusão de etapas

- Uma etapa só pode ser concluída se **todas as dependências** (`dependsOn`) estiverem em `completed`
- Etapas em `completed_with_caveat` **bloqueiam** nova conclusão até validação do gestor
- **Todos** os `assigneeIds` precisam concluir (`completions[]`). A etapa só vai para `completed` quando não resta responsável
- Cada um informa a **quantidade realizada** (`actualHours`); o valor da etapa é a média
- Se o **colaborador** informa um valor **≥ 30%** acima ou abaixo da estimativa da sua parte (`getStepHoursPerAssignee`), o gestor do processo recebe aviso `effort_variance`. Sem estimativa, não dispara. Conclusão em nome do responsável (proxy) não dispara.
- Só quem está **atribuído** conclui pela rota normal. O **gestor** pode concluir **em nome** de um responsável (`POST /steps/:id/complete-on-behalf`); o destinatário recebe aviso e **concorda ou discorda**
- Edição/conclusão envia `expectedUpdatedAt`; se outra pessoa salvou antes, a API responde **409**

### 6.5 Numeração visual das etapas

Gerada por `computeStepDisplayLabels()` com base no nível topológico e paralelismo:

| Padrão   | Exemplo de significado                          |
|----------|-------------------------------------------------|
| `1`      | Primeira etapa (sem dependências)               |
| `2-A`, `2-B` | Etapas paralelas no mesmo nível             |
| `3-A`    | Ramo que depende de `2-A`                       |
| `3-AB`   | Etapa que depende de `2-A` **e** `2-B`          |
| `4`      | Etapa sequencial após convergência              |

Exibido como **"Etapa 2-A"** com hint *"Depende da etapa 1"* (ou *"Depende das etapas 2-A e 2-B"*).

Usado em: timeline de processos, distribuição do gestor, tarefas do colaborador e modal de feedback.

### 6.6 Múltiplos responsáveis

- Uma etapa pode ter vários `assigneeIds`
- Responsáveis podem ser **colaboradores ou gestores** da mesma organização (o gestor pode atribuir a si mesmo ou a outro gestor)
- Esforço por pessoa = `estimatedHours / quantidade de responsáveis`
- Cada responsável registra a própria conclusão; a etapa não fecha até o último
- Todos os responsáveis recebem a **mesma nota derivada** quando o feedback é aplicado

### 6.7 Carga de trabalho e capacidade

**Constantes** (`shared/src/types.ts`):

| Constante                    | Valor | Uso                              |
|------------------------------|-------|----------------------------------|
| `WEEKLY_WORK_HOURS`          | 40    | Capacidade semanal padrão        |
| `OVERLOAD_WARNING_THRESHOLD` | 75%   | Alerta visual                    |
| `OVERLOAD_CONSENT_THRESHOLD` | 95%   | Aceite do colaborador (com mensagem) |
| `OVERLOAD_CONSENT_MIN_MESSAGE` | 10  | Tamanho mínimo da justificativa  |
| `MIN_TASKS_FOR_PROFILE`      | 10    | Mínimo para perfil “disponível”  |
| `INVITE_TTL_HOURS`           | 12    | Validade do convite por e-mail   |
| `MIN_PASSWORD_LENGTH`        | 12    | Senha de contas novas            |
| `COMMENT_EDIT_WINDOW_MS`     | 3 h   | Editar/apagar o próprio comentário |

**Urgência do processo** (só se `effortMetricKind === 'time'`):

```
urgência (%) = (horas_restantes ÷ horas_disponíveis_até_prazo) × 100
```

- `horas_disponíveis` assume 40h/semana no calendário entre hoje e o prazo (não a carga semanal do convidado)
- Sem prazo definido → urgência = 0
- Se a organização usa **Outro**, `calculateProcessUrgency(..., applyUrgency=false)` devolve 0; listas e motor **não** mostram nem aplicam urgência
- Processos dormantes, cancelados ou concluídos → fora da carga
- Etapas com `hasTimeEstimate: false` **não entram** no esforço restante, na carga nem no peso da etapa. O restante do processo permanece inalterado.
- A **estimativa** (`estimatedHours` da etapa e total do processo) é visível **somente ao gestor**. O colaborador vê prazo, responsáveis e o valor que ele mesmo informa na conclusão; urgência só se a métrica for Tempo. Os endpoints da visão do colaborador omitem as estimativas. O texto ao lado do número (`effortUnitLabel`) é o mesmo para todos.

**Carga efetiva do colaborador:**

- Soma do esforço das etapas ativas atribuídas. Com métrica **Tempo**, o valor é **ponderado pela urgência** do processo; com **Outro**, entra o número puro (`applyUrgency=false`)
- Etapas compartilhadas dividem o número entre responsáveis
- A capacidade semanal de cada pessoa (`maxCapacityHours`) vem do convite (cargo + carga); o fundador usa 40 até ser alterada no cadastro da conta

**Validação de distribuição:**

- Atribuição que projete **colaborador** acima de 95% **não é bloqueada**
- O colaborador precisa **aceitar ou recusar** em **Tarefas**, com uma mensagem (mínimo 10 caracteres)
- Enquanto o aceite está pendente, a etapa não aparece como disponível para concluir
- Se recusar, a pessoa sai da etapa e o gestor recebe a mensagem
- **Gestores** assumem a carga extra sem pedido de aceite; concluem as próprias etapas em **Processos**

### 6.8 Permissões por papel

| Ação                              | Gestor | Colaborador |
|-----------------------------------|--------|-------------|
| CRUD de processos                 | ✅     | ⚙️ se o gestor liberar (só os que criou) |
| Distribuir responsáveis           | ✅     | ⚙️ se tiver permissão de editar os próprios |
| Ver processos relacionados        | ✅     | ✅ (somente leitura) |
| Ver andamento e responsáveis      | ✅     | ✅          |
| Ver tempo estimado das etapas     | ✅     | ❌ na aba Processos; ⚙️ na aba Gestão |
| Liberar/revogar acessos da equipe | ✅     | ❌            |
| Concluir etapa própria            | ✅ se atribuído | ✅          |
| Reportar impedimento              | ✅ se atribuído | ✅          |
| Validar impedimento               | ✅     | ❌          |
| Avaliar atividade (feedback)      | ✅     | ❌          |
| Ver formulário interno de feedback | ✅     | ❌          |
| Ver eficiência da equipe          | ✅     | ❌          |
| Ver a própria eficiência          | ❌ (atividade) | ✅          |
| Ver eficiência em gestão          | ✅ (agregado anônimo) | ❌     |
| Avaliar gestão (coletiva)         | ❌     | ✅          |
| Configurar avaliação coletiva     | ✅     | ❌          |
| Excluir / restaurar processo      | ✅     | ⚙️ se o gestor liberar (só os que criou) |
| Pedir avaliação após desconsideração | ❌  | ✅ (próprias etapas, 7 dias) |
| Ver histórico de processos avaliados | ✅     | ✅ (próprios) |
| Exportar PDF do próprio perfil    | ❌     | ✅            |
| Gráficos de eficiência (Dashboard) | ✅     | ❌            |
| Convidar colaborador / gestor     | ✅     | ❌            |
| Ativar processo reativo           | ✅     | ✅ se em `activatorIds` |
| Comentar etapa (participantes)    | ✅     | ✅ se participa |
| Concluir etapa em nome de alguém  | ✅     | ❌            |
| Concordar/discordar conclusão proxy | —    | ✅ se foi em seu nome |
| Esqueceu / trocar senha           | ✅     | ✅            |
| Excluir a própria conta           | ✅     | ✅            |

\*Gestores concluem etapas atribuídas a eles na lista de **Processos** (não há aba Tarefas). Os acessos de processo do colaborador (criar, editar os próprios, excluir os próprios) começam desligados; o gestor liga ou desliga em **Equipe**. A API relê o usuário a cada requisição — o JWT não carrega essas flags.

### 6.8b Segurança (senha, feedback, eficiência)

Prioridade: **senha** → **sigilo do feedback** → **integridade da eficiência**. O app (Android/web) nunca é a fonte da verdade.

**Isolamento entre organizações (tenant).** O `organizationId` do **JWT** é a parede: toda listagem e todo acesso por id filtram por ele. Recurso de outra empresa responde **404** (não confirma existência). O cliente nunca escolhe a organização no body.

**Senha.** Guardada só como hash **scrypt** (parâmetros OWASP, nativo no Node). Comparação em tempo constante. Cadastro, convite, redefinição e troca exigem **senha + repetir** (`assertPasswordPair`). Sessão **JWT HMAC-SHA256** no cabeçalho `Authorization: Bearer`. No Android o token fica no SecureStore (Keystore); na web, em `sessionStorage`. Após 5 logins falhos o e-mail é bloqueado por 15 minutos. A API recusa rotas sem token válido. O `managerId` / `userId` / `organizationId` de escrita sai **do token**, não do body. Contas novas exigem senha de no mínimo 12 caracteres.

**Redefinição.** `POST /auth/password/forgot` envia um código de 6 dígitos (hash, 15 min) **somente se o e-mail já tiver conta**; caso contrário responde 404 (“Não existe uma conta com este e-mail.”) e não avança. `POST /auth/password/reset` troca a senha. Sem SMTP o pedido de conta existente é recusado. Troca autenticada: `PATCH /auth/me/password` (senha atual + nova + repetir).

**Convites.** O gestor informa e-mail, papel, **cargo** e **carga semanal**. O servidor valida (`validateJobTitle`, `validateWeeklyCapacity`), gera um token aleatório, persiste só o hash e **envia o link por SMTP**. TTL 12 h, uso único. Ao aceitar, cargo e carga viram `jobTitle` e `maxCapacityHours`. Token errado, expirado ou já usado: a pessoa precisa pedir um novo envio (o reenvio copia cargo e carga). Sem `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` o envio é recusado.

**Feedback (sigiloso).** Só o gestor autenticado registra e lê o formulário interno (`optionalNotes`, comentários por etapa). Comentários são cifrados em repouso com **AES-256-GCM**. O colaborador não recebe a avaliação bruta; vê só o histórico derivado das **próprias** etapas. A notificação não inclui a nota geral.

**Eficiência (não falsificável).** Cada `IndividualProcessRecord` leva um HMAC do servidor. A eficiência do perfil é **recalculada no back-end** só com registros cuja assinatura confere. Não existe rota para o cliente enviar percentual de eficiência. Alterar um número no banco sem a chave invalida o registro.

Chaves: `AUTH_SECRET` e `DATA_SECRET`. Preferência: variáveis de ambiente do servidor. Se vazias, a API gera 32 bytes aleatórios e guarda fora do repositório (`%LOCALAPPDATA%\Ascendra`, no Windows com DPAPI). Não gravar no `.env` do OneDrive.

### 6.9 Impedimento herdado (etapa anterior)

**Fluxo:**

1. Ao concluir, colaborador marca *"Encontrei problema decorrente da etapa anterior"*
2. Seleciona etapa predecessora e descreve o problema
3. Sistema notifica gestor e responsáveis da etapa anterior
4. Etapa atual → `completed_with_caveat`
5. Gestor valida em **Feedback → Impedimentos pendentes**:
   - **Confirmar** — registro fica no histórico; etapa atual passa a `completed`; etapa anterior é candidata natural a impacto negativo na avaliação
   - **Rejeitar** — ressalva descartada; etapa atual → `completed` normalmente

**Na avaliação final**, impedimentos confirmados:
- Aparecem destacados para o gestor
- Aplicam penalidade adicional na nota derivada da etapa atribuída (50% do fator de penalidade padrão)

### 6.10 Feedback e distribuição de notas

#### Obrigatoriedade

- Feedback da gestão sobre a atividade: **obrigatório** após conclusão do processo
- Nota geral (0–10) + atribuição de causa por etapa
- Comentário: **obrigatório** apenas para etapas marcadas como impacto **negativo**
- Comentário extra por etapa além da atribuição: **opcional** (`optionalNotes` global)
- **Gestores não recebem nota de atividade:** o feedback de processo gera nota só para colaboradores. Um gestor não avalia a si mesmo nem a outro gestor, mesmo quando é responsável da etapa. Gestores também não pedem avaliação após desconsideração.
- **Gestores recebem avaliação coletiva de gestão:** colaboradores pontuam tópicos configuráveis (nota + justificativa). As respostas são anônimas para o gestor e alimentam a **eficiência em gestão**.

#### Atribuição de causa

Para cada etapa, o gestor marca:

- **Neutra** — desempenho condizente com a nota geral (padrão)
- **Positiva** — contribuiu acima do esperado
- **Negativa** — prejudicou o resultado (exige justificativa)

Múltiplas etapas podem ser marcadas em cada sentido, ou nenhuma (resultado neutro/esperado).

#### Peso da etapa

```
peso_etapa = horas_estimadas_etapa
```

Etapas sem estimativa de tempo (`hasTimeEstimate: false`) têm peso 0: não recebem ajuste por tempo, não alteram a distribuição da nota e não alimentam a eficiência do responsável.

#### Fórmula de distribuição

Dado `nota_geral`, `horas_totais_atividade` e `peso_etapa`:

**Etapas neutras:**
```
nota_etapa = nota_geral + ajuste_tempo
```

**Etapas positivas:**
```
nota_etapa = nota_geral + (FEEDBACK_BONUS_FACTOR × peso_etapa / horas_totais) + ajuste_tempo
```

**Etapas negativas:**
```
nota_etapa = nota_geral − (FEEDBACK_PENALTY_FACTOR × peso_etapa / horas_totais) + ajuste_tempo
```

**Impedimento confirmado na etapa:**
```
nota_etapa −= FEEDBACK_PENALTY_FACTOR × peso_etapa / horas_totais × 0,5
```

**Ajuste por tempo** (`computeTimeAdjustment`):

| Condição              | Efeito na nota (0–10)                    |
|-----------------------|------------------------------------------|
| `actualHours ≤ estimado` | Bônus até +0,8 pts (quanto antes, maior) |
| `actualHours > estimado` | Penalidade até −2 pts (proporcional)  |

Resultado final limitado a `[0, 10]` (`FEEDBACK_SCORE_MIN` / `FEEDBACK_SCORE_MAX`).

**Constantes de calibração:**

```
FEEDBACK_BONUS_FACTOR   = 3
FEEDBACK_PENALTY_FACTOR = 3
```

#### Eficiência consolidada do responsável

Por categoria:

```
eficiência = Σ(nota_etapa × peso_etapa) / Σ(peso_etapa) × 10   → escala %
```

**Normalização por complexidade:**

```
fator_ajuste = clamp(peso_médio_responsável / peso_médio_categoria, 0,75 … 1,25)
eficiência_normalizada = eficiência × fator_ajuste
```

Evita comparar pessoas que assumem etapas de naturezas muito diferentes. O colaborador vê a própria eficiência só como texto e cor, sem percentual: **Muito bom** (>95), **Bom** (>80), **Na média** (>60) e **Ruim** (≤60) — inclusive no PDF. O gestor vê os **percentuais** dos colaboradores em **Equipe** e nos gráficos do **Dashboard**.

#### Persistência pós-feedback

Ao registrar `ActivityFeedback`, o sistema:

1. Grava feedback com `derivedStepScores` e motivos
2. Cria `IndividualProcessRecord` por **colaborador** responsável/etapa (gestores ficam de fora)
3. Atualiza `taskPerformances` e `monthlyHistory`
4. Recalcula eficiência por categoria no perfil

### 6.10b Avaliação coletiva da gestão

Colaboradores avaliam o gestor. Isso é independente do feedback de processo: gestor **não** entra na eficiência de atividade, mas **tem** eficiência em gestão.

**Tópicos.** O gestor configura os tópicos em **Perfil**. Há um tópico padrão, inalterável: `Como avalia a gestão de '{nome do gestor}'?`. Pode incluir outros tópicos (editar/excluir só os extras).

**Ciclo.** Cada colaborador dá, por tópico, uma nota 0–10 e uma justificativa (mín. 10 caracteres). O gestor dispara o ciclo em **Solicitar avaliação** ou agenda frequência (semanal, mensal, trimestral, semestral, anual). Só um ciclo fica aberto por vez. Quando todos os colaboradores respondem, o ciclo encerra.

**Anonimato.** O gestor nunca vê `respondentId`, nome, horário individual nem ordem original. As justificativas são embaralhadas e só aparecem a partir de 2 respostas. As justificativas ficam cifradas em repouso (AES-GCM), como os comentários de feedback.

**Eficiência em gestão.** Média de todas as notas enviadas (0–10) × 10 → percentual, com as mesmas faixas da eficiência de atividade. O gestor vê o percentual no **Perfil** e em **Equipe**.

**Quem responde.** Só colaboradores da organização. Outros gestores não avaliam.

### 6.11 Transparência e auditoria

Cada registro derivado armazena:

- `feedbackImpact` — neutra / positiva / negativa
- `feedbackComment` — justificativa (quando negativa)
- `feedbackTimeFactor` — ajuste por tempo aplicado
- `feedbackId` — vínculo com a avaliação

Visível ao colaborador em **Perfil → Histórico**, agrupado por categoria (ativa, reativa, preventiva). Ao expandir uma categoria, cada processo mostra nome, etapas em que atuou / total de etapas, nota derivada e motivo. O colaborador **não** vê o tempo estimado das etapas — só o gestor.

Impedimentos ficam em `inheritedProblems` com autor, timestamp e decisão do gestor.

### 6.12 Formato de datas

- Padrão único no sistema: **DD-MM-AAAA**
- Implementado em `shared/src/domain/date-format.ts`
- Componente `DateInputField` para entrada com calendário

### 6.13 Exclusão de processo (gestor)

O gestor exclui pela lista **Gestão de Processos**. O processo vai para `cancelled` e fica 7 dias restaurável (`deletedAt`, `restoreUntil`). Constantes e regras em `shared/src/domain/process-deletion.ts`.

**Nenhuma etapa concluída (`immediate`):** remove a demanda. Sem impacto em eficiência, auditoria ou histórico. O colaborador deixa de ver o processo.

**Alguma etapa já concluída:** o gestor escolhe:

1. **Avaliar o que foi feito (`evaluate`)** — feedback normal, só com etapas já iniciadas (`completed`, `completed_with_caveat`, `in_progress`). Etapas `pending`/`assigned` não aparecem.
2. **Desconsiderar (`disregard`)** — registros individuais marcados `disregarded` (fora de eficiência, auditoria e histórico mensal). Colaboradores responsáveis por etapas concluídas veem o processo cancelado e, em 7 dias, podem **solicitar avaliação** ou **concordar em desconsiderar**. Sem resposta, concordam automaticamente.

Se alguém pede avaliação, os registros voltam a contar e o processo entra em **Feedback** em destaque vermelho (**Avaliação solicitada após cancelamento**), só com as etapas já iniciadas. Na faixa de excluídos da lista de processos, esses itens também ficam em vermelho mais forte, no topo.

**Restaurar:** cancela a exclusão, devolve o status anterior e apaga os consentimentos. Depois de 7 dias o gestor não vê mais a faixa vermelha.

### 6.14 Comentários de etapa

Participantes do processo (gestor, criador, responsáveis) listam e criam comentários na etapa. O autor edita ou apaga só dentro de **3 horas** (`COMMENT_EDIT_WINDOW_MS`); depois o texto permanece no histórico. Quem comenta notifica os demais participantes (tipo `comment`).

### 6.15 Concorrência otimista e offline

Mutações de processo, distribuição e conclusão enviam `expectedUpdatedAt`. Se o valor no servidor for outro, a API responde **409** com mensagem para recarregar. Sem rede, o app mostra faixa de aviso e **bloqueia alterações** (consulta liberada).

### 6.16 Idioma, tema e conta

Preferências em **Configurações** (`PATCH /auth/me`): tema claro / escuro / organização, tamanho de fonte, idioma `system` | `pt` | `en`. Textos nativos e do app passam pelo i18n; o que o usuário digitou não é traduzido. O usuário pode **excluir a própria conta** (`GET /auth/me/deletion` prévia, `DELETE /auth/me`).

---

## 7. Fluxos principais

### 7.1 Criação de processo (gestor)

```
Formulário → validação (process-form) → saveProcessForm
         → rehydrate (urgência, carga) → notifyChange
         → 409 se expectedUpdatedAt divergir
```

### 7.2 Distribuição de etapas (gestor)

```
ProcessDistributionModal → atribuição por etapa → validateDistribution
                        → applyDistribution (expectedUpdatedAt)
```

### 7.3 Ativação reativa (colaborador)

```
ActivateReactiveModal → validar descrição (≥50 chars) → clonar processo e etapas
                     → instância active → notificações
```

### 7.4 Execução (colaborador)

```
Tarefas / Processos → CompleteStepModal → completeStep()
                   → [opcional] impedimento herdado
                   → etapa completed só quando todos os assignees concluíram
                   → gestor: completeStepOnBehalf → proxy-consent
                   → maybeCompleteProcess (se todas as etapas completed)
```

### 7.5 Avaliação (gestor)

```
Feedback → validar impedimentos → avaliar atividade concluída
        → ActivityFeedbackModal → submitActivityFeedback
        → applyActivityFeedbackToMetrics
```

A nota geral é escolhida em **11 botões (0 a 10)** na mesma linha, sem campo de texto.

### 7.6 Exportação do perfil (próprio usuário)

```
Perfil → Gerar PDF Portátil → profile-export.service
       → HTML A4 (símbolo, identidade, faixas de eficiência, contagens, evolução mensal)
       → nativo: expo-print + expo-sharing · web: diálogo de impressão
```

O PDF contém apenas dados do próprio usuário: nome completo, cargo, período em atividade, eficiências em texto e cor (geral, ativa, reativa, preventiva), quantidade de processos concluídos por tipo e evolução mensal por faixa. Sem percentuais e sem avaliações internas do gestor.

### 7.7 Dashboard — gráficos de eficiência (gestor)

```
Dashboard → GET /analytics/monthly-efficiency
         → barras da equipe no mês · linha do colaborador (filtro por categoria)
```

Processos finalizados não entram nesta tela: o histórico fica em **Processos**.

### 7.9 Desligamento de colaborador (gestor)

```
Equipe → Desligar colaborador → confirmação
      → etapas em andamento: sai da lista de responsáveis; se for o único, a etapa volta a pendente
      → conta desligada: login permitido, acesso só a perfil e PDF
      → 7 dias depois: conta removida (e-mail livre para outra organização)
```

- O colaborador desligado vê o aviso de desligamento e o botão de exportar o PDF do perfil.
- As rotas da organização retornam 403 para ele; `/auth/me`, a prévia de exclusão, a exclusão da própria conta e os dados de eficiência e registros continuam disponíveis.
- Fora da equipe ativa, ele não aparece em listas, cargas nem seletores de responsáveis. O histórico de avaliações é mantido.
- A remoção roda no login e a cada hora. Ela apaga apenas a conta de acesso.

### 7.8 Exclusão de processo (gestor)

```
Gestão de Processos → Excluir → DeleteProcessModal
                   → sem etapas concluídas: immediate
                   → com etapas concluídas: evaluate | disregard
                   → faixa vermelha 7 dias → Restaurar (opcional)
                   → [disregard] colaborador: solicitar avaliação ou concordar
```

---

## 8. Camada de serviços

| Serviço                 | Responsabilidade |
|-------------------------|------------------|
| `auth.service.ts`       | Login, sessão, senha (forgot/reset/change), aparência, exclusão de conta |
| `invites.service.ts`    | Organização + primeiro gestor, convites SMTP (cargo + carga semanal) |
| `organizations.service.ts` | Unidade de esforço (tipo Tempo/Outro + rótulo) e cores da marca |
| `processes.service.ts`  | CRUD, 409, exclusão/restauração, distribuição, carga, conclusão e proxy |
| `comments.service.ts`   | Comentários de etapa (janela de 3 h) |
| `feedback.service.ts`   | Impedimentos, feedback, auditoria |
| `management-review.service.ts` | Avaliação coletiva anônima da gestão |
| `notifications.service.ts` | Disparo e listagem de notificações por destinatário |
| `profile-export.service.ts` | PDF do perfil (app): símbolo, faixas, evolução mensal |

---

## 9. Estado global (Zustand)

| Store                        | Função |
|------------------------------|--------|
| `auth.store`                 | Sessão do usuário logado |
| `processes.store`            | Versão/controle de re-render após mutações |
| `process-distribution.store` | Etapas efetivas (rascunho de distribuição) |
| `notification.store`         | Painel de notificações |

---

## 10. Persistência

A API usa **PostgreSQL** como fonte durável, com **esquema relacional**: cada entidade tem colunas próprias, sem JSON. Os serviços continuam falando só com `backend/src/db`. Um banco vazio permanece vazio até o primeiro cadastro.

```
serviços  →  backend/src/db (contrato)  →  working set (backend/src/store)
                                         ↕  mapeamento (backend/src/db/relational)
                                         →  PostgreSQL (31 tabelas relacionais)
```

**Modelo relacional.** A especificação em `backend/src/db/relational/spec.ts` descreve as 20 entidades e gera tudo o resto:

- 20 tabelas de entidade (usuários, processos, etapas, atribuições, notificações, avaliações…), cada uma com chave primária `id` e colunas tipadas (texto, número, booleano).
- 11 tabelas-filhas para listas e objetos aninhados: dependências e responsáveis de etapa, conclusões por responsável, atribuições de feedback, tópicos e respostas da avaliação da gestão, metadados de notificação.
- Chaves estrangeiras com `ON DELETE CASCADE` (filhos somem com o pai) e índices em todas as colunas `*_id`.
- Índices únicos: e-mail sem diferenciar maiúsculas, hash do convite, uma resposta por ciclo e respondente.
- `organization_id` em todas as tabelas de negócio, para o isolamento entre empresas.

**Gravação incremental.** A cada resposta, o servidor compara o estado atual com o último gravado e envia só as linhas novas, alteradas ou removidas, em **uma transação**. Não há mais regravação do banco inteiro.

**Leitura.** Na inicialização, as tabelas são lidas e montadas de volta no working set. A ida e volta é testada: `npm test` verifica que cada campo da especificação sobrevive ao mapeamento, que campos opcionais ausentes continuam ausentes e que os campos criptografados são cifrados no banco.

**Migração.** Bancos no esquema anterior (JSONB) são convertidos uma única vez, na primeira inicialização da versão 3, e as tabelas antigas são removidas na mesma operação.

**Limitação conhecida.** As regras de negócio ainda consultam o working set em memória, e não SQL. Por isso a API continua sendo uma única instância: duas instâncias não enxergam as alterações uma da outra em tempo real.

Conexão (`DATABASE_URL` em `backend/.env`):

- Local: `postgresql://ascendra:ascendra@127.0.0.1:5432/ascendra` (`npm run postgres`)
- Docker da API: `postgresql://ascendra:ascendra@postgres:5432/ascendra`
- Recriar vazio: `DATABASE_RESET=1`

### Segurança em repouso

| Dado | Proteção |
|------|----------|
| Senhas | scrypt (nunca texto plano após o bootstrap) |
| Notas/comentários de feedback e justificativas da avaliação coletiva | AES-256-GCM (`DATA_SECRET`) |
| Comentários, impedimentos e mensagens de sobrecarga | AES-256-GCM nas colunas cifradas do PostgreSQL |
| Convites | só o hash do token é guardado |
| Eficiência individual | HMAC de integridade no servidor |
| Isolamento entre empresas | `organization_id` em toda tabela de negócio + JWT |

Consultas usam statements parametrizados. A senha do banco não vai para o git.

### Working set (`backend/src/store`)

O working set em memória (mutações e `rehydrateDatabase()`) vive em `backend/src/store`. A gravação relacional acontece **após cada resposta** (a API espera a gravação terminar) e de novo ao encerrar (SIGINT/SIGTERM). O disco do Postgres é o volume Docker `ascendra-pg` — sobrevive a reinício do PC e a `docker compose down`. Só zera com `docker compose down -v` ou `DATABASE_RESET=1`. Não há pasta `mock/` nem seed de demonstração: o banco começa vazio.

No clone em outro aparelho, o código e os `.env.example` vão no Git. Não vão: `node_modules`, `.env` local, cofre `%LOCALAPPDATA%\Ascendra`, volume do Postgres, keystores. Copie os examples e rode `npm run dev`. Commite a partir de `ascendra/` (é o repositório do projeto).

---

## 11. Notificações

Cada aviso tem `recipientId`. O painel mostra só o que é do usuário logado. Quem dispara a ação não recebe notificação dela. Avisos já lidos ficam com pouco destaque. Dá para limpar um a um (X no card) ou todos de uma vez.

**Colaborador:** atualizações nos processos em que atua (criação, edição, designação, ativação reativa, conclusão de etapa, exclusão, restauração) e avaliações (feedback, impedimento confirmado/rejeitado).

**Gestor:** alterações nos processos da equipe (etapa concluída, processo concluído, ativação reativa, pedidos de avaliação/desconsideração, impedimentos reportados, desvio de esforço ≥ 30%).

| Tipo          | Quando |
|---------------|--------|
| `conflict`    | Conflito de atribuição detectado |
| `overload`    | Sobrecarga de capacidade; aceite ou recusa de atribuição acima do limite |
| `success`     | Etapa ou processo concluído |
| `info`        | Processo criado, atualizado, designado, ativado ou restaurado |
| `validation`  | Impedimento reportado, confirmado ou rejeitado |
| `step_issue`  | Problema reportado em etapa anterior |
| `deletion`    | Exclusão, cancelamento ou pedido após desconsideração |
| `feedback`    | Avaliação do gestor registrada |
| `management_review` | Pedido de avaliação coletiva da gestão (colaborador) |
| `comment`     | Comentário novo na etapa |
| `proxy_completion` | Conclusão em nome do responsável; aceite ou recusa |
| `effort_variance` | Colaborador informou realizado ≥ 30% acima ou abaixo da estimativa |

---

## 12. Componentes e telas de processo (UI)

| Componente                  | Uso |
|-----------------------------|-----|
| `ProcessFormModal`          | Criar/editar processo e etapas (checkbox “Não tenho estimativa”) |
| `ProcessDistributionModal`  | Atribuir responsáveis com análise de carga |
| `ProcessStepsTimeline`      | Timeline com numeração e status (`showEstimates` só para o gestor) |
| `CompleteStepModal`         | Conclusão com quantidade realizada e impedimento (sem revelar a estimativa) |
| `ActivityFeedbackModal`     | Avaliação: nota 0–10 em botões + atribuição de causa |
| `ManagementReviewModal`     | Avaliação coletiva da gestão (nota + justificativa por tópico) |
| `ActivateReactiveModal`     | Ativação de modelo reativo |
| `DeleteProcessModal`        | Exclusão: imediata, avaliar etapas feitas ou desconsiderar |
| `OverloadConsentModal`      | Aceite/recusa de atribuição em sobrecarga, com mensagem |
| `PasswordConfirmFields`     | Senha + repetir (cadastro, convite, reset, troca) |
| Faixa offline               | Sem rede: consulta ok, mutações bloqueadas |

### 12.1 Lista de processos do gestor

Tela `app/(app)/(manager)/processes.tsx`. Os filtros de categoria e frequência valem para as três áreas e para a faixa de exclusão. A lista é agrupada, de cima para baixo:

1. **Em andamento** — processos ativos (não concluídos, não cancelados e que não são modelo reativo). Ao expandir um processo em que o gestor é responsável, as próprias etapas aparecem para concluir.
2. **Aguardando ativação** — seção retrátil (fechada por padrão) com modelos reativos dormantes; ao expandir o item, o gestor edita, ativa ou exclui
3. **Histórico** — seção retrátil (fechada por padrão) com processos `completed`; itens com selo de finalizado, data e ação **Ver etapas**
4. **Excluídos recentemente** — faixa vermelha na base, visível por 7 dias, com **Restaurar processo** (cancela a exclusão) e **contagem regressiva em dias** (`6 dias restantes`). Se um colaborador pediu avaliação após desconsideração, o item sobe para o topo com destaque vermelho mais forte.

Processos `cancelled` fora da janela de 7 dias não aparecem nesta lista.

Modelos reativos e concluídos **não** aparecem misturados à lista principal.

### 12.1b Lista de processos do colaborador

Tela `app/(app)/(employee)/processes.tsx`. Mesma organização retrátil da lista do gestor, restrita ao colaborador logado:

1. **Em andamento** — processos em que o colaborador é responsável de alguma etapa
2. **Processos cancelados** — exclusão com etapas feitas (`disregard`/`evaluate`); se o gestor desconsiderou, o colaborador pede avaliação ou concorda, com **contagem regressiva** do prazo de 7 dias
3. **Aguardando ativação** — modelos reativos em que o colaborador está em `activatorIds`; ao expandir, **Ativar processo**
4. **Histórico** — processos concluídos em que o colaborador atuou; **Ver etapas** abre a timeline (somente leitura)

Exclusão imediata (nenhuma etapa concluída) some da lista do colaborador. Filtros de categoria e frequência valem para as áreas. A ativação reativa saiu de **Tarefas** e passou para esta lista, alinhada à do gestor. O colaborador **não** vê o tempo estimado das etapas (nem o total do processo); a timeline mostra prazo, responsáveis e, se houver, o tempo real informado.

### 12.1c Gestão de processos do colaborador

Tela `app/(app)/(employee)/manage.tsx` (reexporta a lista do gestor). Aba **Gestão**. Lista só os processos que o colaborador **criou**. O botão +, editar, distribuir e excluir aparecem conforme as flags liberadas pelo gestor em **Equipe**. Processos criados pelo gestor ou por outros colaboradores não entram nesta aba (continuam em **Processos**, somente leitura, se o colaborador atuar neles).

### 12.2 Dashboard — gráficos do gestor

Tela `app/(app)/(manager)/dashboard.tsx` (gráficos em `src/components/dashboard/EfficiencyCharts.tsx`):

- Eficiência da equipe no mês (barras), com nomes no formato prenome + último sobrenome
- Evolução do colaborador (linha), com filtro por categoria (geral / ativa / reativa / preventiva)

O histórico de processos concluídos fica na lista **Processos**, não no Dashboard.

### 12.3 Perfil e PDF

Tela `app/(app)/(employee)/profile.tsx` (colaborador) e `app/(app)/(manager)/profile.tsx` (gestor). O colaborador gera o **PDF Portátil** via `profile-export.service.ts`: símbolo Ascendra, nome, cargo, período em atividade, quatro faixas de eficiência (texto e cor, sem percentual), contagem de processos por tipo e evolução mensal.

O gestor que criou a organização edita em **Configurações** o tipo da métrica (**Tempo** ou **Outro**), o texto da unidade (`effortUnitLabel`) e, se quiser, as cores da marca. Os demais veem o valor atual, sem editar.

No perfil do gestor: **eficiência em gestão** (agregado anônimo), tópicos, frequência, disparo manual e justificativas sem autor.

A seção **Histórico** do colaborador agrupa os processos avaliados em Ativa, Reativa e Preventiva (retrátil). Cada item exibe o nome do processo, `etapas em que atuou / total de etapas`, a nota derivada e o motivo do feedback.

---

## 13. Referência da API REST

Base: `http://<host>:4000/api` (configurável via `PORT`). Health check: `GET /health` (`persistence: "postgres"`). Páginas públicas fora da API: `/privacy`, convite.
Erros retornam `{ "error": "mensagem" }` com o status HTTP adequado (400/401/403/404/409/429/500).

### Autenticação
Rotas autenticadas exigem `Authorization: Bearer <token>`. Erros também podem ser 401/403/429.

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/auth/login` | Login por e-mail/senha → `{ user, token, organization }` (público) |
| POST | `/auth/register/organization` | Cria organização + primeiro gestor (público) |
| GET  | `/invites/:id/preview` | Prévia do convite (`?token=`) (público) |
| POST | `/auth/register/invite` | Aceita convite e cria a conta (público) |
| POST | `/auth/password/forgot` | Envia código se o e-mail existir; 404 se não houver conta (público) |
| POST | `/auth/password/reset` | Troca a senha com e-mail, código e senha repetida (público) |
| PATCH | `/auth/me/password` | Troca a senha da sessão (senha atual + nova + repetir) |
| GET  | `/auth/me` | Perfil e organização da sessão atual |
| PATCH | `/auth/me` | Tema, tamanho de fonte e idioma |
| GET  | `/auth/me/deletion` | Prévia do que a exclusão da conta remove |
| DELETE | `/auth/me` | Exclui a própria conta |
| GET  | `/auth/users/:id` | Perfil público (próprio ou gestor da mesma org) |
| GET  | `/organization` | Organização da sessão (unidade, tipo da métrica e cores) |
| PATCH | `/organization` | Fundador altera `effortUnitLabel`, `effortMetricKind` e/ou `brandColors` |
| GET  | `/organizations/invites` | Lista convites da organização (gestor) |
| POST | `/organizations/invites` | Envia convite (e-mail, papel, cargo, carga semanal; 12 h, uso único); devolve `acceptUrl` uma vez |
| POST | `/organizations/invites/:id/resend` | Revoga o anterior, emite outro link e reenvia o e-mail |

### Processos e etapas
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/processes` | Lista processos com etapas e progresso (gestor: toda a org; colaborador: só os que criou) |
| GET  | `/processes/:id` | Processo com etapas |
| POST | `/processes` | Cria processo a partir do formulário (colaborador: se o gestor liberou criar) |
| PUT  | `/processes/:id` | Atualiza processo (`expectedUpdatedAt` → 409 se outro salvou antes) |
| POST | `/processes/activate-reactive` | Ativa instância de modelo reativo |
| GET  | `/processes/:id/distribution` | Análise topológica das etapas |
| GET  | `/processes/:id/distribution/validation` | Aviso de sobrecarga (não bloqueia) |
| PUT  | `/processes/:id/distribution` | Aplica responsáveis por etapa; cria pedido de aceite se a carga ≥ 95% |
| POST | `/processes/:id/delete` | Exclui (immediate / evaluate / disregard); colaborador só os que criou, se liberado |
| POST | `/processes/:id/restore` | Restaura dentro de 7 dias |
| GET  | `/steps/:stepId/previous` | Etapas anteriores (para reportar impedimento) |
| POST | `/steps/:stepId/complete` | Conclusão do responsável (`actualHours`, `expectedUpdatedAt`, impedimento opcional) |
| POST | `/steps/:stepId/complete-on-behalf` | Gestor conclui em nome de um assignee |
| GET  | `/processes/:processId/steps/:stepId/comments` | Lista comentários da etapa |
| POST | `/processes/:processId/steps/:stepId/comments` | Cria comentário |
| PATCH | `/step-comments/:commentId` | Edita (autor, 3 h) |
| DELETE | `/step-comments/:commentId` | Remove (autor, 3 h) |

### Equipe, carga e colaborador
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/team` | Equipe com carga efetiva (colaboradores e gestores) |
| PATCH | `/users/:userId/permissions` | Gestor libera/revoga criar, editar e excluir processos do colaborador |
| GET | `/team/available` | Membros abaixo do limite de capacidade |
| GET | `/users/:userId/related-processes` | Processos em que o colaborador atua |
| GET | `/users/:userId/reactive-templates` | Modelos reativos que o usuário pode ativar |
| GET | `/users/:userId/processes/:processId/detail` | Detalhe com rótulos e etapas do usuário |
| GET | `/users/:userId/active-steps` | Etapas ativas do usuário |
| GET | `/users/:userId/workload` | Carga por processo |
| GET | `/users/:userId/workload/detail` | Carga detalhada por etapa |
| GET | `/users/:userId/efficiency` | Eficiência por classificação |
| GET | `/users/:userId/individual-records` | Registros individuais concluídos |
| GET | `/users/:userId/deletion-consents` | Pedidos de desconsideração pendentes/respondidos |
| POST | `/deletion-consents/:consentId/respond` | Colaborador pede avaliação ou concorda em desconsiderar. Se o processo já foi restaurado, a lista é atualizada. |
| GET | `/users/:userId/overload-consents` | Atribuições acima da capacidade aguardando aceite ou recusa |
| POST | `/overload-consents/:consentId/respond` | Colaborador aceita ou recusa, com mensagem obrigatória |
| GET | `/users/:userId/proxy-consents` | Conclusões feitas em nome do usuário |
| POST | `/proxy-consents/:consentId/respond` | Concorda ou discorda da conclusão em seu nome |
| GET | `/analytics/monthly-efficiency` | Eficiência mensal por colaborador (geral + por categoria) para os gráficos do Dashboard |

### Feedback e impedimentos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/inherited-problems/pending` | Impedimentos aguardando validação |
| GET  | `/processes/:id/inherited-problems` | Impedimentos do processo |
| POST | `/inherited-problems/:claimId/resolve` | Gestor confirma/rejeita impedimento |
| GET  | `/managers/:managerId/pending-feedback` | Processos aguardando avaliação |
| GET  | `/processes/:id/feedback-context` | Contexto para avaliar (etapas, responsáveis) |
| GET  | `/processes/:id/feedbacks` | Feedbacks já registrados |
| POST | `/processes/:id/feedback` | Registra avaliação (nota + atribuição de causa) |
| GET  | `/users/:userId/feedback-audit` | Trilha de auditoria das notas derivadas |

### Avaliação coletiva da gestão
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/management-reviews` | Painel do gestor: tópicos, frequência, ciclo aberto e histórico anônimo |
| GET  | `/management-reviews/pending` | Ciclos abertos que o colaborador ainda não respondeu |
| GET  | `/management-reviews/team-efficiency` | Eficiência em gestão dos gestores da org (agregado) |
| PATCH | `/management-reviews/settings` | Altera a frequência (`manual` / semanal / mensal / …) |
| POST | `/management-reviews/topics` | Inclui tópico extra |
| PATCH | `/management-reviews/topics/:id` | Edita tópico extra (o padrão não muda) |
| DELETE | `/management-reviews/topics/:id` | Remove tópico extra |
| POST | `/management-reviews/request` | Abre um ciclo agora e notifica os colaboradores |
| POST | `/management-reviews/:cycleId/respond` | Colaborador envia notas e justificativas (anônimo para o gestor) |

### Notificações
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/notifications` | Lista do usuário (`userId`) |
| POST | `/notifications/read-all` | Marca as do usuário como lidas |
| POST | `/notifications/clear-all` | Remove todas as do usuário |
| DELETE | `/notifications/:id` | Remove um aviso (`userId`) |

O cliente tipado do app que espelha estas rotas é `src/services/api.ts` (objeto `api`).

---

## 14. Convenções de nomenclatura

Padrão único do projeto:

- **Identificadores de código (variáveis, funções, tipos, arquivos)**: **inglês**, `camelCase` para variáveis/funções, `PascalCase` para tipos/componentes, `kebab-case` para arquivos (`process-form.ts`).
- **Textos voltados ao usuário** (mensagens, labels de UI): **português**.
- **Pacotes do monorepo**: prefixo `@ascendra/` (`@ascendra/shared`, `@ascendra/backend`).
- **Serviços**: sufixo `.service.ts`; **rotas**: sufixo `.routes.ts`; **domínio**: nome do conceito (`workload-engine.ts`).
- **Rotas REST**: substantivos no plural (`/processes`, `/users/:id/...`), verbos expressos pelo método HTTP.
- **IDs de entidades**: prefixo do tipo (`user-`, `proc-`, `step-`, `claim-`, `feedback-`).

---

## 15. Extensibilidade e decisões técnicas

1. **Front/back separados** — o app consome a API; regras robustas e dados ficam no back-end
2. **Domínio compartilhado** — `@ascendra/shared` evita duplicação; permanece um pacote próprio (sem UI e sem I/O)
3. **Repositório plugável** — serviços/rotas não conhecem PostgreSQL; só `backend/src/db` fala com o banco
4. **Working set no backend** — `backend/src/store` é memória de trabalho; o Postgres guarda o modelo relacional, com gravação incremental
5. **Fatores de feedback configuráveis** — constantes em `shared/src/types.ts`
6. **Grafo de etapas** — `dependsOn` suporta paralelismo e convergência sem alterar o modelo
7. **Rastreabilidade** — toda nota derivada guarda motivo e fórmula aplicada
8. **Concorrência** — `expectedUpdatedAt` / 409 em vez de “último grava ganha”

---

## 16. Referência rápida de arquivos

| Conceito              | Implementação principal |
|-----------------------|-------------------------|
| Tipos canônicos       | `shared/src/types.ts` |
| Numeração de etapas   | `shared/src/domain/step-labels.ts` |
| Feedback / eficiência | `shared/src/domain/feedback-engine.ts` |
| Avaliação coletiva da gestão | `shared/src/domain/management-review.ts` |
| Carga / urgência      | `shared/src/domain/workload-engine.ts` |
| Processos reativos    | `shared/src/domain/process-instance.ts` |
| Conclusão de etapa (API) | `backend/src/services/processes.service.ts` → `completeStep` / `completeStepOnBehalf` |
| Comentários (API)     | `backend/src/services/comments.service.ts` |
| Avaliação (API)       | `backend/src/services/feedback.service.ts` → `submitActivityFeedback` |
| Avaliação coletiva (API) | `backend/src/services/management-review.service.ts` |
| Eficiência mensal (API) | `backend/src/services/processes.service.ts` → `listMonthlyEfficiency` |
| Cofre de segredos     | `backend/src/security/secrets.ts` |
| Reset de senha        | `backend/src/security/password-reset.ts` + `mail.ts` |
| Lista do gestor       | `mobile/app/(app)/(manager)/processes.tsx` |
| Lista do colaborador  | `mobile/app/(app)/(employee)/processes.tsx` |
| Configurações         | `mobile/app/(app)/settings/` |
| i18n                  | `mobile/src/i18n/` |
| Estilos do app        | `mobile/src/config/styles.ts` |
| Gráficos do Dashboard | `mobile/src/components/dashboard/EfficiencyCharts.tsx` |
| Exportação PDF        | `mobile/src/services/profile-export.service.ts` |
| Cliente HTTP (app)    | `mobile/src/services/api.ts` |
| Orquestração local    | `dev.js` (`npm run dev`) |
| Repositório (dados)   | `backend/src/db/` (PostgreSQL) + working set em `backend/src/store/` |

---

*Este documento descreve o comportamento implementado no código-fonte. Em caso de divergência, o código prevalece até que este arquivo seja atualizado.*
