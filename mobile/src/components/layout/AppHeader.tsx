import React from 'react';
import { View, Text, Image, Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/config/theme';
import { useNotificationStore } from '@/stores';
import { appHeaderStyles as styles } from '@/config/styles';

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