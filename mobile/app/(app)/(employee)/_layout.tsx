import React, { useCallback, useEffect } from 'react';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/config/theme';
import { useAuthStore, useCurrentUser } from '@/stores';
import { canManageOwnProcesses } from '@/types';

export default function EmployeeLayout() {
  const user = useCurrentUser();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const canManage = user ? canManageOwnProcesses(user) : false;

  useEffect(() => {
    void refreshUser();
    const timer = setInterval(() => {
      void refreshUser();
    }, 8000);
    return () => clearInterval(timer);
  }, [refreshUser]);

  const onTabPress = useCallback(() => {
    void refreshUser();
  }, [refreshUser]);

  return (
    <Tabs
      screenListeners={{
        tabPress: onTabPress,
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.white,
          borderTopColor: colors.midGray,
          height: 64,
          paddingBottom: 8,
          paddingTop: 4,
        },
      }}
    >
      <Tabs.Screen
        name="tasks"
        options={{
          title: 'Minhas Tarefas',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="clipboard-list-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="processes"
        options={{
          title: 'Processos',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="layers-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          href: canManage ? undefined : null,
          title: 'Gestão',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="folder-edit-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Perfil',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
