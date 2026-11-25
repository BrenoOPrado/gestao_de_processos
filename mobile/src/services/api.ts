import { API_BASE_URL, API_TIMEOUT_MS } from '@/config/api';
import { getAuthToken } from '@/services/session-token';
import { translate } from '@/i18n/catalog';
import type {
  ActivityFeedback,
  AppNotification,
  CapacityPeriod,
  IndividualProcessRecord,
  InheritedProblemClaim,
  MonthlyEfficiencyEntry,
  Organization,
  OrganizationInvitePreview,
  OrganizationInviteView,
  ManagementReviewAnswer,
  ManagementReviewManagerView,
  ManagementReviewPending,
  ManagementReviewTeamEfficiency,
  ManagementReviewTopic,
  ManagementReviewSettings,
  ManagementReviewFrequency,
  Process,
  ProcessDeletionConsent,
  OverloadAssignmentConsentView,
  ProxyCompletionConsentView,
  ProcessFormValues,
  ProcessWithSteps,
  StepCauseAttribution,
  StepComment,
  StepLabelInfo,
  Step,
  StepDistributionNode,
  TaskCategory,
  User,
  UserPermissions,
  UserRole,
} from '@ascendra/shared';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | undefined>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
}

function buildUrl(path: string, query?: Query): string {
  const base = `${API_BASE_URL}${path}`;
  if (!query) return base;

  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);

  if (params.length === 0) return base;
  return `${base}${base.includes('?') ? '&' : '?'}${params.join('&')}`;
}

let apiOffline = false;

