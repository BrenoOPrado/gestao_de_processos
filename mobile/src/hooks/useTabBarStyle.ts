import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme';

export function useTabBarStyle() {
  const { colors, fontScale } = useAppTheme();
  const insets = useSafeAreaInsets();
  const layout = 1 + (fontScale - 1) * 0.45;
  const paddingTop = Math.round(4 * layout);
  const paddingBottom = Math.round(8 * layout) + insets.bottom;
  return {
    backgroundColor: colors.surfaceRaised,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: Math.round(64 * layout) + insets.bottom,
    paddingBottom,
    paddingTop,
  };
}

export function useTabBarLabelStyle() {
  const { fontScale } = useAppTheme();
  return { fontSize: Math.round(10 * fontScale * 10) / 10, fontWeight: '600' as const };
}
