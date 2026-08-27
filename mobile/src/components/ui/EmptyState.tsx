import React, { type ComponentProps, type ReactNode } from 'react';
import { Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/config/theme';
import { managerProcessesStyles as styles } from '@/config/styles';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  text: string;
  children?: ReactNode;
}

export function EmptyState({ icon = 'layers-off-outline', title, text, children }: EmptyStateProps) {
  return (
    <Card style={styles.emptyCard}>
      <MaterialCommunityIcons name={icon} size={32} color={colors.muted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
      {children}
    </Card>
  );
}
