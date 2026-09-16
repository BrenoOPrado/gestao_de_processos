import React, { memo, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme';
import { spacing } from '@/config/theme';
import { useI18n } from '@/i18n';
import { APP_LANGUAGE_PREFERENCES, AppLanguagePreference } from '@/types';

const LABELS: Record<AppLanguagePreference, 'language.system' | 'language.pt' | 'language.en'> = {
  system: 'language.system',
  pt: 'language.pt',
  en: 'language.en',
};

function LanguageBarComponent() {
  const insets = useSafeAreaInsets();
  const { colors, styles } = useAppTheme();
  const ui = styles.languageSwitcherStyles;
  const { t, preference, setPreference } = useI18n();
  const [open, setOpen] = useState(false);

  const clusterStyle = useMemo(
    () => [
      ui.cluster,
      {
        top: insets.top + spacing.sm,
        right: Math.max(insets.right, spacing.lg),
      },
    ],
    [ui.cluster, insets.top, insets.right],
  );

  const select = (option: AppLanguagePreference) => {
    setOpen(false);
    if (option === preference) return;
    void setPreference(option);
  };

  return (
    <>
      {open ? (
        <Pressable
          style={ui.backdrop}
          onPress={() => setOpen(false)}
          accessibilityLabel={t('common.close')}
        />
      ) : null}
      <View style={clusterStyle} pointerEvents="box-none">
        <Pressable
          onPress={() => setOpen((current) => !current)}
          style={({ pressed }) => [
            ui.button,
            open && ui.buttonOpen,
            pressed && !open && ui.buttonPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('language.accessibility')}
          accessibilityState={{ expanded: open }}
        >
          <MaterialCommunityIcons
            name="earth"
            size={20}
            color={open ? colors.indigo : colors.darkGray}
          />
        </Pressable>
        {open ? (
          <View style={ui.menu}>
            {APP_LANGUAGE_PREFERENCES.map((option) => {
              const active = preference === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => select(option)}
                  style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={t(LABELS[option])}
                >
                  <Text style={[ui.itemLabel, active && ui.itemLabelActive]}>{t(LABELS[option])}</Text>
                  {active ? <MaterialCommunityIcons name="check" size={18} color={colors.indigo} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </>
  );
}

export const LanguageBar = memo(LanguageBarComponent);
LanguageBar.displayName = 'LanguageBar';
