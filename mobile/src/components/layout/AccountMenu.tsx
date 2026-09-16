import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';
import { useAuthStore, useIsManager } from '@/stores';

interface AccountMenuProps {
  visible: boolean;
  onClose: () => void;
}

export function AccountMenu({ visible, onClose }: AccountMenuProps) {
  const logout = useAuthStore((state) => state.logout);
  const isManager = useIsManager();
  const { colors, styles } = useAppTheme();
  const ui = styles.accountMenuStyles;

  if (!visible) return null;

  const goToProfile = () => {
    onClose();
    router.navigate(isManager ? '/(app)/(manager)/profile' : '/(app)/(employee)/profile');
  };

  const goToSettings = () => {
    onClose();
    router.navigate(isManager ? '/(app)/settings/manager' : '/(app)/settings/employee');
  };

  const handleLogout = () => {
    onClose();
    void logout();
  };

  return (
    <View style={ui.overlay} pointerEvents="box-none">
      <Pressable style={ui.backdrop} onPress={onClose} accessibilityLabel="Fechar menu" />
      <View style={ui.menu}>
        <Pressable
          onPress={goToProfile}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="account-outline" size={18} color={colors.nearBlack} />
          <Text style={ui.itemLabel}>Perfil</Text>
        </Pressable>
        <Pressable
          onPress={goToSettings}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="cog-outline" size={18} color={colors.nearBlack} />
          <Text style={ui.itemLabel}>Configurações</Text>
        </Pressable>
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [ui.item, pressed && ui.itemPressed]}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="logout" size={18} color={colors.red} />
          <Text style={[ui.itemLabel, ui.itemDanger]}>Sair</Text>
        </Pressable>
      </View>
    </View>
  );
}
