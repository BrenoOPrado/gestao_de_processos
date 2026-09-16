import 'react-native-gesture-handler';
import React from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppThemeProvider, useAppTheme } from '@/theme';
import { AppLocaleProvider } from '@/i18n';
import { OfflineProvider } from '@/offline/OfflineProvider';

function ThemedRootStack() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: { backgroundColor: colors.canvas },
      }}
    />
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppLocaleProvider>
        <AppThemeProvider>
          <OfflineProvider>
            <ThemedRootStack />
          </OfflineProvider>
        </AppThemeProvider>
      </AppLocaleProvider>
    </SafeAreaProvider>
  );
}
