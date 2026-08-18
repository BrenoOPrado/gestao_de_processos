import React, { useState } from 'react';
import { View } from 'react-native';
import { Slot, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { NotificationsPanel } from '@/components/layout/NotificationsPanel';
import { appLayoutStyles as styles } from '@/config/styles';
import { useAuthStore } from '@/stores';

export default function AppLayout() {
  const session = useAuthStore((s) => s.session);
  const [showNotifications, setShowNotifications] = useState(false);

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <AppHeader onNotificationsPress={() => setShowNotifications(true)} />
      <View style={styles.content}>
        <Slot />
      </View>
      <NotificationsPanel visible={showNotifications} onClose={() => setShowNotifications(false)} />
    </SafeAreaView>
  );
}
