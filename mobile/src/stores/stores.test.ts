import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, useNotificationStore } from '@/stores';
import { useProcessesStore } from '@/stores/processes.store';
import { useProcessDistributionStore } from '@/stores/process-distribution.store';
import { persistAuthToken, getAuthToken } from '@/services/session-token';

const session = {
  user: { id: 'g1', name: 'Carla', role: 'manager', organizationId: 'org', email: 'carla@t.dev', themePreference: 'light' },
  token: 'token-store',
  organization: { id: 'org', name: 'Org' },
};

let responder: (url: string, method: string) => unknown = () => ({});

beforeEach(() => {
  responder = () => ({});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const body = responder(url, init.method ?? 'GET');
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await persistAuthToken(null);
  useAuthStore.setState({ session: null, error: null });
});

describe('store de autenticação', () => {
  it('entra, lê a sessão e recupera o usuário', async () => {
    responder = (url) => (url.endsWith('/auth/login') ? session : { user: session.user, organization: session.organization });
    await useAuthStore.getState().login('carla@t.dev', 'senha');
    expect(useAuthStore.getState().session?.profile.id).toBe('g1');
    expect(getAuthToken()).toBe('token-store');

    responder = () => ({ user: { ...session.user, name: 'Carla Atualizada' }, organization: session.organization });
    await useAuthStore.getState().refreshUser();
    expect(useAuthStore.getState().session?.profile.name).toBe('Carla Atualizada');
  });

  it('registra erro quando o login falha', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'E-mail ou senha inválidos.' }), { status: 401 })));
    await expect(useAuthStore.getState().login('x@y.z', 'errada')).rejects.toBeDefined();
    expect(useAuthStore.getState().error).toContain('inválidos');
    useAuthStore.getState().clearError();
    expect(useAuthStore.getState().error).toBeNull();
  });

  it('atualiza preferências de tema, fonte e idioma', async () => {
    useAuthStore.setState({ session: { profile: session.user, organization: session.organization } as never });
    responder = () => ({ ...session.user, themePreference: 'dark' });
    await useAuthStore.getState().updateThemePreference('dark');
    responder = () => ({ ...session.user, fontSizePreference: 'large' });
    await useAuthStore.getState().updateFontSizePreference('large');
    responder = () => ({ ...session.user, languagePreference: 'en' });
    await useAuthStore.getState().updateLanguagePreference('en');
    expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('sai da conta e exclui a própria conta', async () => {
    useAuthStore.setState({ session: { profile: session.user, organization: session.organization } as never });
    await useAuthStore.getState().logout();
    expect(useAuthStore.getState().session).toBeNull();

    useAuthStore.setState({ session: { profile: session.user, organization: session.organization } as never });
    responder = () => ({ deletedOrganization: false });
    await expect(useAuthStore.getState().deleteAccount()).resolves.toEqual({ deletedOrganization: false });
    expect(useAuthStore.getState().session).toBeNull();
  });

  it('inicializa sem sessão quando não há token salvo', async () => {
    await useAuthStore.getState().initialize();
    expect(useAuthStore.getState().session).toBeNull();
  });
});

describe('store de notificações', () => {
  it('carrega, marca como lidas e dispensa notificações', async () => {
    const list = [
      { id: 'n1', title: 'Aviso', body: 'Texto', read: false, createdAt: '2026-01-01T00:00:00Z', type: 'info' },
      { id: 'n2', title: 'Outro', body: 'Texto', read: false, createdAt: '2026-01-02T00:00:00Z', type: 'info' },
    ];
    useAuthStore.setState({ session: { profile: session.user, organization: session.organization } as never });
    const dismissed = new Set<string>();
    responder = (url, method) => {
      const id = url.match(/notifications\/([^/?]+)/)?.[1];
      if (method === 'DELETE' && id) dismissed.add(id);
      if (method === 'POST' && url.endsWith('/clear-all')) return [];
      return list.filter((item) => !dismissed.has(item.id));
    };
    await useNotificationStore.getState().refresh();
    expect(useNotificationStore.getState().notifications.length).toBe(2);

    await useNotificationStore.getState().markAllRead();
    await useNotificationStore.getState().dismiss('n1');
    expect(useNotificationStore.getState().notifications.map((item) => item.id)).not.toContain('n1');

    await useNotificationStore.getState().dismissAll();
    expect(useNotificationStore.getState().notifications).toEqual([]);
  });
});

describe('stores de processos', () => {
  it('avisa as telas de mudanças e reabre processo pedido pela carga', () => {
    const before = useProcessesStore.getState().version;
    useProcessesStore.getState().notifyChange();
    useProcessesStore.getState().syncFromMock();
    expect(useProcessesStore.getState().version).toBe(before + 2);

    useProcessDistributionStore.getState().requestOpenProcess('p1');
    expect(useProcessDistributionStore.getState().consumePendingOpenProcess()).toBe('p1');
    expect(useProcessDistributionStore.getState().consumePendingOpenProcess()).toBeNull();

    useProcessDistributionStore.getState().requestCreateProcess();
    expect(useProcessDistributionStore.getState().consumePendingCreate()).toBe(true);
    expect(useProcessDistributionStore.getState().consumePendingCreate()).toBe(false);
  });
});
