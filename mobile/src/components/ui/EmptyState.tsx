import React, { type ComponentProps, type ReactNode } from 'react';
import { Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { useAppTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}

export function EmptyState({ icon = 'layers-off-outline', title, text, children }: EmptyStateProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.managerProcessesStyles;
  return (
    <Card style={ui.emptyCard}>
      <MaterialCommunityIcons name={icon} size={32} color={colors.muted} />
      <Text style={ui.emptyTitle}>{title}</Text>
      <Text style={ui.emptyText}>{text}</Text>
      {children}
    </Card>
  );
}
