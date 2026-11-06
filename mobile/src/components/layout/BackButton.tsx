import React, { memo } from 'react';
import { Pressable, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';

interface BackButtonProps {
  onPress: () => void;
}

function BackButtonComponent({ onPress }: BackButtonProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const { t } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [ui.back, pressed && ui.backPressed]}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={12}
    >
      <MaterialCommunityIcons name="chevron-left" size={24} color={colors.nearBlack} />
      <Text style={ui.backLabel}>{t('common.back')}</Text>
    </Pressable>
  );
}

export const BackButton = memo(BackButtonComponent);
BackButton.displayName = 'BackButton';
