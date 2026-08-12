import React, { ReactNode } from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { colors, radius } from '@/config/theme';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  borderColor?: string;
}

export function Card({ children, style, borderColor = colors.midGray }: CardProps) {
  return (
    <View style={[styles.card, { borderColor }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 14,
  },
});
