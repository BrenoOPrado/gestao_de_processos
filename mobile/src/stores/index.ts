import { create } from 'zustand';
import { User, AppNotification, Organization, AppThemePreference, AppFontSizePreference, AppLanguagePreference } from '@/types';
import { AuthSession, getDemoSession, loginUser, logoutUser, createOrganizationAccount, acceptInvite, CreateOrganizationInput, AcceptInviteInput } from '@/services/auth.service';
import { api } from '@/services/api';
import { loadPersistedAuthToken, persistAuthToken, getAuthToken } from '@/services/session-token';
import { translate } from '@/i18n/catalog';
import { sameJson } from '@/utils/same-json';

function sessionUnchanged(current: AuthSession, user: User, organization: Organization): boolean {
  return sameJson(current.profile, user) && sameJson(current.organization, organization);
}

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
  updateLanguagePreference: (languagePreference: AppLanguagePreference) => Promise<void>;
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
        error: error instanceof Error ? error.message : translate('auth.loginFailed'),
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
        error: error instanceof Error ? error.message : translate('auth.registerFailed'),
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
        error: error instanceof Error ? error.message : translate('auth.inviteFailed'),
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
        error: error instanceof Error ? error.message : translate('auth.demoFailed'),
      });
      throw error;
    }
  },

  refreshUser: async () => {
    const current = get().session;
    if (!current) return;
    try {
      const { user, organization } = await api.auth.me();
      if (sessionUnchanged(current, user, organization)) return;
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

  updateLanguagePreference: async (languagePreference) => {
    const current = get().session;
    if (!current) return;
    const { user, organization } = await api.auth.updateLanguage(languagePreference);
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

let notificationsRefresh: Promise<void> | null = null;

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,

  refresh: async () => {
    if (notificationsRefresh) return notificationsRefresh;

    notificationsRefresh = (async () => {
      const userId = useAuthStore.getState().session?.profile.id;
      if (!userId) {
        const current = get();
        if (current.notifications.length === 0 && current.unreadCount === 0) return;
        set({ notifications: [], unreadCount: 0 });
        return;
      }
      try {
        const notifications = await api.notifications.list(userId);
        const unreadCount = notifications.filter((item) => !item.read).length;
        const current = get();
        if (current.unreadCount === unreadCount && sameJson(current.notifications, notifications)) {
          return;
        }
        set({ notifications, unreadCount });
      } catch {
        // silencioso: notificações não devem bloquear a navegação
      }
    })().finally(() => {
      notificationsRefresh = null;
    });

    return notificationsRefresh;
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
