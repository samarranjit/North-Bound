import { type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing, WebTabBarHeight, WideContentWidth } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';

export function PlannerFrame({ children }: { children: ReactNode }) {
  const safeAreaInsets = useSafeAreaInsets();
  const { isMobileWeb, isWide } = useBreakpoint();
  const theme = useTheme();

  const insets = {
    ...safeAreaInsets,
    top: 0,
    bottom: safeAreaInsets.bottom + BottomTabInset + Spacing.three,
  };
  const contentPlatformStyle = Platform.select({
    android: {
      paddingTop: Spacing.three,
      paddingLeft: insets.left,
      paddingRight: insets.right,
      paddingBottom: insets.bottom,
    },
    web: {
      paddingBottom: isMobileWeb ? WebTabBarHeight + Spacing.four : Spacing.four,
    },
  });

  return (
    <ScrollView
      style={[styles.scrollView, { backgroundColor: theme.background }]}
      contentInset={insets}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.contentContainer, contentPlatformStyle]}>
      <ThemedView style={[styles.container, isWide && styles.containerWide]}>
        <View style={[styles.body, isWide && { paddingHorizontal: Spacing.five }]}>{children}</View>
      </ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  container: {
    maxWidth: MaxContentWidth,
    flexGrow: 1,
    width: '100%',
  },
  containerWide: {
    maxWidth: WideContentWidth,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  gridCell: {
    minWidth: 0,
  },
  body: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  refresh: {
    alignSelf: 'flex-end',
    paddingVertical: Spacing.half,
    paddingHorizontal: Spacing.two,
  },
});

/** A small right-aligned "Refresh" link, so it costs one short line instead of a full button. */
export function RefreshButton({
  busy,
  label,
  onPress,
}: {
  busy: boolean;
  label: string;
  onPress: () => void;
}) {
  const colors = useJourneyColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.refresh, (pressed || busy) && { opacity: 0.6 }]}>
      <ThemedText type="smallBold" style={{ color: colors.accent }}>
        {busy ? 'Finding…' : 'Refresh'}
      </ThemedText>
    </Pressable>
  );
}

/**
 * The list of cards. One column on phones; on tablets and desktops the cards sit side by side, two
 * columns, or three when the window is wide enough.
 */
export function PlannerGrid({ children }: { children: ReactNode[] }) {
  const { isWide, contentWidth } = useBreakpoint();

  if (!isWide) {
    return <>{children}</>;
  }

  const columns = contentWidth >= 1100 ? 3 : 2;
  const cell = { width: `${100 / columns - 1.5}%` } as const;

  return (
    <View style={styles.grid}>
      {children.map((child, index) => (
        <View key={index} style={[styles.gridCell, cell]}>
          {child}
        </View>
      ))}
    </View>
  );
}
