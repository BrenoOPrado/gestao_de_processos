import React, { useMemo } from 'react';
import { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useTabBarLabelStyle, useTabBarStyle } from '@/hooks/useTabBarStyle';
import { useI18n } from '@/i18n';

type TabIconProps = { color: ColorValue; size: number };

function DashboardTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="view-dashboard-outline" size={size} color={color} />;
}

function WorkloadTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="chart-timeline-variant" size={size} color={color} />;
}

function ProcessesTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="layers-triple-outline" size={size} color={color} />;
}

function TeamTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="account-group-outline" size={size} color={color} />;
}

function FeedbackTabIcon({ color, size }: TabIconProps) {
  return <MaterialCommunityIcons name="star-outline" size={size} color={color} />;
}

export default function ManagerLayout() {
  const { colors } = useAppTheme();
  const tabBarStyle = useTabBarStyle();
  const tabBarLabelStyle = useTabBarLabelStyle();
  const { t } = useI18n();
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
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('tabs.dashboard'),
          tabBarIcon: DashboardTabIcon,
        }}
      />
      <Tabs.Screen
        name="workload"
        options={{
          title: t('tabs.workload'),
          tabBarIcon: WorkloadTabIcon,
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
        name="team"
        options={{
          title: t('tabs.team'),
          tabBarIcon: TeamTabIcon,
        }}
      />
      <Tabs.Screen
        name="feedback"
        options={{
          title: t('tabs.feedback'),
          tabBarIcon: FeedbackTabIcon,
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