export function setApiOffline(value: boolean): void {
  apiOffline = value;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  if (apiOffline && method !== 'GET') {
    throw new ApiError(0, translate('errors.offlineBlocked'));
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (options.body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    const data = text ? JSON.parse(text) : undefined;

    if (!response.ok) {
      const message =
        (data && typeof data === 'object' && 'error' in data && String(data.error)) ||
        translate('errors.requestFailed', { status: response.status });
      throw new ApiError(response.status, message);
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(408, translate('errors.timeout'));
    }
    throw new ApiError(0, translate('errors.network'));
  } finally {
    clearTimeout(timeout);
  }
}

// ---------------------------------------------------------------------------
// Tipos auxiliares de resposta
// ---------------------------------------------------------------------------

export interface AuthResult {
  user: User;
  token: string;
  organization: Organization;
}

export interface UserWorkloadSummary {
  processId: string;
  processTitle: string;
  estimatedHours: number;
  weightedHours: number;
  urgency: number;
  stepCount: number;
}

export interface UserWorkloadStepDetail {
  stepId: string;
  title: string;
  status: Step['status'];
  estimatedHours: number;
  hoursShare: number;
  weightedHours: number;
  assigneeCount: number;
}

export interface UserWorkloadProcessDetail {
  processId: string;
  processTitle: string;
  urgency: number;
  steps: UserWorkloadStepDetail[];
  totalWeightedHours: number;
}

export interface ProcessDetailForUser {
  process: ProcessWithSteps;
  labels: Record<string, StepLabelInfo>;
  userStepIds: string[];
}

export interface FeedbackContext {
  process: ProcessWithSteps;
  inheritedProblems: InheritedProblemClaim[];
  existingFeedback?: ActivityFeedback;
  steps: Array<{
    stepId: string;
    title: string;
    estimatedHours: number;
    actualHours?: number;
    assigneeIds: string[];
    assigneeNames: string;
  }>;
}

// ---------------------------------------------------------------------------
// Cliente da API — espelha as rotas do back-end (@ascendra/backend)
// ---------------------------------------------------------------------------

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<AuthResult>('/auth/login', { method: 'POST', body: { email, password } }),
    me: () => request<{ user: User; organization: Organization }>('/auth/me'),
    updateTheme: (themePreference: User['themePreference']) =>
      request<{ user: User; organization: Organization }>('/auth/me', {
        method: 'PATCH',
        body: { themePreference },
      }),
    updateFontSize: (fontSizePreference: User['fontSizePreference']) =>
      request<{ user: User; organization: Organization }>('/auth/me', {
        method: 'PATCH',
        body: { fontSizePreference },
      }),
    updateLanguage: (languagePreference: User['languagePreference']) =>
      request<{ user: User; organization: Organization }>('/auth/me', {
        method: 'PATCH',
        body: { languagePreference },
      }),
    getUser: (id: string) => request<{ user: User }>(`/auth/users/${id}`),
    createOrganization: (input: {
      organizationName: string;
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      jobTitle?: string;
      brandColors?: { primary: string; secondary: string; accent: string };
    }) =>
      request<AuthResult>('/auth/register/organization', { method: 'POST', body: input }),
    previewInvite: (id: string, token: string) =>
      request<OrganizationInvitePreview>(`/invites/${id}/preview`, { query: { token } }),
    acceptInvite: (input: { inviteId: string; token: string; name: string; password: string; confirmPassword: string }) =>
      request<AuthResult>('/auth/register/invite', { method: 'POST', body: input }),
    forgotPassword: (email: string) =>
      request<{ ok: true }>('/auth/password/forgot', { method: 'POST', body: { email } }),
    resetPassword: (input: { email: string; code: string; password: string; confirmPassword: string }) =>
      request<{ ok: true }>('/auth/password/reset', { method: 'POST', body: input }),
    changePassword: (input: { currentPassword: string; password: string; confirmPassword: string }) =>
      request<{ ok: true }>('/auth/me/password', { method: 'PATCH', body: input }),
    deletionPreview: () => request<{ deletesOrganization: boolean }>('/auth/me/deletion'),
    deleteAccount: () => request<{ deletedOrganization: boolean }>('/auth/me', { method: 'DELETE' }),
  },

  organizations: {
    get: () => request<Organization>('/organization'),
    update: (input: {
      effortUnitLabel?: string;
      effortMetricKind?: 'time' | 'other';
      brandColors?: { primary: string; secondary: string; accent: string } | null;
    }) => request<Organization>('/organization', { method: 'PATCH', body: input }),
    listInvites: () => request<OrganizationInviteView[]>('/organizations/invites'),
    createInvite: (
      email: string,
      role: UserRole,
      jobTitle: string,
      weeklyCapacityHours: number,
      capacityPeriod: CapacityPeriod,
    ) =>
      request<OrganizationInviteView>('/organizations/invites', {
        method: 'POST',
        body: { email, role, jobTitle, weeklyCapacityHours, capacityPeriod },
      }),
    resendInvite: (id: string) =>
      request<OrganizationInviteView>(`/organizations/invites/${id}/resend`, { method: 'POST' }),
  },

  processes: {
    list: () => request<ProcessWithSteps[]>('/processes'),
    get: (id: string) => request<ProcessWithSteps>(`/processes/${id}`),
    create: (form: ProcessFormValues, organizationId: string, managerId: string) =>
      request<Process>('/processes', {
        method: 'POST',
        body: { form, organizationId, managerId },
      }),
    update: (
      id: string,
      form: ProcessFormValues,
      organizationId: string,
      managerId: string,
      expectedUpdatedAt?: string,
    ) =>
      request<Process>(`/processes/${id}`, {
        method: 'PUT',
        body: { form, organizationId, managerId, expectedUpdatedAt },
      }),
    activateReactive: (input: {
      templateId: string;
      title: string;
      instanceDescription: string;
      deadline?: string;
      assigneeIds?: string[];
      userId: string;
    }) => request<Process>('/processes/activate-reactive', { method: 'POST', body: input }),
    distribution: (id: string) =>
      request<StepDistributionNode[]>(`/processes/${id}/distribution`),
    validateDistribution: (id: string) =>
      request<{ valid: boolean; issues: Array<{ stepId: string; type: string; message: string }> }>(
        `/processes/${id}/distribution/validation`,
      ),
    applyDistribution: (id: string, assignees: Record<string, string[]>, expectedUpdatedAt?: string) =>
      request<ProcessWithSteps>(`/processes/${id}/distribution`, {
        method: 'PUT',
        body: { assignees, expectedUpdatedAt },
      }),
    delete: (id: string, managerId: string, mode?: 'evaluate' | 'disregard') =>
      request<ProcessWithSteps>(`/processes/${id}/delete`, {
        method: 'POST',
        body: { managerId, mode },
      }),
    restore: (id: string, managerId: string) =>
      request<ProcessWithSteps>(`/processes/${id}/restore`, {
        method: 'POST',
        body: { managerId },
      }),
    previousSteps: (stepId: string) => request<Step[]>(`/steps/${stepId}/previous`),
    completeStep: (
      stepId: string,
      input: {
        userId: string;
        actualHours: number;
        expectedUpdatedAt?: string;
        inheritedProblem?: { attributedStepId: string; description: string };
      },
    ) => request<ProcessWithSteps>(`/steps/${stepId}/complete`, { method: 'POST', body: input }),
    completeStepOnBehalf: (
      stepId: string,
      input: { onBehalfUserId: string; actualHours: number; expectedUpdatedAt?: string },
    ) =>
      request<ProcessWithSteps>(`/steps/${stepId}/complete-on-behalf`, { method: 'POST', body: input }),
    listStepComments: (processId: string, stepId: string) =>
      request<StepComment[]>(`/processes/${processId}/steps/${stepId}/comments`),
    createStepComment: (processId: string, stepId: string, content: string) =>
      request<StepComment[]>(`/processes/${processId}/steps/${stepId}/comments`, {
        method: 'POST',
        body: { content },
      }),
    updateStepComment: (commentId: string, content: string) =>
      request<StepComment[]>(`/step-comments/${commentId}`, { method: 'PATCH', body: { content } }),
    deleteStepComment: (commentId: string) =>
      request<StepComment[]>(`/step-comments/${commentId}`, { method: 'DELETE' }),
  },

  team: {
    list: () => request<User[]>('/team'),
    updatePermissions: (userId: string, permissions: UserPermissions) =>
      request<User>(`/users/${userId}/permissions`, { method: 'PATCH', body: permissions }),
    offboard: (userId: string) => request<User>(`/team/${userId}/offboard`, { method: 'POST' }),
    available: (exclude?: string, threshold?: number) =>
      request<User[]>('/team/available', { query: { exclude, threshold } }),
    relatedProcesses: (userId: string) =>
      request<ProcessWithSteps[]>(`/users/${userId}/related-processes`),
    reactiveTemplates: (userId: string) =>
      request<ProcessWithSteps[]>(`/users/${userId}/reactive-templates`),
    processDetail: (userId: string, processId: string) =>
      request<ProcessDetailForUser>(`/users/${userId}/processes/${processId}/detail`),
    activeSteps: (userId: string) => request<Step[]>(`/users/${userId}/active-steps`),
    workload: (userId: string) => request<UserWorkloadSummary[]>(`/users/${userId}/workload`),
    workloadDetail: (userId: string) =>
      request<UserWorkloadProcessDetail[]>(`/users/${userId}/workload/detail`),
    efficiency: (userId: string) =>
      request<Record<TaskCategory, number>>(`/users/${userId}/efficiency`),
    individualRecords: (userId: string) =>
      request<IndividualProcessRecord[]>(`/users/${userId}/individual-records`),
    deletionConsents: (userId: string) =>
      request<ProcessDeletionConsent[]>(`/users/${userId}/deletion-consents`),
    respondDeletionConsent: (
      consentId: string,
      userId: string,
      decision: 'request_evaluation' | 'agree_disregard',
      processId?: string,
    ) =>
      request<ProcessDeletionConsent>(`/deletion-consents/${consentId}/respond`, {
        method: 'POST',
        body: { userId, decision, processId },
      }),
    overloadConsents: (userId: string) =>
      request<OverloadAssignmentConsentView[]>(`/users/${userId}/overload-consents`),
    respondOverloadConsent: (
      consentId: string,
      decision: 'accepted' | 'declined',
      message: string,
    ) =>
      request<OverloadAssignmentConsentView>(`/overload-consents/${consentId}/respond`, {
        method: 'POST',
        body: { decision, message },
      }),
    proxyConsents: (userId: string) =>
      request<ProxyCompletionConsentView[]>(`/users/${userId}/proxy-consents`),
    respondProxyConsent: (consentId: string, decision: 'agreed' | 'disagreed') =>
      request<ProxyCompletionConsentView>(`/proxy-consents/${consentId}/respond`, {
        method: 'POST',
        body: { decision },
      }),
  },

  feedback: {
    pendingInherited: () => request<InheritedProblemClaim[]>('/inherited-problems/pending'),
    inheritedForProcess: (processId: string) =>
      request<InheritedProblemClaim[]>(`/processes/${processId}/inherited-problems`),
    resolveInherited: (
      claimId: string,
      input: { managerId: string; decision: 'confirmed' | 'rejected'; managerNote?: string },
    ) =>
      request<InheritedProblemClaim>(`/inherited-problems/${claimId}/resolve`, {
        method: 'POST',
        body: input,
      }),
    pendingFeedback: (managerId: string) =>
      request<ProcessWithSteps[]>(`/managers/${managerId}/pending-feedback`),
    context: (processId: string) =>
      request<FeedbackContext>(`/processes/${processId}/feedback-context`),
    feedbacks: (processId: string) =>
      request<ActivityFeedback[]>(`/processes/${processId}/feedbacks`),
    submit: (
      processId: string,
      input: {
        overallScore: number;
        attributions: StepCauseAttribution[];
        optionalNotes?: string;
      },
    ) => request<ActivityFeedback>(`/processes/${processId}/feedback`, { method: 'POST', body: input }),
    audit: (userId: string) =>
      request<IndividualProcessRecord[]>(`/users/${userId}/feedback-audit`),
  },

  notifications: {
    list: (userId: string) => request<AppNotification[]>('/notifications', { query: { userId } }),
    markAllRead: (userId: string) =>
      request<AppNotification[]>('/notifications/read-all', { method: 'POST', query: { userId } }),
    dismiss: (id: string, userId: string) =>
      request<AppNotification[]>(`/notifications/${id}`, { method: 'DELETE', query: { userId } }),
    clearAll: (userId: string) =>
      request<AppNotification[]>('/notifications/clear-all', { method: 'POST', query: { userId } }),
  },

  analytics: {
    monthlyEfficiency: () =>
      request<MonthlyEfficiencyEntry[]>('/analytics/monthly-efficiency'),
  },

  managementReviews: {
    dashboard: () => request<ManagementReviewManagerView>('/management-reviews'),
    pending: () => request<ManagementReviewPending[]>('/management-reviews/pending'),
    teamEfficiency: () =>
      request<ManagementReviewTeamEfficiency[]>('/management-reviews/team-efficiency'),
    updateSettings: (frequency: ManagementReviewFrequency) =>
      request<ManagementReviewSettings>('/management-reviews/settings', {
        method: 'PATCH',
        body: { frequency },
      }),
    addTopic: (prompt: string) =>
      request<ManagementReviewTopic>('/management-reviews/topics', {
        method: 'POST',
        body: { prompt },
      }),
    updateTopic: (id: string, prompt: string) =>
      request<ManagementReviewTopic>(`/management-reviews/topics/${id}`, {
        method: 'PATCH',
        body: { prompt },
      }),
    removeTopic: (id: string) =>
      request<{ ok: true }>(`/management-reviews/topics/${id}`, { method: 'DELETE' }),
    request: () =>
      request<ManagementReviewManagerView>('/management-reviews/request', { method: 'POST' }),
    respond: (cycleId: string, answers: ManagementReviewAnswer[]) =>
      request<{ submitted: true }>(`/management-reviews/${cycleId}/respond`, {
        method: 'POST',
        body: { answers },
      }),
  },
};

export type AscendraApi = typeof api;
