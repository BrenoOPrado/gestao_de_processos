import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme';

export function useTabBarStyle() {
  const { colors, fontScale } = useAppTheme();
  const insets = useSafeAreaInsets();
  return useMemo(() => {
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
  }, [colors.surfaceRaised, colors.border, fontScale, insets.bottom]);
}

export function useTabBarLabelStyle() {
  const { fontScale } = useAppTheme();
  return useMemo(
    () => ({ fontSize: Math.round(10 * fontScale * 10) / 10, fontWeight: '600' as const }),
    [fontScale],
  );
}
