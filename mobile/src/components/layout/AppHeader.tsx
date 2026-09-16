import React from 'react';
import { View, Text, Image, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNotificationStore } from '@/stores';
import { useAppTheme } from '@/theme';

interface AppHeaderProps {
  onNotificationsPress: () => void;
  accountMenuOpen: boolean;
  onAccountPress: () => void;
}

export function AppHeader({ onNotificationsPress, accountMenuOpen, onAccountPress }: AppHeaderProps) {
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const { colors, styles } = useAppTheme();
  const ui = styles.appHeaderStyles;

  return (
    <View style={ui.container}>
      <View style={ui.brand}>
        <Image source={require('../../../assets/images/icon.png')} style={ui.logo} />
        <View>
          <Text style={ui.title}>ASCENDRA</Text>
          <Text style={ui.version}>v1.0.0</Text>
        </View>
      </View>

      <View style={ui.actions}>
        <Pressable
          style={({ pressed }) => [ui.bellButton, pressed && ui.bellButtonPressed]}
          onPress={onNotificationsPress}
          accessibilityLabel="Notificações"
          accessibilityRole="button"
        >
          <MaterialCommunityIcons
            name="bell-outline"
            size={18}
            color={unreadCount > 0 ? colors.gold : colors.darkGray}
          />
          {unreadCount > 0 && (
            <View style={ui.badge}>
              <Text style={ui.badgeText}>{unreadCount}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            ui.bellButton,
            accountMenuOpen && ui.actionButtonActive,
            pressed && !accountMenuOpen && ui.bellButtonPressed,
          ]}
          onPress={onAccountPress}
          accessibilityLabel="Conta"
          accessibilityRole="button"
          accessibilityState={{ expanded: accountMenuOpen }}
        >
          <MaterialCommunityIcons
            name="account-outline"
            size={18}
            color={accountMenuOpen ? colors.indigo : colors.darkGray}
          />
        </Pressable>
      </View>
    </View>
  );
}
