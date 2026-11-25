/**
 * Especificação do modelo relacional do Ascendra.
 *
 * Cada entidade do domínio vira uma tabela com colunas próprias (sem JSON).
 * Listas (ex.: dependências de uma etapa) viram tabelas-filhas com chave
 * estrangeira `parent_id` (ON DELETE CASCADE). A mesma especificação gera o
 * DDL, o mapeamento objeto ↔ linhas e a ordem de criação/remoção das tabelas.
 */
import type { MockDatabase } from '../../store/types';

export type ColumnType = 'text' | 'int' | 'real' | 'bool';

export interface ColumnDef {
  /** Caminho do campo no objeto de domínio (grupos usam ponto: `brandColors.primary`). */
  field: string;
  /** Nome da coluna SQL. */
  column: string;
  type: ColumnType;
  /** Valor cifrado em repouso (AES-256-GCM). */
  encrypted?: boolean;
  /** Chave primária (coluna `id`). */
  primary?: boolean;
}

export interface ChildDef {
  /** Nome da tabela-filha. */
  table: string;
  /** Campo do objeto pai que contém a lista, objeto ou registro. */
  field: string;
  /**
   * - `strings`: lista de textos (coluna `value`).
   * - `objects`: lista de objetos com `columns` próprias.
   * - `record`: mapa chave/valor (colunas `key` e `value`).
   */
  kind: 'strings' | 'objects' | 'record';
  columns?: ColumnDef[];
  children?: ChildDef[];
  /** Campo opcional: sem linhas, o campo some do objeto (em vez de `[]`). */
  optional?: boolean;
}

export interface TableDef {
  name: string;
  model: keyof MockDatabase;
  columns: ColumnDef[];
  children?: ChildDef[];
  /** Chaves estrangeiras para outras tabelas de entidade (ON DELETE CASCADE). */
  references?: { column: string; table: string }[];
  /** Índice único sobre `LOWER(coluna)`. */
  uniqueLower?: string[];
  /** Índices únicos compostos (nomes de coluna SQL). */
  unique?: string[][];
}

