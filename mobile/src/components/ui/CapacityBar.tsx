import React from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '@/theme';

interface CapacityBarProps {
  percentage: number;
  compact?: boolean;
  label?: string;
}

export function CapacityBar({ percentage, compact = false, label = 'Capacidade utilizada' }: CapacityBarProps) {
  const { styles, getCapacityColor } = useAppTheme();
  const barColor = getCapacityColor(percentage);
  const ui = styles.capacityBarStyles;

  return (
    <View style={ui.wrapper}>
      {!compact && (
        <View style={ui.header}>
          <Text style={ui.label}>{label}</Text>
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
          <Text style={ui.compactLabel}>cap.</Text>
          <Text style={[ui.compactValue, { color: barColor }]}>{percentage}%</Text>
        </View>
      )}
    </View>
  );
}
