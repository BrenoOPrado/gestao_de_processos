import {
  Assignment,
  Comment,
  ConflictNotification,
  Feedback,
  ManagerEvaluation,
  MonthlyHistory,
  Organization,
  OrganizationInvite,
  Process,
  Step,
  TaskCategory,
  TaskPerformance,
  User,
  AppNotification,
  InheritedProblemClaim,
  ActivityFeedback,
  ProcessDeletionConsent,
  OverloadAssignmentConsent,
  ManagementReviewTopic,
  ManagementReviewSettings,
  ManagementReviewCycle,
  ManagementReviewResponse,
} from '@/types';

/** Usuário mock com senha em texto plano (apenas desenvolvimento). */
export interface MockUser extends User {
  password: string;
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
  feedbackImpact?: 'neutral' | 'positive' | 'negative';
  feedbackComment?: string;
  feedbackTimeFactor?: number;
  feedbackId?: string;
  integrity?: string;
  disregarded?: boolean;
}

export type MockOrganization = Organization;

/** Processo com etapas embutidas para leitura conveniente. */
export interface ProcessWithSteps extends Process {
  steps: Step[];
  /** Progresso calculado: etapas concluídas / total de etapas (0–100). */
  progressPercentage: number;
}

export interface MockDatabase {
  organizations: Organization[];
  invites: OrganizationInvite[];
  users: MockUser[];
  processes: Process[];
  steps: Step[];
  assignments: Assignment[];
  individualRecords: IndividualProcessRecord[];
  taskPerformances: TaskPerformance[];
  managerEvaluations: ManagerEvaluation[];
  monthlyHistory: MonthlyHistory[];
  comments: Comment[];
  feedbacks: Feedback[];
  conflictNotifications: ConflictNotification[];
  notifications: AppNotification[];
  inheritedProblems: InheritedProblemClaim[];
  activityFeedbacks: ActivityFeedback[];
  deletionConsents: ProcessDeletionConsent[];
  overloadConsents: OverloadAssignmentConsent[];
  managementReviewTopics: ManagementReviewTopic[];
  managementReviewSettings: ManagementReviewSettings[];
  managementReviewCycles: ManagementReviewCycle[];
  managementReviewResponses: ManagementReviewResponse[];
}

export type IndividualRecordsByCategory = Record<TaskCategory, IndividualProcessRecord[]>;
