import { create } from 'zustand';
import { User, AppNotification, Organization, AppThemePreference, AppFontSizePreference } from '@/types';
import { AuthSession, getDemoSession, loginUser, logoutUser, createOrganizationAccount, acceptInvite, CreateOrganizationInput, AcceptInviteInput } from '@/services/auth.service';
import { api } from '@/services/api';
import { loadPersistedAuthToken, persistAuthToken, getAuthToken } from '@/services/session-token';

interface AuthState {
  session: AuthSession | null;
  isLoading: boolean;
  isReady: boolean;
  isDemoMode: boolean;
  error: string | null;
  initialize: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  createOrganization: (input: CreateOrganizationInput) => Promise<void>;
  acceptInvite: (input: AcceptInviteInput) => Promise<void>;
  enterDemo: (role?: 'manager' | 'employee') => Promise<void>;
  refreshUser: () => Promise<void>;
  updateThemePreference: (themePreference: AppThemePreference) => Promise<void>;
  updateFontSizePreference: (fontSizePreference: AppFontSizePreference) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  isLoading: false,
  isReady: false,
  isDemoMode: false,
  error: null,

  initialize: async () => {
    await loadPersistedAuthToken();
    if (!getAuthToken()) {
      set({ session: null, isDemoMode: false, isReady: true });
      return;
    }
    try {
      const { user, organization } = await api.auth.me();
      set({
        session: { profile: user, organization },
        isDemoMode: false,
        isReady: true,
      });
    } catch {
      await persistAuthToken(null);
      set({ session: null, isDemoMode: false, isReady: true });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const session = await loginUser(email, password);
      set({ session, isLoading: false, isDemoMode: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao autenticar.',
      });
      throw error;
    }
  },

  createOrganization: async (input) => {
    set({ isLoading: true, error: null });
    try {
      const session = await createOrganizationAccount(input);
      set({ session, isLoading: false, isDemoMode: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao cadastrar a organização.',
      });
      throw error;
    }
  },

  acceptInvite: async (input) => {
    set({ isLoading: true, error: null });
    try {
      const session = await acceptInvite(input);
      set({ session, isLoading: false, isDemoMode: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao aceitar o convite.',
      });
      throw error;
    }
  },

  enterDemo: async (role = 'manager') => {
    set({ isLoading: true, error: null });
    try {
      const session = await getDemoSession(role);
      set({ session, isDemoMode: true, isLoading: false, error: null });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao entrar no modo demonstração.',
      });
      throw error;
    }
  },

  refreshUser: async () => {
    const current = get().session;
    if (!current) return;
    try {
      const { user, organization } = await api.auth.me();
      set({ session: { ...current, profile: user, organization } });
    } catch {
      // silencioso: não deve bloquear a navegação
    }
  },

  updateThemePreference: async (themePreference) => {
    const current = get().session;
    if (!current) return;
    const { user, organization } = await api.auth.updateTheme(themePreference);
    set({ session: { ...current, profile: user, organization } });
  },

  updateFontSizePreference: async (fontSizePreference) => {
    const current = get().session;
    if (!current) return;
    const { user, organization } = await api.auth.updateFontSize(fontSizePreference);
    set({ session: { ...current, profile: user, organization } });
  },

  logout: async () => {
    await logoutUser();
    set({ session: null });
  },

  clearError: () => set({ error: null }),
}));

interface NotificationState {
  notifications: AppNotification[];
  unreadCount: number;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
  dismissAll: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],
  unreadCount: 0,

  refresh: async () => {
    const userId = useAuthStore.getState().session?.profile.id;
    if (!userId) {
      set({ notifications: [], unreadCount: 0 });
      return;
    }
    try {
      const notifications = await api.notifications.list(userId);
      set({ notifications, unreadCount: notifications.filter((item) => !item.read).length });
    } catch {
      // silencioso: notificações não devem bloquear a navegação
    }
  },

  markAllRead: async () => {
    const userId = useAuthStore.getState().session?.profile.id;
    if (!userId) return;
    const notifications = await api.notifications.markAllRead(userId);
    set({ notifications, unreadCount: 0 });
  },

  dismiss: async (id) => {
    const userId = useAuthStore.getState().session?.profile.id;
    if (!userId) return;
    const notifications = await api.notifications.dismiss(id, userId);
    set({ notifications, unreadCount: notifications.filter((item) => !item.read).length });
  },

  dismissAll: async () => {
    const userId = useAuthStore.getState().session?.profile.id;
    if (!userId) return;
    await api.notifications.clearAll(userId);
    set({ notifications: [], unreadCount: 0 });
  },
}));

interface AppState {
  isOnline: boolean;
  setOnline: (value: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isOnline: true,
  setOnline: (value) => set({ isOnline: value }),
}));

export function useCurrentUser(): User | null {
  return useAuthStore((state) => state.session?.profile ?? null);
}

export function useCurrentOrganization(): Organization | null {
  return useAuthStore((state) => state.session?.organization ?? null);
}

export { useProcessDistributionStore } from './process-distribution.store';
export { useProcessesStore } from './processes.store';

export function useIsManager(): boolean {
  return useAuthStore((state) => state.session?.profile.role === 'manager');
}
