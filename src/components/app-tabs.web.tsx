import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { SymbolView } from 'expo-symbols';
import { Pressable, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { APP_NAME } from '@/constants/app';
import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useColorScheme } from '@/hooks/use-color-scheme';

const TAB_ICONS = {
  home: { ios: 'map', web: 'map' },
  profile: { ios: 'person', web: 'person' },
  planner: { ios: 'calendar', web: 'calendar_month' },
} as const;

type TabIconName = (typeof TAB_ICONS)[keyof typeof TAB_ICONS];

export default function AppTabs() {
  const { mode, railWidth } = useBreakpoint();
  const wide = mode !== 'phone';
  const iconOnly = mode !== 'desktop';

  return (
    <Tabs>
      <TabSlot style={[styles.slot, wide && { paddingLeft: railWidth }]} />
      <TabList asChild>
        <CustomTabList placement={wide ? 'side' : 'bottom'} railWidth={railWidth} showLabels={!iconOnly}>
          <TabTrigger name="home" href="/" asChild>
            <TabButton icon={TAB_ICONS.home} iconOnly={iconOnly} stacked={wide}>
              Home
            </TabButton>
          </TabTrigger>
          <TabTrigger name="weekly-planner" href="/weekly-planner" asChild>
            <TabButton icon={TAB_ICONS.planner} iconOnly={iconOnly} stacked={wide}>
              Weekly Planner
            </TabButton>
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon={TAB_ICONS.profile} iconOnly={iconOnly} stacked={wide}>
              Profile
            </TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({
  children,
  isFocused,
  icon,
  iconOnly = false,
  stacked = false,
  ...props
}: TabTriggerSlotProps & { icon: TabIconName; iconOnly?: boolean; stacked?: boolean }) {
  const scheme = useColorScheme();
  const colors = Colors[scheme];
  const label = typeof children === 'string' ? children : undefined;

  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [stacked && styles.railButton, pressed && styles.pressed]}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={[
          styles.tabButtonView,
          iconOnly && styles.tabButtonIconOnly,
          stacked && styles.railButtonView,
          stacked && iconOnly && styles.railButtonIconOnly,
        ]}>
        <SymbolView
          name={icon}
          size={18}
          tintColor={isFocused ? colors.text : colors.textSecondary}
        />
        {iconOnly ? null : (
          <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
            {children}
          </ThemedText>
        )}
      </ThemedView>
    </Pressable>
  );
}

type CustomTabListProps = TabListProps & {
  placement: 'side' | 'bottom';
  railWidth?: number;
  showLabels?: boolean;
};

export function CustomTabList({ placement, railWidth = 0, showLabels = false, ...props }: CustomTabListProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme];
  const insets = useSafeAreaInsets();

  if (placement === 'side') {
    return (
      <View
        {...props}
        style={[
          styles.rail,
          { width: railWidth, backgroundColor: colors.backgroundElement, borderRightColor: colors.backgroundSelected },
        ]}>
        <View style={[styles.railBrand, !showLabels && styles.railBrandCompact]}>
          <ThemedText type="smallBold" style={styles.railBrandText}>
            {showLabels ? APP_NAME : APP_NAME.split(' ').map((word) => word[0]).join('')}
          </ThemedText>
        </View>
        <View style={styles.railList}>{props.children}</View>
      </View>
    );
  }

  return (
    <View
      {...props}
      style={[
        styles.tabListContainer,
        styles.tabListBottom,
        { paddingBottom: Math.max(insets.bottom, Spacing.two) },
      ]}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        {props.children}
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    flex: 1,
  },
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    zIndex: 10,
  },
  rail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.four,
    paddingHorizontal: Spacing.two,
    gap: Spacing.four,
  },
  railBrand: {
    paddingHorizontal: Spacing.two,
  },
  railBrandCompact: {
    alignItems: 'center',
    paddingHorizontal: 0,
  },
  railBrandText: {
    fontSize: 18,
    letterSpacing: 0.3,
  },
  railList: {
    gap: Spacing.one,
  },
  railButton: {
    alignSelf: 'stretch',
  },
  railButtonView: {
    paddingVertical: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  railButtonIconOnly: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  tabListBottom: {
    bottom: 0,
    left: 0,
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    gap: Spacing.one,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  tabButtonIconOnly: {
    paddingHorizontal: Spacing.three,
  },
});
