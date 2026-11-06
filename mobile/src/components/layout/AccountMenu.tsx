import React, { memo } from 'react';
import { Alert, View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useAuthStore, useIsManager } from '@/stores';
import { useI18n } from '@/i18n';
import { profileHref, settingsHref } from '@/navigation/safe-back';

interface AccountMenuProps {
  visible: boolean;
  onClose: () => void;
}

function AccountMenuComponent({ visible, onClose }: AccountMenuProps) {
  const logout = useAuthStore((state) => state.logout);
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.accountMenuStyles;
  const { t } = useI18n();

  if (!visible) return null;

  const goToProfile = () => {
    onClose();
    router.navigate(profileHref(isManager));
  };

  const goToSettings = () => {
    onClose();
    router.push(settingsHref(isManager));
  };

  const handleLogout = () => {
    Alert.alert(t('account.logoutTitle'), t('account.logoutBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('account.logout'),
        style: 'destructive',
        onPress: () => {
          onClose();
          void logout();
        },
      },
    ]);
  };

  return (
    <View style={ui.overlay} pointerEvents="box-none">
      <Pressable style={ui.backdrop} onPress={onClose} accessibilityLabel={t('account.closeMenu')} />
      <View style={ui.menu}>
        <Pressable
          onPress={goToProfile}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="account-outline" size={18} color={colors.nearBlack} />
          <Text style={ui.itemLabel}>{t('account.profile')}</Text>
        </Pressable>
        <Pressable
          onPress={goToSettings}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="cog-outline" size={18} color={colors.nearBlack} />
          <Text style={ui.itemLabel}>{t('account.settings')}</Text>
        </Pressable>
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="logout" size={18} color={colors.red} />
          <Text style={[ui.itemLabel, ui.itemDanger]}>{t('account.logout')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const AccountMenu = memo(AccountMenuComponent);
