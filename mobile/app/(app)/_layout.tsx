import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Slot, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { NotificationsPanel } from '@/components/layout/NotificationsPanel';
import { appLayoutStyles as styles } from '@/config/styles';
import { useAuthStore, useNotificationStore, useProcessesStore } from '@/stores';

export default function AppLayout() {
  const session = useAuthStore((state) => state.session);
  const version = useProcessesStore((state) => state.version);
  const refreshNotifications = useNotificationStore((state) => state.refresh);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    void refreshNotifications();
  }, [session?.profile.id, version, refreshNotifications]);

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader
        onNotificationsPress={() => {
          void refreshNotifications();
          setShowNotifications(true);
        }}
      />
      <View style={styles.content}>
        <Slot />
      </View>
      <NotificationsPanel visible={showNotifications} onClose={() => setShowNotifications(false)} />
    </SafeAreaView>
  );
}
