import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { Stack, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { AccountMenu } from '@/components/layout/AccountMenu';
import { NotificationsPanel } from '@/components/layout/NotificationsPanel';
import { useAuthStore, useNotificationStore, useProcessesStore } from '@/stores';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { useOffline } from '@/offline/OfflineProvider';
import { OffboardedNotice } from '@/components/offboarding/OffboardedNotice';

/** Só o inbox faz polling; o restante atualiza em foco/ação. */
const NOTIFICATION_POLL_MS = 4000;

export default function AppLayout() {
  const userId = useAuthStore((state) => state.session?.profile.id);
  const offboarded = useAuthStore((state) => Boolean(state.session?.profile.offboardedAt));
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const version = useProcessesStore((state) => state.version);
  const refreshNotifications = useNotificationStore((state) => state.refresh);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const { colors, styles: allStyles } = useAppTheme();
  const styles = allStyles.appLayoutStyles;
  const { t } = useI18n();
  const { offline } = useOffline();

  useEffect(() => {
    void refreshUser();
  }, [userId, version, refreshUser]);

  useEffect(() => {
    if (!userId || offboarded) return undefined;
    void refreshNotifications();
  }, [userId, offboarded, version, refreshNotifications]);

  useEffect(() => {
    if (!userId || offboarded) return undefined;

    let cancelled = false;
    let inFlight = false;

    const tick = () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      void refreshNotifications().finally(() => {
        inFlight = false;
      });
    };

    tick();
    let timer: ReturnType<typeof setInterval> | null = setInterval(tick, NOTIFICATION_POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        tick();
        if (!timer) timer = setInterval(tick, NOTIFICATION_POLL_MS);
        return;
      }
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      subscription.remove();
    };
  }, [userId, offboarded, refreshNotifications]);

  const onNotificationsPress = useCallback(() => {
    setShowAccountMenu(false);
    void refreshNotifications();
    setShowNotifications(true);
  }, [refreshNotifications]);

  const onAccountPress = useCallback(() => {
    setShowNotifications(false);
    setShowAccountMenu((open) => !open);
  }, []);

  const closeAccountMenu = useCallback(() => setShowAccountMenu(false), []);
  const closeNotifications = useCallback(() => setShowNotifications(false), []);

  if (!userId) {
    return <Redirect href="/(auth)/login" />;
  }

  if (offboarded) {
    return <OffboardedNotice />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {offline ? (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>{t('offline.banner')}</Text>
        </View>
      ) : null}
      <AppHeader
        onNotificationsPress={onNotificationsPress}
        accountMenuOpen={showAccountMenu}
        onAccountPress={onAccountPress}
      />
      <View style={styles.content}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: colors.canvas },
          }}
        />
        <AccountMenu visible={showAccountMenu} onClose={closeAccountMenu} />
      </View>
      <NotificationsPanel visible={showNotifications} onClose={closeNotifications} />
    </SafeAreaView>
  );
}
