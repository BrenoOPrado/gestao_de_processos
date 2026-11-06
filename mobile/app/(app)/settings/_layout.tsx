import React from 'react';
import { Stack } from 'expo-router';
import { useAppTheme } from '@/theme';

export default function SettingsLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    />
  );
}
