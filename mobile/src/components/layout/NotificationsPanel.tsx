import React, { memo, useMemo } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppNotification } from '@/types';
import { useNotificationStore, useProcessesStore } from '@/stores';
import { useAppTheme } from '@/theme';
import { useI18n, translateNotification } from '@/i18n';
import { washColor } from '@/config/theme';
import { respondProxyConsent } from '@/services/processes.service';
import { useOffline } from '@/offline/OfflineProvider';

interface NotificationsPanelProps {
  visible: boolean;
  onClose: () => void;
}

const NOTIFICATION_ICON_NAMES: Record<AppNotification['type'], keyof typeof MaterialCommunityIcons.glyphMap> = {
  conflict: 'alert-outline',
  overload: 'lock-outline',
  success: 'check-circle-outline',
  info: 'bell-outline',
  validation: 'clipboard-check-outline',
  step_issue: 'alert-circle-outline',
  deletion: 'delete-clock-outline',
  feedback: 'star-outline',
  management_review: 'account-star-outline',
  comment: 'comment-outline',
  proxy_completion: 'account-check-outline',
  effort_variance: 'percent-outline',
};

function NotificationsPanelComponent({ visible, onClose }: NotificationsPanelProps) {
  const { colors, styles: allStyles, isDark } = useAppTheme();
  const styles = allStyles.notificationsPanelStyles;
  const icons = useMemo(
    () => ({
      conflict: { name: NOTIFICATION_ICON_NAMES.conflict, color: colors.gold },
      overload: { name: NOTIFICATION_ICON_NAMES.overload, color: colors.red },
      success: { name: NOTIFICATION_ICON_NAMES.success, color: colors.green },
      info: { name: NOTIFICATION_ICON_NAMES.info, color: colors.indigo },
      validation: { name: NOTIFICATION_ICON_NAMES.validation, color: colors.indigo },
      step_issue: { name: NOTIFICATION_ICON_NAMES.step_issue, color: colors.gold },
      deletion: { name: NOTIFICATION_ICON_NAMES.deletion, color: colors.red },
      feedback: { name: NOTIFICATION_ICON_NAMES.feedback, color: colors.gold },
      management_review: { name: NOTIFICATION_ICON_NAMES.management_review, color: colors.gold },
      comment: { name: NOTIFICATION_ICON_NAMES.comment, color: colors.indigo },
      proxy_completion: { name: NOTIFICATION_ICON_NAMES.proxy_completion, color: colors.gold },
      effort_variance: { name: NOTIFICATION_ICON_NAMES.effort_variance, color: colors.gold },
    }),
    [colors.gold, colors.red, colors.green, colors.indigo],
  );
  const notifications = useNotificationStore((state) => state.notifications);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const markAllRead = useNotificationStore((state) => state.markAllRead);
  const dismiss = useNotificationStore((state) => state.dismiss);
  const dismissAll = useNotificationStore((state) => state.dismissAll);
  const refresh = useNotificationStore((state) => state.refresh);
  const syncProcesses = useProcessesStore((state) => state.syncFromMock);
  const { t } = useI18n();
  const { offline } = useOffline();

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>{t('account.notifications')}</Text>
          {unreadCount > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        <View style={styles.headerActions}>
          {unreadCount > 0 && (
            <Pressable onPress={() => void markAllRead()}>
              <Text style={styles.markRead}>{t('notifications.markRead')}</Text>
            </Pressable>
          )}
          {notifications.length > 0 && (
            <Pressable onPress={() => void dismissAll()}>
              <Text style={styles.clearAll}>{t('notifications.clearAll')}</Text>
            </Pressable>
          )}
          <Pressable onPress={onClose}>
            <MaterialCommunityIcons name="close" size={20} color={colors.darkGray} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {notifications.length === 0 && (
          <Text style={styles.emptyText}>{t('notifications.empty')}</Text>
        )}
        {notifications.map((notification, index) => {
          const icon = icons[notification.type] ?? icons.info;
          const iconColor = notification.read ? colors.muted : icon.color;
          const copy = translateNotification(t, notification);
          return (
            <View
              key={`${notification.id}-${index}`}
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
                  {copy.title}
                </Text>
                <Text style={[styles.itemBody, notification.read && styles.itemBodyRead]}>
                  {copy.body}
                </Text>
                {notification.type === 'proxy_completion' && notification.metadata?.consentId && !offline ? (
                  <View style={styles.headerActions}>
                    <Pressable
                      onPress={() => {
                        void respondProxyConsent(notification.metadata!.consentId, 'agreed')
                          .then(() => {
                            syncProcesses();
                            return refresh();
                          })
                          .catch(() => undefined);
                      }}
                    >
                      <Text style={styles.markRead}>{t('common.agree')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        void respondProxyConsent(notification.metadata!.consentId, 'disagreed')
                          .then(() => {
                            syncProcesses();
                            return refresh();
                          })
                          .catch(() => undefined);
                      }}
                    >
                      <Text style={styles.clearAll}>{t('common.disagree')}</Text>
                    </Pressable>
                  </View>
                ) : null}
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

export const NotificationsPanel = memo(NotificationsPanelComponent);
