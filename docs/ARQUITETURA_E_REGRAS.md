# Ascendra — Arquitetura e Regras de Negócio

Documento de referência do sistema de gestão de processos, carga de trabalho e feedback de desempenho.

**Versão do app:** 1.0.0  
**Última atualização:** agosto/2026

---

## 1. Visão geral

O **Ascendra** é uma aplicação multiplataforma (Expo / React Native) para gestão de atividades organizacionais. O gestor define processos compostos por etapas (sequenciais ou paralelas), distribui responsáveis, acompanha carga, analisa a evolução da equipe e avalia o resultado. Colaboradores executam etapas, reportam impedimentos e consultam seu histórico de eficiência — inclusive em PDF portátil, gerado pelo próprio usuário.

### Objetivos principais

- Modelar atividades nas classificações **Ativa**, **Reativa** e **Preventiva**
- Representar fluxos com dependências entre etapas (incluindo ramificações paralelas)
- Calcular carga de trabalho ponderada por urgência do processo
- Distribuir feedback do gestor de forma justa entre responsáveis, sem nota individual obrigatória por etapa
- Garantir rastreabilidade e auditoria das notas derivadas
- Exportar o perfil de eficiência em PDF (dados não sensíveis, apenas do próprio colaborador)
- Acompanhar a evolução mensal da equipe e do colaborador (Análises)

### Contas de demonstração

| Papel        | E-mail                  | Senha        |
|-------------|-------------------------|--------------|
| Gestor      | `gestor@ascendra.demo`  | `demo123456` |
| Colaborador | (ver `mock/data/users.mock.ts`) | `demo123456` |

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
| Dados (API)               | Repositório em memória (seed via `mock/`), pronto para Firestore/Postgres |
| Auth (opcional)           | Firebase Auth — preparado em `src/config/firebase.ts`  |

---

## 3. Arquitetura em camadas (front/back separados)

