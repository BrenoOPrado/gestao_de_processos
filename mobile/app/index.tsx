import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '@/stores';
import { colors } from '@/config/theme';
import { appLayoutStyles as styles } from '@/config/styles';

export default function Index() {
  const session = useAuthStore((s) => s.session);
  const isReady = useAuthStore((s) => s.isReady);
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  if (!isReady) {
    return (
      <View style={styles.bootSplash}>
        <ActivityIndicator color={colors.indigo} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.profile.role === 'manager') {
    return <Redirect href="/(app)/(manager)/dashboard" />;
  }

  return <Redirect href="/(app)/(employee)/tasks" />;
}
