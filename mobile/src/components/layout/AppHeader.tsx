import React from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing } from '@/config/theme';
import { useNotificationStore } from '@/stores';

interface AppHeaderProps {
  onNotificationsPress: () => void;
}

export function AppHeader({ onNotificationsPress }: AppHeaderProps) {
  const unreadCount = useNotificationStore((s) => s.unreadCount);

  return (
    <View style={styles.container}>
      <View style={styles.brand}>
        <Image source={require('../../../assets/images/icon.png')} style={styles.logo} />
        <View>
          <Text style={styles.title}>ASCENDRA</Text>
          <Text style={styles.version}>v1.0.0</Text>
        </View>
      </View>

      <Pressable style={styles.bellButton} onPress={onNotificationsPress}>
        <MaterialCommunityIcons
          name="bell-outline"
          size={18}
          color={unreadCount > 0 ? colors.gold : colors.darkGray}
        />
        {unreadCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.midGray,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.indigo,
    letterSpacing: 1,
  },
  version: {
    fontSize: 8,
    color: colors.muted,
    letterSpacing: 0.5,
  },
  bellButton: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: colors.lightGray,
    borderWidth: 1,
    borderColor: colors.midGray,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.white,
    fontSize: 8,
    fontWeight: '700',
  },
});