```
FRONT-END (app Expo)                         BACK-END (API Fastify)
┌───────────────────────────────┐            ┌───────────────────────────────┐
│ app/         Telas (Router)    │            │ routes/     Endpoints REST     │
├───────────────────────────────┤            ├───────────────────────────────┤
│ src/components/  UI            │            │ services/   Regras de negócio  │
├───────────────────────────────┤   HTTP     ├───────────────────────────────┤
│ src/stores/   Estado (Zustand)│  ───────▶  │ db/         Repositório (dados)│
├───────────────────────────────┤   /api     ├───────────────────────────────┤
│ src/services/api.ts  Cliente  │            │ server.ts   Fastify + CORS     │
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
3. **Back-end dono da verdade** — `backend/src/services` orquestra as regras e `backend/src/db` é o único ponto que conhece a origem dos dados (hoje in-memory; amanhã Firestore/Postgres).
4. **Tipos centralizados** — entidades e contratos em `@ascendra/shared/types.ts`; `src/types` e `src/domain` do app apenas reexportam.

---

## 4. Estrutura de pastas (monorepo)

```
ascendra/                    Raiz do monorepo (npm workspaces)
├── docs/                    Documentação (este arquivo)
├── mobile/                  @ascendra/mobile — app Expo (front-end)
│   ├── app/
│   │   ├── (auth)/          Login e registro
│   │   └── (app)/
│   │       ├── (manager)/   Abas: Dashboard, Carga, Processos, Equipe, Feedback, Análises, Perfil
│   │       └── (employee)/  Abas: Tarefas, Processos, Perfil
│   └── src/
│       ├── components/      UI (process/, layout/, ui/)
│       ├── config/          Tema, Firebase, api.ts (URL base da API)
│       ├── domain/          Reexporta @ascendra/shared (compatibilidade de imports)
│       ├── services/        api.ts (cliente HTTP tipado) + serviços legados
│       ├── stores/          Zustand
│       └── types/           Reexporta @ascendra/shared
│
├── shared/                  @ascendra/shared — fonte única de tipos + domínio
│   └── src/
│       ├── types.ts         Entidades e contratos canônicos
│       ├── domain/          Regras puras (workload, feedback, etapas, datas...)
│       └── index.ts         Barril de exportação
│
├── backend/                 @ascendra/backend — API REST (Fastify)
│   ├── src/
│   │   ├── server.ts        Bootstrap Fastify + CORS + rotas (prefixo /api)
│   │   ├── config.ts        PORT, CORS_ORIGIN
│   │   ├── errors.ts        HttpError → status HTTP
│   │   ├── db/index.ts      Repositório (in-memory; único ponto a trocar por Firestore)
│   │   ├── services/        auth, processes, feedback (regras de negócio)
│   │   └── routes/          auth, processes, team, feedback (endpoints)
│   └── .env.example
│
├── mock/
│   ├── data/                Seeds estáticos (usados pela API como dados iniciais)
│   ├── index.ts             Consultas e mutações em memória
│   └── types.ts             Tipos específicos do mock
└── firebase/                Regras e functions (futuro)
```

### Módulos de domínio (`shared/src/domain/`, reexportados por `src/domain/`)

| Arquivo                 | Responsabilidade                                      |
|-------------------------|-------------------------------------------------------|
| `process-instance.ts`   | Ciclo de vida: reativo dormante, ativação, prazos     |
| `process-form.ts`       | Validação de formulário de processo                   |
| `process-distribution.ts` | Análise topológica, paralelismo, validação de carga |
| `step-labels.ts`        | Numeração visual das etapas (1, 2-A, 3-AB…)           |
| `step-completion.ts`    | Regras para iniciar/concluir etapas                   |
| `step-assignees.ts`     | Múltiplos responsáveis por etapa                      |
| `workload-engine.ts`    | Urgência, peso, carga e capacidade                    |
| `feedback-engine.ts`    | Distribuição de notas e eficiência                    |
| `date-format.ts`        | Formato único **DD-MM-AAAA**                          |

---

## 5. Modelo de domínio

### 5.1 Entidades principais

#### Organização e usuários

- **User** — `manager` ou `employee`; possui `maxCapacityHours` (padrão: 40h/semana) e `currentLoadHours` calculada
- Papéis definem rotas e permissões na UI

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
| `urgency`           | % calculado a partir do prazo e horas restantes |
| `isReactiveTemplate`| Modelo reativo aguardando ativação |
| `activatorIds`      | Colaboradores autorizados a ativar modelo reativo |
| `templateId`        | Referência ao modelo em instâncias reativas |
| `instanceDescription` | Descrição da ocorrência (mín. 50 caracteres) |

#### Etapa (`Step`)

Unidade executável dentro de um processo:

| Campo            | Descrição |
|------------------|-----------|
| `estimatedHours` | Tempo estimado — **peso da etapa** no feedback |
| `hasTimeEstimate`| `false` = sem estimativa (não entra em urgência, carga nem avaliação). Padrão: `true` |
| `actualHours`    | Tempo real informado na conclusão |
| `dependsOn`      | IDs das etapas predecessoras (grafo DAG) |
| `assigneeId` / `assigneeIds` | Um ou mais responsáveis |
| `status`         | Ver seção 6.3 |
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
- O colaborador só pode concluir etapas **atribuídas a ele**
- Na conclusão, informa **horas reais** (`actualHours`)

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
- Horas por pessoa = `estimatedHours / quantidade de responsáveis`
- Todos os responsáveis recebem a **mesma nota derivada** quando o feedback é aplicado

### 6.7 Carga de trabalho e capacidade

**Constantes** (`shared/src/types.ts`):

| Constante                    | Valor | Uso                              |
|------------------------------|-------|----------------------------------|
| `WEEKLY_WORK_HOURS`          | 40    | Capacidade semanal padrão        |
| `OVERLOAD_WARNING_THRESHOLD` | 75%   | Alerta visual                    |
| `OVERLOAD_BLOCK_THRESHOLD`   | 95%   | Bloqueio de novas atribuições    |
| `MIN_TASKS_FOR_PROFILE`      | 10    | Mínimo para perfil “disponível”  |

**Urgência do processo:**

```
urgência (%) = (horas_restantes ÷ horas_disponíveis_até_prazo) × 100
```

- `horas_disponíveis` assume 40h/semana entre hoje e o prazo
- Sem prazo definido → urgência = 0
- Processos dormantes, cancelados ou concluídos → fora da carga
- Etapas com `hasTimeEstimate: false` **não entram** nas horas restantes, na carga do colaborador nem no peso da etapa. O restante do processo permanece inalterado.
- O **tempo estimado** (`estimatedHours` da etapa e total do processo) é visível **somente ao gestor**. O colaborador vê prazo, urgência, responsáveis e o tempo real que ele mesmo informa na conclusão. Os endpoints da visão do colaborador omitem as estimativas.

**Carga efetiva do colaborador:**

- Soma das horas das etapas ativas atribuídas, **ponderadas pela urgência** do processo
- Etapas compartilhadas dividem horas entre responsáveis

**Validação de distribuição:**

- Impede atribuição que projete colaborador acima do limite de capacidade

### 6.8 Permissões por papel

| Ação                              | Gestor | Colaborador |
|-----------------------------------|--------|-------------|
| CRUD de processos                 | ✅     | ❌          |
| Distribuir responsáveis           | ✅     | ❌          |
| Ver processos relacionados        | ✅     | ✅ (somente leitura) |
| Ver andamento e responsáveis      | ✅     | ✅          |
| Ver tempo estimado das etapas     | ✅     | ❌          |
| Concluir etapa própria            | ❌*    | ✅          |
| Reportar impedimento              | ❌     | ✅          |
| Validar impedimento               | ✅     | ❌          |
| Avaliar atividade (feedback)      | ✅     | ❌          |
| Excluir / restaurar processo      | ✅     | ❌          |
| Pedir avaliação após desconsideração | ❌  | ✅ (próprias etapas, 7 dias) |
| Ver histórico de processos avaliados | ✅     | ✅ (próprios) |
| Exportar PDF do próprio perfil    | ✅     | ✅            |
| Análises da equipe                | ✅     | ❌            |
| Ativar processo reativo           | ✅     | ✅ se em `activatorIds` |

\*O gestor não conclui etapas operacionais pela UI de colaborador.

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

Evita comparar pessoas que assumem etapas de naturezas muito diferentes.

#### Persistência pós-feedback

Ao registrar `ActivityFeedback`, o sistema:

1. Grava feedback com `derivedStepScores` e motivos
2. Cria `IndividualProcessRecord` por responsável/etapa (com campos de auditoria)
3. Atualiza `taskPerformances` e `monthlyHistory`
4. Recalcula eficiência por categoria no perfil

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
- Implementado em `shared/src/domain/date-format.ts` (reexportado por `src/domain/`)
- Componente `DateInputField` para entrada com calendário

### 6.13 Exclusão de processo (gestor)

O gestor exclui pela lista **Gestão de Processos**. O processo vai para `cancelled` e fica 7 dias restaurável (`deletedAt`, `restoreUntil`). Constantes e regras em `shared/src/domain/process-deletion.ts`.

**Nenhuma etapa concluída (`immediate`):** remove a demanda. Sem impacto em eficiência, auditoria ou histórico. O colaborador deixa de ver o processo.

**Alguma etapa já concluída:** o gestor escolhe:

1. **Avaliar o que foi feito (`evaluate`)** — feedback normal, só com etapas já iniciadas (`completed`, `completed_with_caveat`, `in_progress`). Etapas `pending`/`assigned` não aparecem.
2. **Desconsiderar (`disregard`)** — registros individuais marcados `disregarded` (fora de eficiência, auditoria e histórico mensal). Colaboradores responsáveis por etapas concluídas veem o processo cancelado e, em 7 dias, podem **solicitar avaliação** ou **concordar em desconsiderar**. Sem resposta, concordam automaticamente.

Se alguém pede avaliação, os registros voltam a contar e o processo entra em **Feedback** em destaque vermelho (**Avaliação solicitada após cancelamento**), só com as etapas já iniciadas. Na faixa de excluídos da lista de processos, esses itens também ficam em vermelho mais forte, no topo.

**Restaurar:** cancela a exclusão, devolve o status anterior e apaga os consentimentos. Depois de 7 dias o gestor não vê mais a faixa vermelha.

---

## 7. Fluxos principais

### 7.1 Criação de processo (gestor)

```
Formulário → validação (process-form) → insertMockProcess / replaceMockProcess
         → rehydrate (urgência, carga) → notifyChange
