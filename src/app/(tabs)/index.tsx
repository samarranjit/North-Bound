import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { HomeSidePanel } from '@/components/home-side-panel';
import { RoadmapView } from '@/components/roadmap';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppButton } from '@/components/ui/app-button';
import {
  BottomTabInset,
  Fonts,
  MaxContentWidth,
  Spacing,
  WebTabBarHeight,
  WideContentWidth,
} from '@/constants/theme';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useRoadmap } from '@/hooks/use-roadmap';
import { useWeekPins } from '@/hooks/use-week-pins';
import { type Highlight } from '@/lib/roadmap-progress';
import { api } from '@convex/_generated/api';

/** After this long without the student scrolling, a layout change may still re-center the view. */
const USER_SCROLL_GRACE_MS = 1500;

export default function HomeScreen() {
  const colors = useJourneyColors();
  const { isMobileWeb, mode } = useBreakpoint();
  // Tablets get the side panel; desktops show just the road, centered.
  const showPanel = mode === 'tablet';
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useConvexAuth();
  const skip = isAuthenticated ? {} : 'skip';
  const user = useQuery(api.users.current, skip);
  const activity = useQuery(api.activity.list, skip);
  const internships = useQuery(api.internships.latest, skip);
  const events = useQuery(api.analyzer.latest, skip);
  const courses = useQuery(api.courses.latest, skip);
  const setCompleted = useMutation(api.activity.setCompleted);
  const setGoalDone = useMutation(api.roadmap.setGoalDone);
  const { roadmap, loading, busy, error, retry } = useRoadmap(user, isAuthenticated);

  // What the student set for this week. Internships are a goal for the whole term, not a weekly pin.
  const { pins: weekPins, pinSuggestions } = useWeekPins();
  const pins: Highlight[] = (weekPins ?? [])
    .filter((pin) => pin.kind !== 'internship')
    .map((pin) => ({ kind: pin.kind, id: pin.itemId, name: pin.name, url: pin.url, meta: pin.detail }));
  const internshipCount = internships?.listings?.length ?? 0;

  // Open on the current term, centered. Stops once the student scrolls on their own.
  const scrollRef = useRef<ScrollView>(null);
  const viewportHeight = useRef(0);
  const rootY = useRef(0);
  const paneY = useRef(0);
  const current = useRef<{ y: number; height: number } | null>(null);
  const alignedAt = useRef(0);
  const lastY = useRef(0);
  const userScrolled = useRef(false);

  const align = () => {
    const target = current.current;
    if (!target || viewportHeight.current === 0 || userScrolled.current) {
      return;
    }

    // The scroll view runs under the status bar and the tab bar, so only the space between them
    // counts as visible.
    const topCover = insets.top;
    const bottomCover = insets.bottom + BottomTabInset;
    const visible = viewportHeight.current - topCover - bottomCover;
    const top = paneY.current + rootY.current + target.y;
    const room = visible - target.height;
    const y = room >= 48 ? top - topCover - room / 2 : top - topCover - Spacing.three;
    alignedAt.current = Date.now();
    scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: false });
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    const settled = Date.now() - alignedAt.current > USER_SCROLL_GRACE_MS;
    if (settled && Math.abs(y - lastY.current) > 4) {
      userScrolled.current = true;
    }
    lastY.current = y;
  };

  const togglePin = (highlight: Highlight, completed: boolean) => {
    void setCompleted({ kind: highlight.kind, itemId: highlight.id, completed }).catch(() => {});
  };
  const toggleGoal = (goalId: string, done: boolean) => {
    void setGoalDone({ goalId, done }).catch(() => {});
  };

  return (
    <ThemedView style={styles.container}>
      <View pointerEvents="none" style={[styles.blob, styles.blobTop, { backgroundColor: colors.accentGlow }]} />
      <View pointerEvents="none" style={[styles.blob, styles.blobSide, { backgroundColor: colors.goldGlow }]} />

      <ScrollView
        ref={scrollRef}
        onLayout={(event: LayoutChangeEvent) => {
          viewportHeight.current = event.nativeEvent.layout.height;
          align();
        }}
        onContentSizeChange={align}
        onScroll={onScroll}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          isMobileWeb && { paddingBottom: WebTabBarHeight + Spacing.three },
        ]}>
        <SafeAreaView style={[styles.safeArea, showPanel && styles.safeAreaWide]}>
          <View style={showPanel ? styles.panes : undefined}>
          <View
            style={showPanel ? styles.mainPane : styles.mainPhone}
            onLayout={(event: LayoutChangeEvent) => {
              paneY.current = event.nativeEvent.layout.y;
              align();
            }}>
          <View style={styles.header}>
            <ThemedText type="code" themeColor="textSecondary" style={styles.eyebrow}>
              Roadmap
            </ThemedText>
            <ThemedText type="subtitle" style={{ fontFamily: Fonts.serif }}>
              Your path
            </ThemedText>
            {roadmap?.summary ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.summary}>
                {roadmap.summary}
              </ThemedText>
            ) : null}
            {roadmap && busy ? (
              <ThemedText type="small" themeColor="textSecondary">
                Updating your roadmap…
              </ThemedText>
            ) : null}
          </View>

          {roadmap ? (
            <View
              onLayout={(event: LayoutChangeEvent) => {
                rootY.current = event.nativeEvent.layout.y;
                align();
              }}>
              <RoadmapView
                roadmap={roadmap}
                activity={activity}
                pins={pins}
                internshipCount={internshipCount}
                onToggleGoal={toggleGoal}
                onTogglePin={togglePin}
                onUseSuggestions={pinSuggestions}
                onCurrentLayout={(y, height) => {
                  current.current = { y, height };
                  align();
                }}
              />
            </View>
          ) : loading ? (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">Building your roadmap…</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                We are turning your profile into a plan from this term to graduation. The first one
                takes up to a minute.
              </ThemedText>
            </ThemedView>
          ) : (
            <ThemedView type="backgroundElement" style={styles.notice}>
              <ThemedText type="smallBold">We could not build your roadmap</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {error ?? 'Something went wrong.'}
              </ThemedText>
              <AppButton label="Try again" onPress={retry} />
            </ThemedView>
          )}
          </View>
          {showPanel ? (
            <View style={styles.sidePane}>
              <HomeSidePanel
                pins={pins}
                events={(events?.events ?? []).map((e) => ({ id: e.id, name: e.name, url: e.url, meta: e.location }))}
                courses={(courses?.courses ?? []).map((c) => ({ id: c.id, name: c.name, url: c.url }))}
                internships={(internships?.listings ?? []).map((l) => ({
                  id: l.id,
                  name: l.name,
                  url: l.url,
                  meta: [l.company, l.location].filter(Boolean).join(' · '),
                }))}
              />
            </View>
          ) : null}
          </View>
        </SafeAreaView>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  scrollContent: {
    flexGrow: 1,
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.three,
    maxWidth: MaxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  safeAreaWide: {
    maxWidth: WideContentWidth,
    paddingHorizontal: Spacing.five,
  },
  mainPhone: {
    gap: Spacing.three,
  },
  panes: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.five,
  },
  mainPane: {
    flex: 1.2,
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  sidePane: {
    flex: 1,
    minWidth: 280,
    paddingTop: Spacing.six,
    ...({ position: 'sticky', top: Spacing.three } as object),
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
  },
  blobTop: {
    top: -140,
    right: -120,
    width: 340,
    height: 340,
  },
  blobSide: {
    top: 380,
    left: -160,
    width: 320,
    height: 320,
  },
  header: {
    gap: Spacing.one,
  },
  eyebrow: {
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  summary: {
    fontSize: 15,
    lineHeight: 22,
  },
  notice: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 16,
  },
});
