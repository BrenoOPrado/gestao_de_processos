import React, { ReactNode } from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';
import { useAppTheme } from '@/theme';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  borderColor?: string;
}

export function Card({ children, style, borderColor }: CardProps) {
  const { colors, styles } = useAppTheme();
  return (
    <View style={[styles.cardStyles.card, { borderColor: borderColor ?? colors.border }, style]}>
      {children}
    </View>
  );
}