```

### 7.2 Distribuição de etapas (gestor)

```
ProcessDistributionModal → atribuição por etapa → validateDistribution
                        → salvar → replaceMockProcess
```

### 7.3 Ativação reativa (colaborador)

```
ActivateReactiveModal → validar descrição (≥50 chars) → clonar processo e etapas
                     → instância active → notificações
```

### 7.4 Execução (colaborador)

```
Tarefas / Processos → CompleteStepModal → completeStep()
                   → [opcional] addMockInheritedProblem
                   → maybeCompleteProcess (se todas completed)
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
       → HTML A4 (símbolo, identidade, KPIs, contagens, gráficos SVG)
       → nativo: expo-print + expo-sharing · web: diálogo de impressão
```

O PDF contém apenas dados do próprio usuário: nome completo, cargo, período em atividade, eficiências (geral, ativa, reativa, preventiva), quantidade de processos concluídos por tipo e gráficos de evolução (geral e por categoria). Sem avaliações internas do gestor.

### 7.7 Análises (gestor)

```
Análises → GET /analytics/monthly-efficiency + lista de processos
        → barras da equipe no mês · linha do colaborador (filtro por categoria)
        → histórico de processos finalizados
```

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
| `auth.service.ts`       | Login, sessão, usuário atual |
| `processes.service.ts`  | CRUD, exclusão/restauração, consentimento, distribuição, carga, conclusão de etapas |
| `feedback.service.ts`   | Impedimentos, feedback, auditoria |
| `notifications.service.ts` | Disparo e listagem de notificações por destinatário |
| `profile-export.service.ts` | PDF do perfil: símbolo Ascendra, eficiências, processos por tipo, período e gráficos de evolução |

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

### Mock (desenvolvimento)

`MOCK_DATABASE` em `mock/index.ts` espelha coleções:

`users`, `processes`, `steps`, `assignments`, `individualRecords`, `taskPerformances`, `monthlyHistory`, `notifications`, `inheritedProblems`, `activityFeedbacks`, etc.

Mutações chamam `rehydrateDatabase()` para recalcular urgência e carga.

### Firebase (produção — planejado)

Coleções definidas em `src/config/firebase.ts`:

`users`, `processes`, `steps`, `assignments`, `taskPerformance`, `monthlyHistory`, etc.

Regras em `firebase/firestore.rules`. A lógica de domínio deve ser reutilizada; apenas a camada de repositório troca mock por Firestore.

---

## 11. Notificações

Cada aviso tem `recipientId`. O painel mostra só o que é do usuário logado. Quem dispara a ação não recebe notificação dela. Avisos já lidos ficam com pouco destaque. Dá para limpar um a um (X no card) ou todos de uma vez.

**Colaborador:** atualizações nos processos em que atua (criação, edição, designação, ativação reativa, conclusão de etapa, exclusão, restauração) e avaliações (feedback, impedimento confirmado/rejeitado).

**Gestor:** alterações nos processos da equipe (etapa concluída, processo concluído, ativação reativa, pedidos de avaliação/desconsideração, impedimentos reportados).

| Tipo          | Quando |
|---------------|--------|
| `conflict`    | Conflito de atribuição detectado |
| `overload`    | Sobrecarga de capacidade |
| `success`     | Etapa ou processo concluído |
| `info`        | Processo criado, atualizado, designado, ativado ou restaurado |
| `validation`  | Impedimento reportado, confirmado ou rejeitado |
| `step_issue`  | Problema reportado em etapa anterior |
| `deletion`    | Exclusão, cancelamento ou pedido após desconsideração |
| `feedback`    | Avaliação do gestor registrada |

---

## 12. Componentes e telas de processo (UI)

| Componente                  | Uso |
|-----------------------------|-----|
| `ProcessFormModal`          | Criar/editar processo e etapas (checkbox “Não tenho estimativa de tempo”) |
| `ProcessDistributionModal`  | Atribuir responsáveis com análise de carga |
| `ProcessStepsTimeline`      | Timeline com numeração e status (`showEstimates` só para o gestor) |
| `CompleteStepModal`         | Conclusão com horas reais e impedimento (sem revelar a estimativa) |
| `ActivityFeedbackModal`     | Avaliação: nota 0–10 em botões + atribuição de causa |
| `ActivateReactiveModal`     | Ativação de modelo reativo |
| `DeleteProcessModal`        | Exclusão: imediata, avaliar etapas feitas ou desconsiderar |
| `CollaboratorWorkloadModal` | Detalhe de carga por colaborador |

### 12.1 Lista de processos do gestor

Tela `app/(app)/(manager)/processes.tsx`. Os filtros de categoria e frequência valem para as três áreas e para a faixa de exclusão. A lista é agrupada, de cima para baixo:

1. **Em andamento** — processos ativos (não concluídos, não cancelados e que não são modelo reativo)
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

### 12.2 Análises do gestor

Tela `app/(app)/(manager)/analytics.tsx`:

- Eficiência da equipe no mês (barras), com nomes no formato prenome + último sobrenome
- Evolução do colaborador (linha), com filtro por categoria (geral / ativa / reativa / preventiva)
- Lista de processos finalizados (histórico complementar às Análises)

### 12.3 Perfil e PDF

Tela `app/(app)/(manager)/profile.tsx` (reexportada pelo colaborador). O botão **Gerar PDF Portátil** chama `profile-export.service.ts`. Conteúdo do documento: símbolo Ascendra, nome, cargo, período em atividade, quatro KPIs de eficiência, contagem de processos por tipo e gráficos SVG de evolução.

A seção **Histórico** agrupa os processos avaliados em Ativa, Reativa e Preventiva (retrátil). Cada item exibe o nome do processo, `etapas em que atuou / total de etapas`, a nota derivada e o motivo do feedback.

---

## 13. Referência da API REST

Base: `http://<host>:4000/api` (configurável via `PORT`). Health check: `GET /health`.
Erros retornam `{ "error": "mensagem" }` com o status HTTP adequado (400/401/403/404/500).

