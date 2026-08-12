import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing } from '@/config/theme';
import { AppNotification } from '@/types';
import { useNotificationStore } from '@/stores';

interface NotificationsPanelProps {
  visible: boolean;
  onClose: () => void;
}

const ICONS: Record<AppNotification['type'], { name: keyof typeof MaterialCommunityIcons.glyphMap; color: string }> = {
  conflict: { name: 'alert-outline', color: colors.gold },
  overload: { name: 'lock-outline', color: colors.red },
  success: { name: 'check-circle-outline', color: colors.green },
  info: { name: 'bell-outline', color: colors.indigo },
  validation: { name: 'clipboard-check-outline', color: colors.indigo },
  step_issue: { name: 'alert-circle-outline', color: colors.gold },
};

export function NotificationsPanel({ visible, onClose }: NotificationsPanelProps) {
  const { notifications, unreadCount, markAllRead } = useNotificationStore();

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Notificações</Text>
          {unreadCount > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        <View style={styles.headerActions}>
          {unreadCount > 0 && (
            <Pressable onPress={markAllRead}>
              <Text style={styles.markRead}>Marcar lidas</Text>
            </Pressable>
          )}
          <Pressable onPress={onClose}>
            <MaterialCommunityIcons name="close" size={20} color={colors.darkGray} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {notifications.map((notification) => {
          const icon = ICONS[notification.type];
          return (
            <View
              key={notification.id}
              style={[
                styles.item,
                { borderColor: notification.read ? colors.midGray : `${icon.color}66`, opacity: notification.read ? 0.7 : 1 },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: `${icon.color}18` }]}>
                <MaterialCommunityIcons name={icon.name} size={16} color={icon.color} />
              </View>
              <View style={styles.content}>
                <Text style={styles.itemTitle}>{notification.title}</Text>
                <Text style={styles.itemBody}>{notification.body}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.lightGray,
    zIndex: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.midGray,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', color: colors.nearBlack },
  countBadge: {
    backgroundColor: colors.red,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countText: { color: colors.white, fontSize: 11, fontWeight: '700' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  markRead: { color: colors.indigo, fontSize: 12, fontWeight: '600' },
  list: { padding: spacing.lg, gap: 10 },
  item: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flex: 1 },
  itemTitle: { fontSize: 13, fontWeight: '600', color: colors.nearBlack },
  itemBody: { fontSize: 12, color: colors.darkGray, marginTop: 4, lineHeight: 18 },
});
