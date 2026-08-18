import { create } from 'zustand';
import { User, AppNotification } from '@/types';
import { AuthSession, getDemoSession, loginUser, logoutUser, registerUser, RegisterInput } from '@/services/auth.service';
import { isFirebaseConfigured } from '@/config/firebase';
import { api } from '@/services/api';

interface AuthState {
  session: AuthSession | null;
  isLoading: boolean;
  isDemoMode: boolean;
  error: string | null;
  initialize: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  enterDemo: (role?: 'manager' | 'employee') => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  isLoading: false,
  isDemoMode: !isFirebaseConfigured,
  error: null,

  initialize: () => {
    if (!isFirebaseConfigured) {
      set({ isDemoMode: true });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const session = await loginUser(email, password);
      set({ session, isLoading: false, isDemoMode: !isFirebaseConfigured });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao autenticar.',
      });
      throw error;
    }
  },

  register: async (input) => {
    set({ isLoading: true, error: null });
    try {
      const session = await registerUser(input);
      set({ session, isLoading: false, isDemoMode: false });
    } catch (error) {
      set({
        isLoading: false,
        error: error instanceof Error ? error.message : 'Falha ao cadastrar.',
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
    const userId = current?.profile?.id;
    if (!current || !userId) return;
    try {
      const { user } = await api.auth.getUser(userId);
      set({ session: { ...current, profile: user } });
    } catch {
      // silencioso: não deve bloquear a navegação
    }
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
}

export const useNotificationStore = create<NotificationState>((set) => ({
  notifications: [],
  unreadCount: 0,

  refresh: async () => {
    try {
      const notifications = await api.notifications.list();
      set({ notifications, unreadCount: notifications.filter((n) => !n.read).length });
    } catch {
      // silencioso: notificações não devem bloquear a navegação
    }
  },

  markAllRead: async () => {
    const notifications = await api.notifications.markAllRead();
    set({ notifications, unreadCount: 0 });
  },

  dismiss: async (id) => {
    const notifications = await api.notifications.dismiss(id);
    set({ notifications, unreadCount: notifications.filter((n) => !n.read).length });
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

export { useProcessDistributionStore } from './process-distribution.store';
export { useProcessesStore } from './processes.store';

export function useIsManager(): boolean {
  return useAuthStore((state) => state.session?.profile.role === 'manager');
}