### Autenticação
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/auth/login` | Login por e-mail/senha → `{ user }` |
| POST | `/auth/demo` | Sessão demo por papel (`manager`/`employee`) |
| GET  | `/auth/users/:id` | Perfil público de um usuário |

### Processos e etapas
| Método | Rota | Descrição |
|--------|------|-----------|
| GET  | `/processes` | Lista processos com etapas e progresso |
| GET  | `/processes/:id` | Processo com etapas |
| POST | `/processes` | Cria processo a partir do formulário |
| PUT  | `/processes/:id` | Atualiza processo |
| POST | `/processes/activate-reactive` | Ativa instância de modelo reativo |
| GET  | `/processes/:id/distribution` | Análise topológica das etapas |
| GET  | `/processes/:id/distribution/validation` | Validação de sobrecarga |
| PUT  | `/processes/:id/distribution` | Aplica responsáveis por etapa |
| POST | `/processes/:id/delete` | Exclui (immediate / evaluate / disregard) |
| POST | `/processes/:id/restore` | Restaura dentro de 7 dias |
| GET  | `/steps/:stepId/previous` | Etapas anteriores (para reportar impedimento) |
| POST | `/steps/:stepId/complete` | Conclui etapa (horas reais + impedimento opcional) |

### Equipe, carga e colaborador
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/team` | Equipe com carga efetiva |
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
| GET | `/analytics/monthly-efficiency` | Eficiência mensal por colaborador (geral + por categoria) para os gráficos do gestor |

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
2. **Domínio compartilhado** — `@ascendra/shared` evita duplicação entre app e API
3. **Repositório plugável** — trocar `backend/src/db` migra de in-memory para Firestore/Postgres sem tocar em serviços/rotas
4. **Fatores de feedback configuráveis** — constantes em `shared/src/types.ts`
5. **Grafo de etapas** — `dependsOn` suporta paralelismo e convergência sem alterar o modelo
6. **Rastreabilidade** — toda nota derivada guarda motivo e fórmula aplicada

