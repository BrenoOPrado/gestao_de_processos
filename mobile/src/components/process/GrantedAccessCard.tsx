import React, { type ComponentProps, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { useAppTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface GrantedAccessAction {
  key: string;
  label: string;
  icon: IconName;
  variant: 'primary' | 'secondary' | 'chip';
  onPress?: () => void;
}

interface GrantedAccessCardProps {
  title: string;
  hint?: string | null;
  emptyHint?: string | null;
  actions: GrantedAccessAction[];
  children?: ReactNode;
}

export function GrantedAccessCard({
  title,
  hint,
  emptyHint,
  actions,
  children,
}: GrantedAccessCardProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.managerProcessesStyles;
  const hasActions = actions.length > 0;

  return (
    <Card style={styles.grantedCard}>
      <Text style={styles.grantedTitle}>{title}</Text>
      {hasActions ? (
        <View style={styles.grantedRow}>
          {actions.map((action) =>
            action.onPress ? (
              <Pressable
                key={action.key}
                onPress={action.onPress}
                style={action.variant === 'primary' ? styles.createCta : styles.secondaryAction}
              >
                <MaterialCommunityIcons
                  name={action.icon}
                  size={action.variant === 'primary' ? 16 : 14}
                  color={action.variant === 'primary' ? colors.onIndigo : colors.indigo}
                />
                <Text style={action.variant === 'primary' ? styles.createCtaText : styles.secondaryActionText}>
                  {action.label}
                </Text>
              </Pressable>
            ) : (
              <View key={action.key} style={styles.grantedChip}>
                <MaterialCommunityIcons name={action.icon} size={14} color={colors.indigo} />
                <Text style={styles.grantedChipText}>{action.label}</Text>
              </View>
            ),
          )}
        </View>
      ) : emptyHint ? (
        <Text style={styles.grantedHint}>{emptyHint}</Text>
      ) : null}
      {hint ? <Text style={styles.grantedHint}>{hint}</Text> : null}
      {children}
    </Card>
  );
}
