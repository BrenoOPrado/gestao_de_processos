import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Slot, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '@/components/layout/AppHeader';
import { NotificationsPanel } from '@/components/layout/NotificationsPanel';
import { colors } from '@/config/theme';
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.lightGray },
  content: { flex: 1 },
});
