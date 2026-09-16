import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { AccountMenu } from '@/components/layout/AccountMenu';
import { NotificationsPanel } from '@/components/layout/NotificationsPanel';
import { useAuthStore, useNotificationStore, useProcessesStore } from '@/stores';
import { useAppTheme } from '@/theme';

export default function AppLayout() {
  const session = useAuthStore((state) => state.session);
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const version = useProcessesStore((state) => state.version);
  const refreshNotifications = useNotificationStore((state) => state.refresh);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const { colors, styles: allStyles } = useAppTheme();
  const styles = allStyles.appLayoutStyles;

  useEffect(() => {
    void refreshNotifications();
    void refreshUser();
  }, [session?.profile.id, version, refreshNotifications, refreshUser]);

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader
        onNotificationsPress={() => {
          setShowAccountMenu(false);
          void refreshUser();
          void refreshNotifications();
          setShowNotifications(true);
        }}
        accountMenuOpen={showAccountMenu}
        onAccountPress={() => {
          setShowNotifications(false);
          setShowAccountMenu((open) => !open);
        }}
      />
      <View style={styles.content}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: colors.canvas },
          }}
        />
        <AccountMenu visible={showAccountMenu} onClose={() => setShowAccountMenu(false)} />
      </View>
      <NotificationsPanel visible={showNotifications} onClose={() => setShowNotifications(false)} />
    </SafeAreaView>
  );
}
