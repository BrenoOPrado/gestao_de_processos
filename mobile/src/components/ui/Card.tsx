import React, { ReactNode } from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';
import { colors } from '@/config/theme';
import { cardStyles as styles } from '@/config/styles';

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
