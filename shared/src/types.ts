export type UserRole = 'manager' | 'employee';

export type AppThemePreference = 'light' | 'dark' | 'organization';

export type AppFontSizePreference = 'normal' | 'medium' | 'large';

export type AppLanguagePreference = 'system' | 'pt' | 'en';

export type AppLanguageCode = 'pt' | 'en';

export interface OrganizationBrandColors {
  /** Marca, botões, categoria ativa. */
  primary: string;
  /** Destaques secundários, categoria reativa. */
  secondary: string;
  /** Ênfase positiva, categoria preventiva. */
  accent: string;
}

export type TaskCategory = 'active' | 'reactive' | 'preventive';

export type ProcessStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled';

export type StepStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'completed_with_caveat'
  | 'blocked';

/** @deprecated Use ProcessScheduleMode + ProcessRecurrence on Process */
export type TaskFrequency = 'frequent' | 'occasional';

export type ProcessScheduleMode = 'occasional' | 'recurring';

export type ProcessRecurrence =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'bimonthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual';

export type ProcessActivationStatus = 'dormant' | 'active' | 'completed';

export type ProcessDeletionMode = 'immediate' | 'evaluate' | 'disregard';

export type DeletionConsentDecision = 'pending' | 'request_evaluation' | 'agree_disregard';

export type OverloadConsentDecision = 'pending' | 'accepted' | 'declined';

export type DeadlineRelativeUnit = 'days' | 'months';

export type NotificationType =
  | 'conflict'
  | 'overload'
  | 'success'
  | 'info'
  | 'validation'
  | 'step_issue'
  | 'deletion'
  | 'feedback'
  | 'management_review'
  | 'comment'
  | 'proxy_completion'
  | 'effort_variance';

export type CapacityStatus = 'available' | 'warning' | 'overloaded';

export interface UserPermissions {
  /** Pode cadastrar novos processos na organização. */
  createProcesses: boolean;
  /** Pode editar (e distribuir) processos que ele mesmo criou. */
  editOwnProcesses: boolean;
  /** Pode excluir/restaurar processos que ele mesmo criou. */
  deleteOwnProcesses: boolean;
}

export const EMPTY_USER_PERMISSIONS: UserPermissions = {
  createProcesses: false,
  editOwnProcesses: false,
  deleteOwnProcesses: false,
};

export const PROCESS_PERMISSION_LABELS: Record<keyof UserPermissions, string> = {
  createProcesses: 'Criar processos',
  editOwnProcesses: 'Editar os que criou',
  deleteOwnProcesses: 'Excluir os que criou',
};

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  organizationId: string;
  jobTitle?: string;
  maxCapacityHours: number;
  /** Período da capacidade informada. Padrão: semana. */
  capacityPeriod?: CapacityPeriod;
  currentLoadHours: number;
  /** Acessos liberados pelo gestor. Gestores ignoram e têm acesso completo. */
  permissions?: UserPermissions;
  /** Tema visual escolhido pelo usuário. */
  themePreference?: AppThemePreference;
  /** Tamanho de letra escolhido pelo usuário. */
  fontSizePreference?: AppFontSizePreference;
  /** Idioma da interface. `system` segue o aparelho. */
  languagePreference?: AppLanguagePreference;
  createdAt: string;
  updatedAt: string;
}

