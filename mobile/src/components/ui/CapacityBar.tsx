import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, getCapacityColor } from '@/config/theme';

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
        <View style={[styles.fill, { width: `${Math.min(percentage, 100)}%`, backgroundColor: barColor }]} />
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

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  label: { fontSize: 12, color: colors.darkGray },
  value: { fontSize: 12, fontWeight: '600' },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.midGray,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 999 },
  compactFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  compactLabel: { fontSize: 8, color: colors.darkGray },
  compactValue: { fontSize: 8, fontWeight: '600' },
});