---

## 16. Referência rápida de arquivos

| Conceito              | Implementação principal |
|-----------------------|-------------------------|
| Tipos canônicos       | `shared/src/types.ts` |
| Numeração de etapas   | `shared/src/domain/step-labels.ts` |
| Feedback / eficiência | `shared/src/domain/feedback-engine.ts` |
| Carga / urgência      | `shared/src/domain/workload-engine.ts` |
| Processos reativos    | `shared/src/domain/process-instance.ts` |
| Conclusão de etapa (API) | `backend/src/services/processes.service.ts` → `completeStep` |
| Avaliação (API)       | `backend/src/services/feedback.service.ts` → `submitActivityFeedback` |
| Eficiência mensal (API) | `backend/src/services/processes.service.ts` → `listMonthlyEfficiency` |
| Lista do gestor       | `mobile/app/(app)/(manager)/processes.tsx` |
| Lista do colaborador  | `mobile/app/(app)/(employee)/processes.tsx` |
| Análises              | `mobile/app/(app)/(manager)/analytics.tsx` |
| Exportação PDF        | `mobile/src/services/profile-export.service.ts` |
| Cliente HTTP (app)    | `mobile/src/services/api.ts` |
| Repositório (dados)   | `backend/src/db/index.ts` + `mock/` |
| Dados demo            | `mock/data/*.mock.ts` |

---

*Este documento descreve o comportamento implementado no código-fonte. Em caso de divergência, o código prevalece até que este arquivo seja atualizado.*