export interface Process {
  id: string;
  organizationId: string;
  title: string;
  description?: string;
  category: TaskCategory;
  scheduleMode: ProcessScheduleMode;
  /** Intervalo quando scheduleMode = recurring */
  recurrence?: ProcessRecurrence;
  status: ProcessStatus;
  managerId: string;
  /** Quem cadastrou o processo. O colaborador só edita/exclui os próprios. */
  createdBy?: string;
  /** Prazo absoluto (DD-MM-AAAA). Opcional para reativo/preventivo. */
  deadline?: string;
  /** Prazo relativo opcional (ex.: 30 dias após ativação/início). */
  deadlineRelativeValue?: number;
  deadlineRelativeUnit?: DeadlineRelativeUnit;
  /**
   * Urgência do processo (%). Zero quando não há prazo definido.
   */
  urgency: number;
  totalEstimatedHours: number;
  activationStatus: ProcessActivationStatus;
  /** Modelo reativo aguardando ativação. */
  isReactiveTemplate?: boolean;
  /** Colaboradores autorizados pelo gestor a ativar o modelo reativo. */
  activatorIds?: string[];
  /** Instância gerada a partir de um modelo reativo. */
  templateId?: string;
  /** Descrição da ocorrência (mín. 50 caracteres) em instâncias reativas. */
  instanceDescription?: string;
  activatedAt?: string;
  startedAt?: string;
  /** Exclusão iniciada pelo gestor. Enquanto restoreUntil for futuro, dá para restaurar. */
  deletedAt?: string;
  restoreUntil?: string;
  deletionMode?: ProcessDeletionMode;
  statusBeforeDeletion?: ProcessStatus;
  activationStatusBeforeDeletion?: ProcessActivationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Step {
  id: string;
  processId: string;
  title: string;
  description?: string;
  estimatedHours: number;
  deadline?: string;
  weight: number;
  status: StepStatus;
  assigneeId?: string;
  assigneeIds?: string[];
  dependsOn: string[];
  actualHours?: number;
  completedAt?: string;
  completedBy?: string;
  /**
   * Conclusões por responsável. A etapa só fica `completed` quando todos os
   * `assigneeIds` tiverem um registro aqui.
   */
  completions?: StepAssigneeCompletion[];
  /**
   * Quando `false`, a etapa não tem estimativa numérica: não entra na urgência
   * do processo, na carga e na avaliação de eficiência. Padrão: `true`.
   */
  hasTimeEstimate?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type InheritedProblemStatus = 'pending' | 'confirmed' | 'rejected';

export interface InheritedProblemClaim {
  id: string;
  processId: string;
  stepId: string;
  reporterId: string;
  attributedStepId: string;
  description: string;
  status: InheritedProblemStatus;
  resolvedBy?: string;
  resolvedAt?: string;
  managerNote?: string;
  createdAt: string;
}

export type StepImpactCause = 'neutral' | 'positive' | 'negative';

export interface StepCauseAttribution {
  stepId: string;
  impact: StepImpactCause;
  comment?: string;
}

export interface DerivedStepScore {
  stepId: string;
  assigneeIds: string[];
  score: number;
  impact: StepImpactCause;
  timeFactor: number;
  weightHours: number;
  comment?: string;
}

export interface ActivityFeedback {
  id: string;
  processId: string;
  managerId: string;
  category: TaskCategory;
  overallScore: number;
  attributions: StepCauseAttribution[];
  derivedStepScores: DerivedStepScore[];
  optionalNotes?: string;
  createdAt: string;
}

/** Constantes de calibração da distribuição de notas (escala 0–10). */
export const FEEDBACK_BONUS_FACTOR = 3;
export const FEEDBACK_PENALTY_FACTOR = 3;
export const FEEDBACK_SCORE_MIN = 0;
export const FEEDBACK_SCORE_MAX = 10;

export interface StepAssigneeCompletion {
  userId: string;
  actualHours: number;
  completedAt: string;
  completedBy: string;
  onBehalf?: boolean;
  withCaveat?: boolean;
}

export type ProxyCompletionDecision = 'pending' | 'agreed' | 'disagreed';

export interface ProxyCompletionConsent {
  id: string;
  processId: string;
  stepId: string;
  userId: string;
  completedBy: string;
  actualHours: number;
  decision: ProxyCompletionDecision;
  createdAt: string;
  respondedAt?: string;
}

export const COMMENT_EDIT_WINDOW_MS = 3 * 60 * 60 * 1000;

export interface StepComment {
  id: string;
  processId: string;
  stepId: string;
  authorId: string;
  content: string;
  createdAt: string;
  editedAt?: string;
  deletedAt?: string;
}

export const EDIT_CONFLICT_MESSAGE =
  'Este item foi editado. Verifique as mudanças antes de outra edição.';

export interface Assignment {
  id: string;
  stepId: string;
  processId: string;
  assigneeId: string;
  assignedBy: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPerformance {
  id: string;
  assignmentId: string;
  userId: string;
  category: TaskCategory;
  estimatedHours: number;
  actualHours: number;
  efficiency: number;
  completedAt: string;
}

export interface EfficiencyProfile {
  userId: string;
  activeEfficiency: number;
  reactiveEfficiency: number;
  preventiveEfficiency: number;
  totalCompletedTasks: number;
  isAvailable: boolean;
  tasksRemaining: number;
  periodStart: string;
  periodEnd: string;
  updatedAt: string;
}

export interface MonthlyHistory {
  id: string;
  userId: string;
  month: string;
  completedSteps: string[];
  efficiencyProfile: EfficiencyProfile;
  assignmentsCount: number;
  createdAt: string;
}

/** Entrada achatada de eficiência mensal por colaborador (para gráficos). */
export interface MonthlyEfficiencyEntry {
  userId: string;
  userName: string;
  month: string;
  general: number;
  active: number;
  reactive: number;
  preventive: number;
  completedTasks: number;
}

/** Frequência da avaliação coletiva da gestão. `manual` só dispara pelo botão do gestor. */
export type ManagementReviewFrequency =
  | 'manual'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'annual';

export type ManagementReviewCycleStatus = 'open' | 'closed';
export type ManagementReviewCycleTrigger = 'manual' | 'scheduled';

export interface ManagementReviewTopic {
  id: string;
  managerId: string;
  organizationId: string;
  prompt: string;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ManagementReviewSettings {
  managerId: string;
  organizationId: string;
  frequency: ManagementReviewFrequency;
  updatedAt: string;
}

export interface ManagementReviewTopicSnapshot {
  id: string;
  prompt: string;
  isDefault: boolean;
}

export interface ManagementReviewCycle {
  id: string;
  managerId: string;
  organizationId: string;
  status: ManagementReviewCycleStatus;
  trigger: ManagementReviewCycleTrigger;
  openedAt: string;
  closedAt?: string;
  topicSnapshots: ManagementReviewTopicSnapshot[];
}

export interface ManagementReviewAnswer {
  topicId: string;
  score: number;
  justification: string;
}

export interface ManagementReviewResponse {
  id: string;
  cycleId: string;
  organizationId: string;
  /** Só no servidor: impede resposta duplicada. Nunca vai para o gestor. */
  respondentId: string;
  answers: ManagementReviewAnswer[];
  submittedAt: string;
}

export interface ManagementReviewAnonymousTopicResult {
  topicId: string;
  prompt: string;
  averageScore: number | null;
  responseCount: number;
  /** Embaralhado e sem autor. Vazio enquanto houver menos de 2 respostas. */
  justifications: string[];
  justificationsHidden: boolean;
}

export interface ManagementReviewOpenCycleView {
  id: string;
  openedAt: string;
  trigger: ManagementReviewCycleTrigger;
  expectedCount: number;
  responseCount: number;
  topics: ManagementReviewAnonymousTopicResult[];
}

export interface ManagementReviewHistoryItem {
  cycleId: string;
  openedAt: string;
  closedAt: string;
  responseCount: number;
  averageScore: number;
  topics: ManagementReviewAnonymousTopicResult[];
}

export interface ManagementReviewManagerView {
  settings: ManagementReviewSettings;
  topics: ManagementReviewTopic[];
  efficiency: number;
  responseCount: number;
  openCycle: ManagementReviewOpenCycleView | null;
  history: ManagementReviewHistoryItem[];
}

export interface ManagementReviewPendingTopic {
  id: string;
  prompt: string;
}

export interface ManagementReviewPending {
  cycleId: string;
  managerId: string;
  managerName: string;
  openedAt: string;
  topics: ManagementReviewPendingTopic[];
}

export interface ManagementReviewTeamEfficiency {
  managerId: string;
  efficiency: number;
  responseCount: number;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  metadata?: Record<string, string>;
}

/** Registro de processo/etapa concluída por um indivíduo, agrupável por categoria. */
export interface IndividualProcessRecord {
  id: string;
  userId: string;
  processId: string;
  stepId: string;
  category: TaskCategory;
  title: string;
  estimatedHours: number;
  actualHours: number;
  /** Avaliação de 0 a 10 referente à realização desta etapa/processo. */
  evaluationScore: number;
  completedAt: string;
  /** Rastreabilidade do feedback derivado (Seção 8). */
  feedbackImpact?: StepImpactCause;
  feedbackComment?: string;
  feedbackTimeFactor?: number;
  feedbackId?: string;
  /** HMAC do servidor. Sem assinatura válida o registro não entra na eficiência. */
  integrity?: string;
  /** Etapa desconsiderada após exclusão do processo (não entra na eficiência). */
  disregarded?: boolean;
}

export type IndividualRecordsByCategory = Record<TaskCategory, IndividualProcessRecord[]>;

export type EffortMetricKind = 'time' | 'other';

export interface Organization {
  id: string;
  name: string;
  createdAt: string;
  /** Gestor que criou a organização — só ele edita a unidade de esforço. */
  createdBy?: string;
  /**
   * Texto exibido ao lado dos números de esforço (estimativa, realizado, carga).
   * Exemplos: `h`, `min`, `cliques`, `atendimentos`. Padrão: `h`.
   */
  effortUnitLabel?: string;
  /** `time` usa prazo para urgência; `other` (cliques, atendimentos…) não calcula urgência. */
  effortMetricKind?: EffortMetricKind;
  /** Três cores principais definidas pelo gestor. Ausente = tema da organização indisponível. */
  brandColors?: OrganizationBrandColors;
}

export const INVITE_TTL_HOURS = 12;
export const INVITE_TTL_MS = INVITE_TTL_HOURS * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 12;

export type OrganizationInviteStatus = 'pending' | 'used' | 'expired' | 'revoked';

export const INVITE_STATUS_LABELS: Record<OrganizationInviteStatus, string> = {
  pending: 'Pendente',
  used: 'Usado',
  expired: 'Expirado',
  revoked: 'Substituído',
};

export const INVITE_STATUS_COLORS: Record<OrganizationInviteStatus, string> = {
  pending: '#F6B93B',
  used: '#1FBF75',
  expired: '#E53935',
  revoked: '#8A90A2',
};

/** Convite persistido. O token em claro nunca é guardado — só o hash SHA-256. */
export interface OrganizationInvite {
  id: string;
  organizationId: string;
  email: string;
  role: UserRole;
  invitedBy: string;
  tokenHash: string;
  /** Cargo definido pelo gestor no convite. */
  jobTitle?: string;
  /** Capacidade na unidade da organização, no período `capacityPeriod`. */
  weeklyCapacityHours?: number;
  capacityPeriod?: CapacityPeriod;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface OrganizationInvitePreview {
  id: string;
  organizationName: string;
  email: string;
  role: UserRole;
  expiresAt: string;
  status: OrganizationInviteStatus;
}

export interface OrganizationInviteView {
  id: string;
  email: string;
  role: UserRole;
  jobTitle?: string;
  weeklyCapacityHours?: number;
  capacityPeriod?: CapacityPeriod;
  expiresAt: string;
  createdAt: string;
  invitedBy: string;
  status: OrganizationInviteStatus;
  /** Presente só na criação/reenvio — o gestor deve copiar na hora. */
  acceptUrl?: string;
}

export function resolveInviteStatus(
  invite: Pick<OrganizationInvite, 'usedAt' | 'revokedAt' | 'expiresAt'>,
  now = Date.now(),
): OrganizationInviteStatus {
  if (invite.revokedAt) return 'revoked';
  if (invite.usedAt) return 'used';
  if (new Date(invite.expiresAt).getTime() <= now) return 'expired';
  return 'pending';
}

/** Processo com etapas embutidas para leitura conveniente. */
export interface ProcessWithSteps extends Process {
  steps: Step[];
  /** Progresso calculado: etapas concluídas / total de etapas (0–100). */
  progressPercentage: number;
  /** Algum colaborador ainda precisa aceitar atribuição acima da capacidade. */
  hasPendingAssignmentConsent?: boolean;
}

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  active: 'Ativa',
  reactive: 'Reativa',
  preventive: 'Preventiva',
};

export const PROCESS_CATEGORY_FILTERS = ['all', 'active', 'reactive', 'preventive'] as const;
export type ProcessCategoryFilter = (typeof PROCESS_CATEGORY_FILTERS)[number];

export const PROCESS_SCHEDULE_FILTERS = [
  { key: 'all', label: 'Todas frequências' },
  { key: 'occasional', label: 'Ocasional' },
  { key: 'recurring', label: 'Frequente' },
] as const;
export type ProcessScheduleFilter = (typeof PROCESS_SCHEDULE_FILTERS)[number]['key'];

export const RECURRENCE_LABELS: Record<ProcessRecurrence, string> = {
  daily: 'Diário',
  weekly: 'Semanal',
  monthly: 'Mensal',
  bimonthly: 'Bimestral',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
};

export const REACTIVE_INSTANCE_MIN_DESCRIPTION = 50;

export interface ProcessDeletionConsent {
  id: string;
  processId: string;
  userId: string;
  decision: DeletionConsentDecision;
  deadline: string;
  respondedAt?: string;
  createdAt: string;
}

export interface OverloadAssignmentConsent {
  id: string;
  organizationId: string;
  processId: string;
  stepId: string;
  userId: string;
  requestedBy: string;
  projectedPercentage: number;
  decision: OverloadConsentDecision;
  message?: string;
  createdAt: string;
  respondedAt?: string;
}

export interface OverloadAssignmentConsentView extends OverloadAssignmentConsent {
  processTitle: string;
  stepTitle: string;
}

export interface ProxyCompletionConsentView extends ProxyCompletionConsent {
  processTitle: string;
  stepTitle: string;
  completedByName: string;
}

export const CAPACITY_PERIODS = ['day', 'week', 'month'] as const;
export type CapacityPeriod = (typeof CAPACITY_PERIODS)[number];

export const DELETION_RESTORE_DAYS = 7;
export const MIN_TASKS_FOR_PROFILE = 10;
export const OVERLOAD_WARNING_THRESHOLD = 75;
export const OVERLOAD_CONSENT_THRESHOLD = 95;
export const OVERLOAD_CONSENT_MIN_MESSAGE = 10;
/** Capacidade semanal padrão, na unidade de esforço da organização. */
export const WEEKLY_WORK_HOURS = 40;
