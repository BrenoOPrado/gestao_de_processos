import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppNotification } from '@/types';
import { useNotificationStore } from '@/stores';
import { useAppTheme } from '@/theme';
import { washColor } from '@/config/theme';

interface NotificationsPanelProps {
  visible: boolean;
  onClose: () => void;
}

export function NotificationsPanel({ visible, onClose }: NotificationsPanelProps) {
  const { colors, styles: allStyles, isDark } = useAppTheme();
  const styles = allStyles.notificationsPanelStyles;
  const ICONS: Record<AppNotification['type'], { name: keyof typeof MaterialCommunityIcons.glyphMap; color: string }> = {
    conflict: { name: 'alert-outline', color: colors.gold },
    overload: { name: 'lock-outline', color: colors.red },
    success: { name: 'check-circle-outline', color: colors.green },
    info: { name: 'bell-outline', color: colors.indigo },
    validation: { name: 'clipboard-check-outline', color: colors.indigo },
    step_issue: { name: 'alert-circle-outline', color: colors.gold },
    deletion: { name: 'delete-clock-outline', color: colors.red },
    feedback: { name: 'star-outline', color: colors.gold },
    management_review: { name: 'account-star-outline', color: colors.gold },
  };
  const { notifications, unreadCount, markAllRead, dismiss, dismissAll } = useNotificationStore();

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
            <Pressable onPress={() => void markAllRead()}>
              <Text style={styles.markRead}>Marcar lidas</Text>
            </Pressable>
          )}
          {notifications.length > 0 && (
            <Pressable onPress={() => void dismissAll()}>
              <Text style={styles.clearAll}>Limpar todas</Text>
            </Pressable>
          )}
          <Pressable onPress={onClose}>
            <MaterialCommunityIcons name="close" size={20} color={colors.darkGray} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {notifications.length === 0 && (
          <Text style={styles.emptyText}>Nenhuma notificação no momento.</Text>
        )}
        {notifications.map((notification) => {
          const icon = ICONS[notification.type] ?? ICONS.info;
          const iconColor = notification.read ? colors.muted : icon.color;
          return (
            <View
              key={notification.id}
              style={[
                styles.item,
                notification.read ? styles.itemRead : { borderColor: washColor(icon.color, '66', isDark) },
              ]}
            >
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: notification.read ? washColor(colors.muted, '14', isDark) : washColor(icon.color, '18', isDark) },
                ]}
              >
                <MaterialCommunityIcons name={icon.name} size={16} color={iconColor} />
              </View>
              <View style={styles.content}>
                <Text style={[styles.itemTitle, notification.read && styles.itemTitleRead]}>
                  {notification.title}
                </Text>
                <Text style={[styles.itemBody, notification.read && styles.itemBodyRead]}>
                  {notification.body}
                </Text>
              </View>
              <Pressable
                onPress={() => void dismiss(notification.id)}
                style={styles.dismissButton}
                hitSlop={8}
              >
                <MaterialCommunityIcons name="close" size={16} color={colors.muted} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
