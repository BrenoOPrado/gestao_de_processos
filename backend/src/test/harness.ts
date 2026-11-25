/**
 * Auxiliares dos testes de API: servidor em memória (`app.inject`) e ações
 * comuns (cadastrar organização, convidar colaborador, criar processo).
 */
import { sendPasswordResetEmail } from '../mail';
import { vi } from 'vitest';

export const PASSWORD = 'senha-forte-2026';

type App = Awaited<ReturnType<typeof import('../server').buildServer>>;
let app: App | undefined;

export async function getApp(): Promise<App> {
  if (!app) {
    const { buildServer } = await import('../server');
    app = buildServer();
    await app.ready();
  }
  return app;
}

export async function closeApp(): Promise<void> {
  if (app) {
    await app.close();
    app = undefined;
  }
}

export interface Reply {
  status: number;
  body: Record<string, unknown>;
  /** Corpo bruto quando a resposta não é JSON (páginas públicas). */
  text: string;
}

export async function call(method: string, url: string, token?: string, payload?: unknown): Promise<Reply> {
  const server = await getApp();
  const response = await server.inject({
    method: method as 'GET',
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload: payload as undefined,
  });
  let body: unknown = {};
  try {
    body = JSON.parse(response.body);
  } catch {
    body = {};
  }
  return { status: response.statusCode, body: body as Record<string, unknown>, text: response.body };
}

export async function registerOrganization(
  organizationName: string,
  email: string,
  options: { createdName?: string } = {},
): Promise<string> {
  const response = await call('POST', '/api/auth/register/organization', undefined, {
    organizationName,
    name: options.createdName ?? 'Gestor de Teste',
    email,
    password: PASSWORD,
    confirmPassword: PASSWORD,
    jobTitle: 'Gerente',
  });
  if (response.status !== 201) throw new Error(`cadastro falhou: ${response.status} ${response.text}`);
  return response.body.token as string;
}

export async function whoAmI(token: string): Promise<{ id: string; role: string; name: string }> {
  const session = await call('GET', '/api/auth/me', token);
  return session.body.user as { id: string; role: string; name: string };
}

/** Convida e aceita um colaborador; devolve o token da nova sessão. */
export async function hireEmployee(
  managerToken: string,
  email: string,
  options: { name?: string; jobTitle?: string; weeklyCapacityHours?: number; capacityPeriod?: string } = {},
): Promise<string> {
  const invite = await call('POST', '/api/organizations/invites', managerToken, {
    email,
    role: 'employee',
    jobTitle: options.jobTitle ?? 'Analista',
    weeklyCapacityHours: options.weeklyCapacityHours ?? 40,
    capacityPeriod: options.capacityPeriod ?? 'week',
  });
  if (invite.status !== 201) throw new Error(`convite falhou: ${invite.status} ${invite.text}`);
  const url = new URL(invite.body.acceptUrl as string);
  const accepted = await call('POST', '/api/auth/register/invite', undefined, {
    inviteId: url.searchParams.get('invite'),
    token: url.searchParams.get('token'),
    name: options.name ?? 'Colaborador',
    password: PASSWORD,
    confirmPassword: PASSWORD,
  });
  if (accepted.status !== 201) throw new Error(`aceite falhou: ${accepted.status} ${accepted.text}`);
  return accepted.body.token as string;
}

export interface StepSpec {
  key?: string;
  title?: string;
  description?: string;
  estimatedHours?: string;
  hasTimeEstimate?: boolean;
  assigneeIds?: string[];
}

export function processPayload(title: string, steps: StepSpec[] = [{}, {}], overrides: Record<string, unknown> = {}) {
  return {
    form: {
      title,
      description: 'Descrição do processo de teste.',
      category: 'active',
      scheduleMode: 'occasional',
      recurrence: '',
      deadline: '15-08-2030',
      hasRelativeDeadline: false,
      deadlineRelativeValue: '',
      deadlineRelativeUnit: 'days',
      status: 'in_progress',
      steps: steps.map((step, index) => ({
        key: step.key ?? `s${index}`,
        title: step.title ?? `Etapa ${index + 1}`,
        description: step.description ?? `Como realizar a etapa ${index + 1}.`,
        estimatedHours: step.estimatedHours ?? '4',
        hasTimeEstimate: step.hasTimeEstimate ?? true,
        assigneeIds: step.assigneeIds ?? [],
      })),
      processAssigneeIds: [],
      activatorIds: [],
      ...overrides,
    },
  };
}

export async function createProcess(token: string, title: string, steps?: StepSpec[], overrides?: Record<string, unknown>) {
  const created = await call('POST', '/api/processes', token, processPayload(title, steps, overrides));
  if (created.status !== 201) throw new Error(`processo falhou: ${created.status} ${created.text}`);
  const detail = await call('GET', `/api/processes/${created.body.id as string}`, token);
  return {
    id: created.body.id as string,
    steps: (detail.body.steps as Array<{ id: string }>) ?? [],
    body: detail.body,
  };
}

/** Código de redefinição mais recente enviado pelo e-mail simulado. */
export function lastResetCode(): string {
  const calls = vi.mocked(sendPasswordResetEmail).mock.calls;
  const last = calls[calls.length - 1]?.[0] as { code: string };
  return last.code;
}
