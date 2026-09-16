import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { TaskCategory } from '@/types';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { hexToRgba } from '@/config/theme';

interface CategoryTagProps {
  category: TaskCategory;
}

function CategoryTagComponent({ category }: CategoryTagProps) {
  const { styles, categoryColors, isDark } = useAppTheme();
  const { t } = useI18n();
  const color = categoryColors[category];
  const label = t(`domain.category.${category}`);

  return (
    <View style={[styles.categoryTagStyles.tag, { backgroundColor: hexToRgba(color, isDark ? 0.28 : 0.09), borderColor: hexToRgba(color, isDark ? 0.55 : 0.4) }]}>
      <Text style={[styles.categoryTagStyles.text, { color }]}>{label}</Text>
    </View>
  );
}

export const CategoryTag = memo(CategoryTagComponent);
