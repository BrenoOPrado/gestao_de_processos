import React from 'react';
import { View, Text } from 'react-native';
import { getCapacityColor } from '@/config/theme';
import { capacityBarStyles as styles } from '@/config/styles';

interface CapacityBarProps {
  percentage: number;
  compact?: boolean;
  label?: string;
}

export function CapacityBar({ percentage, compact = false, label = 'Capacidade utilizada' }: CapacityBarProps) {
  const barColor = getCapacityColor(percentage);

  return (
    <View style={styles.wrapper}>
      {!compact && (
        <View style={styles.header}>
          <Text style={styles.label}>{label}</Text>
          <Text style={[styles.value, { color: barColor }]}>{percentage}%</Text>
        </View>
      )}
      <View style={styles.track}>
        <View
          style={[styles.fill, { width: `${Math.min(percentage, 100)}%`, backgroundColor: barColor }]}
        />
      </View>
      {compact && (
        <View style={styles.compactFooter}>
          <Text style={styles.compactLabel}>cap.</Text>
          <Text style={[styles.compactValue, { color: barColor }]}>{percentage}%</Text>
        </View>
      )}
    </View>
  );
}
