import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '@/theme';
import { contrastText } from '@/config/theme';

interface AvatarProps {
  name: string;
  colorIndex?: number;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = { sm: 28, md: 36, lg: 48 };

function AvatarComponent({ name, colorIndex = 0, size = 'md' }: AvatarProps) {
  const { styles, avatarColors } = useAppTheme();
  const dimension = SIZES[size];
  const backgroundColor = avatarColors[colorIndex % avatarColors.length];
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View
      style={[
        styles.avatarStyles.container,
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          backgroundColor,
        },
      ]}
    >
      <Text style={[styles.avatarStyles.text, { fontSize: dimension * 0.35, color: contrastText(backgroundColor) }]}>{initials}</Text>
    </View>
  );
}

export const Avatar = memo(AvatarComponent);
