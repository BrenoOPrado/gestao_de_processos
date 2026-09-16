import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';

interface CapacityBarProps {
  percentage: number;
  compact?: boolean;
  label?: string;
}

function CapacityBarComponent({ percentage, compact = false, label }: CapacityBarProps) {
  const { styles, getCapacityColor } = useAppTheme();
  const { t } = useI18n();
  const barColor = getCapacityColor(percentage);
  const ui = styles.capacityBarStyles;
  const resolvedLabel = label ?? t('effort.used');

  return (
    <View style={ui.wrapper}>
      {!compact && (
        <View style={ui.header}>
          <Text style={ui.label}>{resolvedLabel}</Text>
          <Text style={[ui.value, { color: barColor }]}>{percentage}%</Text>
        </View>
      )}
      <View style={ui.track}>
        <View
          style={[ui.fill, { width: `${Math.min(percentage, 100)}%`, backgroundColor: barColor }]}
        />
      </View>
      {compact && (
        <View style={ui.compactFooter}>
          <Text style={ui.compactLabel}>{t('effort.compact')}</Text>
          <Text style={[ui.compactValue, { color: barColor }]}>{percentage}%</Text>
        </View>
      )}
    </View>
  );
}

export const CapacityBar = memo(CapacityBarComponent);
