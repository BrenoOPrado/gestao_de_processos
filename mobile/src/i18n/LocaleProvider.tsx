import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocales } from 'expo-localization';
import { useAuthStore } from '@/stores';
import {
  AppLanguageCode,
  AppLanguagePreference,
  DEFAULT_LANGUAGE_PREFERENCE,
  normalizeLanguagePreference,
  resolveLanguageCode,
} from '@/types';
import { applyI18nLanguage, type Translate } from '@/i18n/catalog';
import {
  getCachedLanguagePreference,
  loadLanguagePreference,
  persistLanguagePreference,
} from '@/i18n/persist';

interface LocaleContextValue {
  t: Translate;
  language: AppLanguageCode;
  preference: AppLanguagePreference;
  ready: boolean;
  setPreference: (preference: AppLanguagePreference) => Promise<void>;
}

const LocaleContext = createContext<LocaleContextValue>({
  t: (key) => key,
  language: 'pt',
  preference: DEFAULT_LANGUAGE_PREFERENCE,
  ready: false,
  setPreference: async () => undefined,
});

export function AppLocaleProvider({ children }: { children: React.ReactNode }) {
  const hasSession = useAuthStore((state) => Boolean(state.session));
  const sessionLanguage = useAuthStore((state) => state.session?.profile.languagePreference);
  const updateLanguagePreference = useAuthStore((state) => state.updateLanguagePreference);
  const locales = useLocales();
  const deviceCode = locales[0]?.languageCode ?? null;
  const deviceTag = locales[0]?.languageTag ?? null;
  const [preference, setPreferenceState] = useState<AppLanguagePreference>(getCachedLanguagePreference);
  const [ready, setReady] = useState(false);
  const pushedRemote = useRef(false);

  useEffect(() => {
    let active = true;
    void loadLanguagePreference().then((stored) => {
      if (!active) return;
      const remote = useAuthStore.getState().session?.profile.languagePreference;
      if (remote != null) {
        const normalized = normalizeLanguagePreference(remote);
        setPreferenceState(normalized);
        void persistLanguagePreference(normalized);
      } else {
        setPreferenceState(stored);
      }
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasSession) {
      pushedRemote.current = false;
      return;
    }
    if (sessionLanguage != null) {
      const remote = normalizeLanguagePreference(sessionLanguage);
      if (remote !== preference) {
        setPreferenceState(remote);
        void persistLanguagePreference(remote);
      }
      return;
    }
    if (!pushedRemote.current && preference !== DEFAULT_LANGUAGE_PREFERENCE) {
      pushedRemote.current = true;
      void updateLanguagePreference(preference);
    }
  }, [hasSession, sessionLanguage, preference, updateLanguagePreference]);

  const language = useMemo(
    () => resolveLanguageCode(preference, deviceCode, deviceTag),
    [preference, deviceCode, deviceTag],
  );

  const t = useMemo(() => applyI18nLanguage(language), [language]);

  const setPreference = useCallback(
    async (next: AppLanguagePreference) => {
      const safe = await persistLanguagePreference(next);
      setPreferenceState(safe);
      if (useAuthStore.getState().session) {
        try {
          await updateLanguagePreference(safe);
        } catch {
          // o idioma local já mudou; a API tenta de novo no próximo login
        }
      }
    },
    [updateLanguagePreference],
  );

  const value = useMemo<LocaleContextValue>(
    () => ({
      t,
      language,
      preference,
      ready,
      setPreference,
    }),
    [t, language, preference, ready, setPreference],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n(): LocaleContextValue {
  return useContext(LocaleContext);
}
