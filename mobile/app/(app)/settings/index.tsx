import React from 'react';
import { Redirect } from 'expo-router';
import { useIsManager } from '@/stores';

export default function SettingsIndex() {
  const isManager = useIsManager();
  return <Redirect href={isManager ? '/(app)/settings/manager' : '/(app)/settings/employee'} />;
}
