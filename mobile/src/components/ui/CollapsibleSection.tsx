import React, { type ComponentProps, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '@/config/theme';
import { managerProcessesStyles as styles } from '@/config/styles';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface CollapsibleSectionProps {
  title: string;
  hint: string;
  icon: IconName;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  hint,
  icon,
  open,
  onToggle,
  children,
}: CollapsibleSectionProps) {
  return (
    <View style={styles.listSection}>
      <Pressable onPress={onToggle} style={styles.listToggle}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.indigo} />
        <View style={styles.listToggleCopy}>
          <Text style={styles.listToggleTitle}>{title}</Text>
          <Text style={styles.listToggleHint}>{hint}</Text>
        </View>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.muted}
        />
      </Pressable>
      {open ? children : null}
    </View>
  );
}
