import React, { useCallback, useMemo } from 'react';
import { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuthStore, useCurrentUser } from '@/stores';
import { canManageOwnProcesses } from '@/types';
import { useAppTheme } from '@/theme';
import { useTabBarLabelStyle, useTabBarStyle } from '@/hooks/useTabBarStyle';
import { useI18n } from '@/i18n';

type TabIconProps = { color: ColorValue; size: number };

function TasksTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="clipboard-list-outline" size={size} color={color} />;
}

function ProcessesTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="layers-outline" size={size} color={color} />;
}

function ManageTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="folder-edit-outline" size={size} color={color} />;
}

export default function EmployeeLayout() {
  const { colors } = useAppTheme();
  const tabBarStyle = useTabBarStyle();
  const tabBarLabelStyle = useTabBarLabelStyle();
  const { t } = useI18n();
  const user = useCurrentUser();
  const refreshUser = useAuthStore((state) => state.refreshUser);
  const canManage = user ? canManageOwnProcesses(user) : false;

  const onTabPress = useCallback(() => {
    void refreshUser();
  }, [refreshUser]);

  const screenOptions = useMemo(
    () => ({
      headerShown: false as const,
      tabBarActiveTintColor: colors.indigo,
      tabBarInactiveTintColor: colors.muted,
      sceneStyle: { backgroundColor: colors.canvas },
      tabBarShowLabel: true,
      tabBarStyle,
      tabBarLabelStyle,
    }),
    [colors.indigo, colors.muted, colors.canvas, tabBarStyle, tabBarLabelStyle],
  );

  return (
    <Tabs
      screenListeners={{
        tabPress: onTabPress,
      }}
      screenOptions={screenOptions}
    >
      <Tabs.Screen
        name="tasks"
        options={{
          title: t('tabs.tasks'),
          tabBarIcon: TasksTabIcon,
        }}
      />
      <Tabs.Screen
        name="processes"
        options={{
          title: t('tabs.processes'),
          tabBarIcon: ProcessesTabIcon,
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          href: canManage ? undefined : null,
          title: t('tabs.manage'),
          tabBarIcon: ManageTabIcon,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: null,
          title: t('tabs.profile'),
        }}
      />
    </Tabs>
  );
}
