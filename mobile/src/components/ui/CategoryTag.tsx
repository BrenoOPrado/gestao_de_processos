import React from 'react';
import { View, Text } from 'react-native';
import { categoryColors } from '@/config/theme';
import { CATEGORY_LABELS, TaskCategory } from '@/types';
import { categoryTagStyles as styles } from '@/config/styles';

interface CategoryTagProps {
  category: TaskCategory;
}

export function CategoryTag({ category }: CategoryTagProps) {
  const color = categoryColors[category];
  const label = CATEGORY_LABELS[category];

  return (
    <View style={[styles.tag, { backgroundColor: `${color}18`, borderColor: `${color}66` }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}
