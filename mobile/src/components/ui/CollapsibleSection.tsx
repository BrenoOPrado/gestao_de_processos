import React, { memo, type ComponentProps, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface CollapsibleSectionProps {
  title: string;
  hint: string;
  icon: IconName;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function CollapsibleSectionComponent({
  title,
  hint,
  icon,
  open,
  onToggle,
  children,
}: CollapsibleSectionProps) {
  const { colors, styles } = useAppTheme();
  const ui = styles.managerProcessesStyles;
  return (
    <View style={ui.listSection}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [ui.listToggle, pressed && ui.listTogglePressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <MaterialCommunityIcons name={icon} size={18} color={colors.indigo} />
        <View style={ui.listToggleCopy}>
          <Text style={ui.listToggleTitle}>{title}</Text>
          <Text style={ui.listToggleHint}>{hint}</Text>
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

export const CollapsibleSection = memo(CollapsibleSectionComponent);
