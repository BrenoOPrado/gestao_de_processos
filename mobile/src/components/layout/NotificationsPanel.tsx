import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/config/theme';
import { AppNotification } from '@/types';
import { useNotificationStore } from '@/stores';
import { notificationsPanelStyles as styles } from '@/config/styles';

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