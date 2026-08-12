import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { categoryColors, colors } from '@/config/theme';
import { CATEGORY_LABELS, TaskCategory } from '@/types';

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

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
  },
});
