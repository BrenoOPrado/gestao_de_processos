import React from 'react';
import { Pressable, ScrollView, Text, type ViewStyle } from 'react-native';
import { colors } from '@/config/theme';
import { managerProcessesStyles as styles } from '@/config/styles';

export interface FilterChipOption<T extends string> {
  key: T;
  label: string;
  color?: string;
}

interface FilterChipRowProps<T extends string> {
  options: ReadonlyArray<FilterChipOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** When set, the active chip uses the option color (or indigo). */
  colorActive?: boolean;
}

export function FilterChipRow<T extends string>({
  options,
  value,
  onChange,
  colorActive = false,
}: FilterChipRowProps<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {options.map((option) => {
        const active = value === option.key;
        const accent = option.color ?? colors.indigo;
        const activeStyle: ViewStyle | undefined = active
          ? colorActive
            ? { backgroundColor: accent, borderColor: accent }
            : styles.chipScheduleActive
          : undefined;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={[styles.chip, activeStyle]}
          >
            <Text style={[styles.chipText, active && { color: colors.white }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
