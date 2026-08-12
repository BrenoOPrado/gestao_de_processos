import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/stores';

export default function Index() {
  const session = useAuthStore((s) => s.session);
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.profile.role === 'manager') {
    return <Redirect href="/(app)/(manager)/dashboard" />;
  }

  return <Redirect href="/(app)/(employee)/tasks" />;
}
