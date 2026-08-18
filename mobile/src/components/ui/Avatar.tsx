import React from 'react';
import { View, Text } from 'react-native';
import { avatarColors } from '@/config/theme';
import { avatarStyles as styles } from '@/config/styles';

interface AvatarProps {
  name: string;
  colorIndex?: number;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 28, md: 36, lg: 48 };

export function Avatar({ name, colorIndex = 0, size = 'md' }: AvatarProps) {
  const dimension = SIZES[size];
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View
      style={[
        styles.container,
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          backgroundColor: avatarColors[colorIndex % avatarColors.length],
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: dimension * 0.35 }]}>{initials}</Text>
    </View>
  );
}
