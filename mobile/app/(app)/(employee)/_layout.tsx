import React, { useCallback, useEffect } from 'react';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore, useCurrentUser } from '@/stores';
import { canManageOwnProcesses } from '@/types';
import { useAppTheme } from '@/theme';
import { useTabBarLabelStyle, useTabBarStyle } from '@/hooks/useTabBarStyle';

export default function EmployeeLayout() {
  const { colors } = useAppTheme();
  const tabBarStyle = useTabBarStyle();
  const tabBarLabelStyle = useTabBarLabelStyle();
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
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarStyle,
        tabBarLabelStyle,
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
          href: null,
          title: 'Perfil',
        }}
      />
    </Tabs>
  );
}
