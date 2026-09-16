import React from 'react';
import { View, Text } from 'react-native';
import { CATEGORY_LABELS, TaskCategory } from '@/types';
import { useAppTheme } from '@/theme';
import { hexToRgba } from '@/config/theme';

interface CategoryTagProps {
  category: TaskCategory;
}

export function CategoryTag({ category }: CategoryTagProps) {
  const { styles, categoryColors, isDark } = useAppTheme();
  const color = categoryColors[category];
  const label = CATEGORY_LABELS[category];

  return (
    <View style={[styles.categoryTagStyles.tag, { backgroundColor: hexToRgba(color, isDark ? 0.28 : 0.09), borderColor: hexToRgba(color, isDark ? 0.55 : 0.4) }]}>
      <Text style={[styles.categoryTagStyles.text, { color }]}>{label}</Text>
    </View>
  );
}
