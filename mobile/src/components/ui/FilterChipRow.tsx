import React, { memo } from 'react';
import { Pressable, ScrollView, Text, type ViewStyle } from 'react-native';
import { washColor } from '@/config/theme';
import { useAppTheme } from '@/theme';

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

function FilterChipRowComponent<T extends string>({
  options,
  value,
  onChange,
  colorActive = false,
}: FilterChipRowProps<T>) {
  const { colors, styles, isDark } = useAppTheme();
  const ui = styles.managerProcessesStyles;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.filters}>
      {options.map((option) => {
        const active = value === option.key;
        const accent = colorActive ? option.color ?? colors.indigo : colors.indigo;
        const activeStyle: ViewStyle | undefined = active
          ? { backgroundColor: washColor(accent, '18', isDark), borderColor: accent }
          : undefined;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              ui.chip,
              activeStyle,
              pressed && !active && { backgroundColor: colors.surfaceHover },
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[ui.chipText, active && { color: accent }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const FilterChipRow = memo(FilterChipRowComponent) as typeof FilterChipRowComponent;

