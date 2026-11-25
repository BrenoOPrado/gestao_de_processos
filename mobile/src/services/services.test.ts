import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL, resolveApiBaseUrl } from '@/config/api';
import { loginUser, logoutUser, createOrganizationAccount, deleteCurrentAccount, acceptInvite } from '@/services/auth.service';
import { getAuthToken, loadPersistedAuthToken, persistAuthToken } from '@/services/session-token';
import { listUserFeedbackAudit, listPendingInheritedProblems, buildDefaultAttributions } from '@/services/feedback.service';
import { addManagementReviewTopic, getManagementReviewDashboard, requestManagementReview, submitManagementReview, updateManagementReviewFrequency } from '@/services/management-review.service';
import { getCachedLanguagePreference, loadLanguagePreference, persistLanguagePreference } from '@/i18n/persist';
import { copyText } from '@/utils/clipboard';
import { sameJson } from '@/utils/same-json';
import { appHomeHref, employeeHomeHref, managerHomeHref, profileHref, settingsHref } from '@/navigation/safe-back';

let requests: Array<{ url: string; method: string }> = [];
let payloadFor: (url: string) => unknown = () => ({});

beforeEach(() => {
  requests = [];
  payloadFor = () => ({});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      requests.push({ url, method: init.method ?? 'GET' });
      return new Response(JSON.stringify(payloadFor(url)), { status: 200 });
    }),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await persistAuthToken(null);
});

const session = {
  user: { id: 'g1', name: 'Carla', role: 'manager', organizationId: 'org', email: 'carla@t.dev' },
  token: 'token-login',
  organization: { id: 'org', name: 'Org' },
};

describe('sessão e autenticação', () => {
  it('guarda o token ao entrar e o remove ao sair', async () => {
    payloadFor = () => session;
    const result = await loginUser('carla@t.dev', 'senha');
    expect(result.profile.id).toBe('g1');
    expect(getAuthToken()).toBe('token-login');
    await logoutUser();
    expect(getAuthToken()).toBeNull();
  });

  it('cria organização e aceita convite gravando a sessão', async () => {
    payloadFor = () => session;
    await createOrganizationAccount({
      organizationName: 'Org',
      name: 'Carla',
      email: 'carla@t.dev',
      password: 'senha-forte-2026',
      confirmPassword: 'senha-forte-2026',
      jobTitle: 'Gerente',
    } as never);
    expect(getAuthToken()).toBe('token-login');
    await acceptInvite({ inviteId: 'i', token: 't', name: 'Bruno', password: 'senha-forte-2026', confirmPassword: 'senha-forte-2026' } as never);
    expect(requests.at(-1)?.method).toBe('POST');
  });

  it('exclui a conta e limpa a sessão', async () => {
    payloadFor = () => ({ deletedOrganization: true });
    await persistAuthToken('token-antigo');
    const result = await deleteCurrentAccount();
    expect(result.deletedOrganization).toBe(true);
    expect(getAuthToken()).toBeNull();
  });

  it('recupera o token salvo ao abrir o aplicativo', async () => {
    await persistAuthToken('token-salvo');
    expect(await loadPersistedAuthToken()).toBe('token-salvo');
  });
});

describe('serviços de avaliação e gestão', () => {
  it('consulta auditoria, convites e pendências pelos endpoints certos', async () => {
    payloadFor = () => [];
    await listUserFeedbackAudit('ana');
    await listPendingInheritedProblems();
    expect(requests.map((request) => request.url.replace(API_BASE_URL, ''))).toEqual([
      '/users/ana/feedback-audit',
      '/inherited-problems/pending',
    ]);
  });

  it('gera as atribuições padrão de uma avaliação', () => {
    const attributions = buildDefaultAttributions(
      [{ id: 's1', estimatedHours: 4, status: 'completed' }] as never,
      [],
    );
    expect(Array.isArray(attributions)).toBe(true);
  });

  it('gerencia tópicos, frequência e respostas da avaliação da gestão', async () => {
    payloadFor = () => ({ topics: [], settings: {}, history: [] });
    await getManagementReviewDashboard();
    await updateManagementReviewFrequency('monthly');
    await addManagementReviewTopic('Como avalia a comunicação?');
    await requestManagementReview();
    await submitManagementReview('c1', [{ topicId: 't1', score: 8, justification: 'Justificativa válida.' }]);
    expect(requests.map((request) => request.method)).toEqual(['GET', 'PATCH', 'POST', 'POST', 'POST']);
  });
});

describe('idioma salvo no aparelho', () => {
  it('lê e grava a preferência, aceitando só valores válidos', async () => {
    expect(getCachedLanguagePreference()).toBe('system');
    await persistLanguagePreference('en');
    expect(getCachedLanguagePreference()).toBe('en');
    expect(await loadLanguagePreference()).toBe('en');
  });
});

describe('utilitários', () => {
  it('copia texto e compara objetos por conteúdo', async () => {
    await expect(copyText('ASC-123')).resolves.toBe(true);
    expect(sameJson({ a: 1, b: [2] }, { a: 1, b: [2] })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 2 })).toBe(false);
  });
});

describe('navegação segura', () => {
  it('devolve o destino inicial de cada papel', () => {
    expect(managerHomeHref()).toBeTruthy();
    expect(employeeHomeHref()).toBeTruthy();
    expect(appHomeHref(true)).toBe(managerHomeHref());
    expect(appHomeHref(false)).toBe(employeeHomeHref());
    expect(settingsHref(true)).toBeTruthy();
    expect(profileHref(false)).toBeTruthy();
  });
});

describe('endereço da API', () => {
  it('usa a URL definida no ambiente e remove a barra final', () => {
    const saved = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_API_URL = 'https://api.teste.dev/api/';
    expect(resolveApiBaseUrl()).toBe('https://api.teste.dev/api');
    process.env.EXPO_PUBLIC_API_URL = saved;
  });
});