export function toSnake(field: string): string {
  return field
    .replace(/\./g, '_')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

const text = (field: string, options: Partial<ColumnDef> = {}): ColumnDef => ({
  field,
  column: options.column ?? toSnake(field),
  type: 'text',
  encrypted: options.encrypted,
});
const real = (field: string): ColumnDef => ({ field, column: toSnake(field), type: 'real' });
const int = (field: string): ColumnDef => ({ field, column: toSnake(field), type: 'int' });
const bool = (field: string): ColumnDef => ({ field, column: toSnake(field), type: 'bool' });
const pk = (field: string): ColumnDef => ({ field, column: 'id', type: 'text', primary: true });

const ORG_REF = [{ column: 'organization_id', table: 'organizations' }];

export const TABLES: TableDef[] = [
  {
    name: 'organizations',
    model: 'organizations',
    columns: [
      pk('id'), text('name'), text('createdAt'), text('createdBy'),
      text('effortUnitLabel'), text('effortMetricKind'),
      text('brandColors.primary'), text('brandColors.secondary'), text('brandColors.accent'),
    ],
  },
  {
    name: 'users',
    model: 'users',
    columns: [
      pk('id'), text('email'), text('name'), text('role'), text('organizationId'), text('jobTitle'),
      real('maxCapacityHours'), text('capacityPeriod'), real('currentLoadHours'),
      bool('permissions.createProcesses'), bool('permissions.editOwnProcesses'), bool('permissions.deleteOwnProcesses'),
      text('themePreference'), text('fontSizePreference'), text('languagePreference'),
      text('offboardedAt'), text('offboardedBy'),
      text('createdAt'), text('updatedAt'),
      text('password', { column: 'password_hash' }),
    ],
    references: ORG_REF,
    uniqueLower: ['email'],
  },
  {
    name: 'invites',
    model: 'invites',
    columns: [
      pk('id'), text('organizationId'), text('email'), text('role'), text('invitedBy'), text('tokenHash'),
      text('jobTitle'), real('weeklyCapacityHours'), text('capacityPeriod'),
      text('expiresAt'), text('usedAt'), text('revokedAt'), text('createdAt'),
    ],
    references: ORG_REF,
    unique: [['token_hash']],
  },
  {
    name: 'processes',
    model: 'processes',
    columns: [
      pk('id'), text('organizationId'), text('title'), text('description'), text('category'),
      text('scheduleMode'), text('recurrence'), text('status'), text('managerId'), text('createdBy'),
      text('deadline'), real('deadlineRelativeValue'), text('deadlineRelativeUnit'),
      real('urgency'), real('totalEstimatedHours'), text('activationStatus'),
      bool('isReactiveTemplate'), text('templateId'), text('instanceDescription'),
      text('activatedAt'), text('startedAt'), text('deletedAt'), text('restoreUntil'),
      text('deletionMode'), text('statusBeforeDeletion'), text('activationStatusBeforeDeletion'),
      text('createdAt'), text('updatedAt'),
    ],
    references: ORG_REF,
    children: [{ table: 'process_activators', field: 'activatorIds', kind: 'strings', optional: true }],
  },
  {
    name: 'steps',
    model: 'steps',
    columns: [
      pk('id'), text('processId'), text('title'), text('description'), real('estimatedHours'),
      text('deadline'), real('weight'), text('status'), text('assigneeId'), real('actualHours'),
      text('completedAt'), text('completedBy'), bool('hasTimeEstimate'), text('createdAt'), text('updatedAt'),
    ],
    references: [{ column: 'process_id', table: 'processes' }],
    children: [
      { table: 'step_assignees', field: 'assigneeIds', kind: 'strings', optional: true },
      { table: 'step_dependencies', field: 'dependsOn', kind: 'strings' },
      {
        table: 'step_completions',
        field: 'completions',
        kind: 'objects',
        optional: true,
        columns: [text('userId'), real('actualHours'), text('completedAt'), text('completedBy'), bool('onBehalf'), bool('withCaveat')],
      },
    ],
  },
  {
    name: 'assignments',
    model: 'assignments',
    columns: [
      pk('id'), text('stepId'), text('processId'), text('assigneeId'), text('assignedBy'),
      text('startedAt'), text('completedAt'), text('createdAt'), text('updatedAt'),
    ],
  },
  {
    name: 'individual_records',
    model: 'individualRecords',
    columns: [
      pk('id'), text('userId'), text('processId'), text('stepId'), text('category'), text('title'),
      real('estimatedHours'), real('actualHours'), real('evaluationScore'), text('completedAt'),
      text('feedbackImpact'), text('feedbackComment'), real('feedbackTimeFactor'), text('feedbackId'),
      text('integrity'), bool('disregarded'),
    ],
  },
  {
    name: 'task_performances',
    model: 'taskPerformances',
    columns: [
      pk('id'), text('assignmentId'), text('userId'), text('category'), real('estimatedHours'),
      real('actualHours'), real('efficiency'), text('completedAt'),
    ],
  },
  {
    name: 'monthly_history',
    model: 'monthlyHistory',
    columns: [
      pk('id'), text('userId'), text('month'), int('assignmentsCount'), text('createdAt'),
      text('efficiencyProfile.userId'), real('efficiencyProfile.activeEfficiency'),
      real('efficiencyProfile.reactiveEfficiency'), real('efficiencyProfile.preventiveEfficiency'),
      int('efficiencyProfile.totalCompletedTasks'), bool('efficiencyProfile.isAvailable'),
      int('efficiencyProfile.tasksRemaining'), text('efficiencyProfile.periodStart'),
      text('efficiencyProfile.periodEnd'), text('efficiencyProfile.updatedAt'),
    ],
    children: [{ table: 'monthly_completed_steps', field: 'completedSteps', kind: 'strings' }],
  },
  {
    name: 'step_comments',
    model: 'stepComments',
    columns: [
      pk('id'), text('processId'), text('stepId'), text('authorId'),
      text('content', { encrypted: true }), text('createdAt'), text('editedAt'), text('deletedAt'),
    ],
  },
  {
    name: 'proxy_completion_consents',
    model: 'proxyCompletionConsents',
    columns: [
      pk('id'), text('processId'), text('stepId'), text('userId'), text('completedBy'),
      real('actualHours'), text('decision'), text('createdAt'), text('respondedAt'),
    ],
  },
  {
    name: 'notifications',
    model: 'notifications',
    columns: [
      pk('id'), text('recipientId'), text('type'), text('title'), text('body'), bool('read'), text('createdAt'),
    ],
    children: [{ table: 'notification_metadata', field: 'metadata', kind: 'record', optional: true }],
  },
  {
    name: 'inherited_problems',
    model: 'inheritedProblems',
    columns: [
      pk('id'), text('processId'), text('stepId'), text('reporterId'), text('attributedStepId'),
      text('description', { encrypted: true }), text('status'), text('resolvedBy'), text('resolvedAt'),
      text('managerNote', { encrypted: true }), text('createdAt'),
    ],
  },
  {
    name: 'activity_feedbacks',
    model: 'activityFeedbacks',
    columns: [
      pk('id'), text('processId'), text('managerId'), text('category'), real('overallScore'),
      text('optionalNotes'), text('createdAt'),
    ],
    children: [
      {
        table: 'activity_attributions',
        field: 'attributions',
        kind: 'objects',
        columns: [text('stepId'), text('impact'), text('comment')],
      },
      {
        table: 'derived_step_scores',
        field: 'derivedStepScores',
        kind: 'objects',
        columns: [text('stepId'), real('score'), text('impact'), real('timeFactor'), real('weightHours'), text('comment')],
        children: [{ table: 'derived_score_assignees', field: 'assigneeIds', kind: 'strings' }],
      },
    ],
  },
  {
    name: 'deletion_consents',
    model: 'deletionConsents',
    columns: [
      pk('id'), text('processId'), text('userId'), text('decision'), text('deadline'),
      text('respondedAt'), text('createdAt'),
    ],
  },
  {
    name: 'overload_consents',
    model: 'overloadConsents',
    columns: [
      pk('id'), text('organizationId'), text('processId'), text('stepId'), text('userId'),
      text('requestedBy'), real('projectedPercentage'), text('decision'),
      text('message', { encrypted: true }), text('createdAt'), text('respondedAt'),
    ],
    references: ORG_REF,
  },
  {
    name: 'management_review_topics',
    model: 'managementReviewTopics',
    columns: [
      pk('id'), text('organizationId'), text('managerId'), text('prompt'), bool('isDefault'),
      int('sortOrder'), text('createdAt'), text('updatedAt'),
    ],
    references: ORG_REF,
  },
  {
    name: 'management_review_settings',
    model: 'managementReviewSettings',
    columns: [pk('managerId'), text('organizationId'), text('frequency'), text('updatedAt')],
    references: ORG_REF,
  },
  {
    name: 'management_review_cycles',
    model: 'managementReviewCycles',
    columns: [
      pk('id'), text('organizationId'), text('managerId'), text('status'), text('trigger'),
      text('openedAt'), text('closedAt'),
    ],
    references: ORG_REF,
    children: [
      {
        table: 'management_review_cycle_topics',
        field: 'topicSnapshots',
        kind: 'objects',
        columns: [text('id', { column: 'topic_id' }), text('prompt'), bool('isDefault')],
      },
    ],
  },
  {
    name: 'management_review_responses',
    model: 'managementReviewResponses',
    columns: [
      pk('id'), text('cycleId'), text('organizationId'), text('respondentId'), text('submittedAt'),
    ],
    references: ORG_REF,
    unique: [['cycle_id', 'respondent_id']],
    children: [
      {
        table: 'management_review_answers',
        field: 'answers',
        kind: 'objects',
        columns: [text('topicId'), real('score'), text('justification')],
      },
    ],
  },
];
