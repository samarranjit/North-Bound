import { Slot } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlannerCategoryTabs } from '@/components/planner-category-tabs';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Fonts, MaxContentWidth, Spacing, WideContentWidth } from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';

export default function WeeklyPlannerLayout() {
  const { isWide } = useBreakpoint();

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top']} style={[styles.chrome, isWide && styles.chromeWide]}>
        <View style={styles.header}>
          <ThemedText type="subtitle" style={{ fontFamily: Fonts.serif }}>
            Weekly planner
          </ThemedText>
        </View>

        <PlannerCategoryTabs />
      </SafeAreaView>

      <Slot />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  chrome: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  chromeWide: {
    maxWidth: WideContentWidth,
    paddingHorizontal: Spacing.five,
  },
  header: {
    alignItems: 'center',
  },
});
