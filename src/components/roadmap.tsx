import { Link } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import { Linking, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { useTheme } from '@/hooks/use-theme';
import {
  currentTermIndex,
  isHighlightDone,
  recapLine,
  roadmapProgress,
  termHighlights,
  termProgress,
  type ActivityLike,
  type Highlight,
  type RoadmapDoc,
  type RoadmapTermDoc,
} from '@/lib/roadmap-progress';

/* ---------- geometry ---------- */

/** Vertical distance between the centers of two ordinary stops. */
const ROW = 136;
/** An ordinary stop's center sits this far below its row's top. */
const CENTER_Y = 40;
const NODE = 44;
const CURRENT_NODE = 56;
const STAR = 68;
/** The hill row: height, and how far down the peak (where the star sits) is. */
const HILL_H = 176;
const STAR_Y = 46;
const CURRENT_NODE_Y = 44;
/** The bottom part of the hill that fades out, drawn in bands of this height. */
const HILL_FADE_HEIGHT = 72;
const HILL_BAND = 4;
const X_CENTER = 50;
/**
 * Stops sit on alternating sides of the middle, at slightly different distances from it, so no two
 * stretches of road are the same width. Signs go on the outside of each stop.
 */
const X_RIGHTS = [60, 62, 58, 61, 59];
const X_LEFTS = [40, 38, 42, 39, 41];
/**
 * How each stretch of road leaves and enters its stops, as a share of the stretch's length: a high
 * number keeps the road straight for longer before it sweeps across, a low one bends early.
 */
const BENDS = [
  { leave: 0.55, arrive: 0.55 },
  { leave: 0.8, arrive: 0.45 },
  { leave: 0.42, arrive: 0.8 },
  { leave: 0.7, arrive: 0.7 },
  { leave: 0.35, arrive: 0.6 },
];
/** The current stop sits at the left edge; the road leaving it for a sign beside it stays straight. */
const STRAIGHT_BELOW = 0.92;
/** The current stop hugs the left edge so its content has room on the right. */
const X_CURRENT = 14;

/** The road: total width, the white edge line on each side, and the dashed lane line. */
const ROAD = 22;
const ROAD_EDGE = 2;
const LANE = 2;
/** The most points shown at the current stop. */
const MAX_POINTS = 3;

type RoadmapViewProps = {
  roadmap: RoadmapDoc;
  activity: ActivityLike | null | undefined;
  /** What the student set for this week. */
  pins: Highlight[];
  /** How many internship picks the planner has for the student right now. */
  internshipCount: number;
  onToggleGoal: (goalId: string, done: boolean) => void;
  onTogglePin: (pin: Highlight, done: boolean) => void;
  /** Fills the week with the top picks. */
  onUseSuggestions: () => Promise<unknown>;
  /** Reports where the current stop sits inside this view, so the screen can scroll to it. */
  onCurrentLayout?: (y: number, height: number) => void;
};

type PathRow =
  | { kind: 'hill'; x: number; nodeY: number; height: number }
  | { kind: 'future'; term: RoadmapTermDoc; x: number; nodeY: number; height: number }
  | { kind: 'current'; term: RoadmapTermDoc; x: number; nodeY: number; height: number }
  | { kind: 'past'; term: RoadmapTermDoc; x: number; nodeY: number; height: number; lines: string[] };

/**
 * The student's road to their goal. A green hill with a trophy at the top; a road with edge lines
 * and a dashed lane winds up to it past the terms still ahead. The student stands at the current
 * term with what is due this week. Everything already behind them runs below in gray, with a
 * line or two about what they learned and did.
 */
export function RoadmapView({
  roadmap,
  activity,
  pins,
  internshipCount,
  onToggleGoal,
  onTogglePin,
  onUseSuggestions,
  onCurrentLayout,
}: RoadmapViewProps) {
  const colors = useJourneyColors();
  const [width, setWidth] = useState(358);
  const [currentHeight, setCurrentHeight] = useState(260);

  const now = Date.now();
  const currentIndex = currentTermIndex(roadmap.terms, now);
  const doneIds = new Set(roadmap.doneGoalIds);
  const progress = roadmapProgress(roadmap, activity, now);

  const future = roadmap.terms.slice(currentIndex + 1).reverse(); // furthest first, nearest last
  const past = roadmap.terms.slice(0, currentIndex).reverse(); // most recent first
  const currentTerm = roadmap.terms[currentIndex];

  // Stops alternate sides, counting outward from the current one.
  const rows: PathRow[] = [{ kind: 'hill', x: X_CENTER, nodeY: STAR_Y, height: HILL_H }];
  future.forEach((term, index) => {
    const away = future.length - index;
    const x = away % 2 === 1 ? X_RIGHTS[away % X_RIGHTS.length] : X_LEFTS[away % X_LEFTS.length];
    rows.push({ kind: 'future', term, x, nodeY: CENTER_Y, height: ROW });
  });
  if (currentTerm) {
    rows.push({ kind: 'current', term: currentTerm, x: X_CURRENT, nodeY: CURRENT_NODE_Y, height: currentHeight });
  }
  past.forEach((term, index) => {
    const step = index + 1;
    // The first past stop is straight below the current one; after that they wind again.
    const x = step === 1 ? X_CURRENT : step % 2 === 0 ? X_RIGHTS[step % X_RIGHTS.length] : X_LEFTS[step % X_LEFTS.length];
    const lines = termHighlights(term, activity, doneIds);
    // Room for the recap lines, so the text never runs into the next bend of the road.
    rows.push({ kind: 'past', term, x, nodeY: CENTER_Y, height: ROW + 4 + 44 * lines.length, lines });
  });

  const currentRowIndex = rows.findIndex((row) => row.kind === 'current');

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <DestinationHeader
        destination={roadmap.destination}
        done={progress.done}
        total={progress.total}
        termsLeft={progress.termsLeft}
      />

      {rows.map((row, index) => {
        const next = rows[index + 1];
        const aboveCurrent = index < currentRowIndex;
        const road = next ? (
          <Road
            width={width}
            fromX={row.x}
            toX={next.x}
            fromY={row.nodeY}
            distance={row.height - row.nodeY + next.nodeY}
            surface={aboveCurrent ? colors.asphalt : colors.roadPast}
            mark={colors.roadMark}
            lane={aboveCurrent ? colors.laneYellow : colors.roadMark}
            bend={BENDS[index % BENDS.length]}
          />
        ) : null;

        if (row.kind === 'hill') {
          return (
            <View key="hill" style={{ height: row.height }}>
              <Hill />
              {road}
              <Star />
            </View>
          );
        }

        if (row.kind === 'current') {
          return (
            <View
              key={row.term.id}
              style={[styles.currentRow, { minHeight: ROW }]}
              onLayout={(event: LayoutChangeEvent) => {
                const { y, height } = event.nativeEvent.layout;
                if (Math.abs(height - currentHeight) > 1) {
                  setCurrentHeight(height);
                }
                onCurrentLayout?.(y, height);
              }}>
              {road}
              <PersonNode x={row.x} width={width} />
              <View style={{ marginLeft: (width * row.x) / 100 + CURRENT_NODE / 2 + 12 }}>
                <CurrentStop
                  term={row.term}
                  activity={activity}
                  doneIds={doneIds}
                  pins={pins}
                  internshipCount={internshipCount}
                  onToggleGoal={onToggleGoal}
                  onTogglePin={onTogglePin}
                  onUseSuggestions={onUseSuggestions}
                />
              </View>
            </View>
          );
        }

        const isPast = row.kind === 'past';
        return (
          <View key={row.term.id} style={{ height: row.height }}>
            {road}
            <Checkpoint
              x={row.x}
              y={row.nodeY}
              width={width}
              term={row.term}
              past={isPast}
              lines={row.kind === 'past' ? row.lines : []}
            />
          </View>
        );
      })}
    </View>
  );
}

/* ---------- destination and hill ---------- */

function DestinationHeader({
  destination,
  done,
  total,
  termsLeft,
}: {
  destination: string;
  done: number;
  total: number;
  termsLeft: number;
}) {
  const colors = useJourneyColors();
  const fraction = total > 0 ? Math.min(1, done / total) : 0;

  return (
    <View style={styles.destination}>
      <ThemedText type="code" style={[styles.eyebrow, { color: colors.gold }]}>
        Destination
      </ThemedText>
      <ThemedText type="subtitle" style={[styles.destinationTitle, { fontFamily: Fonts.serif }]}>
        {destination}
      </ThemedText>
      <View style={[styles.barTrack, { backgroundColor: colors.track }]}>
        <View style={[styles.barFill, { backgroundColor: colors.accent, width: `${Math.round(fraction * 100)}%` }]} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {done} of {total} goals done · {termsLeft} {termsLeft === 1 ? 'term' : 'terms'} to go
      </ThemedText>
    </View>
  );
}

/**
 * Two overlapping green circles, clipped, make a pair of rolling hills. The lower part is drawn
 * in thin bands that get more transparent, so the hill fades into the page without a hard edge
 * (and without painting over the page behind it).
 */
function Hill() {
  const solidHeight = HILL_H - HILL_FADE_HEIGHT;
  const bandCount = HILL_FADE_HEIGHT / HILL_BAND;
  const bands = Array.from({ length: bandCount }, (_, index) => ({
    top: solidHeight + index * HILL_BAND,
    opacity: 1 - (index + 1) / (bandCount + 1),
  }));

  return (
    <View pointerEvents="none" style={styles.hillClip}>
      <View style={[styles.hillBand, { top: 0, height: solidHeight }]}>
        <HillCircles offset={0} />
      </View>
      {bands.map((band) => (
        <View
          key={band.top}
          needsOffscreenAlphaCompositing
          style={[styles.hillBand, { top: band.top, height: HILL_BAND, opacity: band.opacity }]}>
          <HillCircles offset={band.top} />
        </View>
      ))}
    </View>
  );
}

/** The two hills, shifted up by `offset` so a band shows the matching slice. */
function HillCircles({ offset }: { offset: number }) {
  const colors = useJourneyColors();

  return (
    <View style={{ position: 'absolute', top: -offset, left: 0, right: 0, height: HILL_H }}>
      <View
        style={[
          styles.hillCircle,
          { width: 640, height: 640, borderRadius: 320, marginLeft: -320 + 90, top: STAR_Y + 52, backgroundColor: colors.hillBack },
        ]}
      />
      <View
        style={[
          styles.hillCircle,
          { width: 560, height: 560, borderRadius: 280, marginLeft: -280 - 30, top: STAR_Y + 14, backgroundColor: colors.hillFront },
        ]}
      />
    </View>
  );
}

function Halo({ size, nodeSize, color }: { size: number; nodeSize: number; color: string }) {
  const offset = -(size - nodeSize) / 2;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: offset,
        left: offset,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
      }}
    />
  );
}

function Star() {
  const colors = useJourneyColors();

  return (
    <View style={[styles.node, { left: '50%', top: STAR_Y - STAR / 2, width: STAR, height: STAR, marginLeft: -STAR / 2 }]}>
      <Halo size={90} nodeSize={STAR} color={colors.goldSoft} />
      <View style={[styles.core, { borderRadius: STAR / 2, backgroundColor: colors.gold }]}>
        <SymbolView
          name={{ ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }}
          size={34}
          tintColor={colors.onAccent}
        />
      </View>
    </View>
  );
}

/* ---------- the road ---------- */

/**
 * A stretch of road from one stop down to the next, drawn as one smooth curve: a white edge line on
 * each side of the surface with a dashed lane line down the middle. The curve leaves and enters
 * each stop straight up and down, and `bend` decides how soon it sweeps across in between.
 */
function Road({
  width,
  fromX,
  toX,
  fromY,
  distance,
  surface,
  mark,
  lane,
  bend,
}: {
  width: number;
  fromX: number;
  toX: number;
  fromY: number;
  distance: number;
  surface: string;
  mark: string;
  lane: string;
  bend: { leave: number; arrive: number };
}) {
  const from = (width * fromX) / 100;
  const to = (width * toX) / 100;
  const toY = fromY + distance;
  const leave = fromX < 20 ? STRAIGHT_BELOW : bend.leave;
  const path =
    Math.abs(from - to) < 1
      ? `M ${from} ${fromY} L ${to} ${toY}`
      : `M ${from} ${fromY} C ${from} ${fromY + distance * leave}, ${to} ${toY - distance * bend.arrive}, ${to} ${toY}`;

  return (
    <Svg
      pointerEvents="none"
      width={width}
      height={toY + ROAD}
      style={styles.roadSvg}>
      <Path d={path} stroke={mark} strokeWidth={ROAD} fill="none" />
      <Path d={path} stroke={surface} strokeWidth={ROAD - 2 * ROAD_EDGE} fill="none" />
      <Path d={path} stroke={lane} strokeWidth={LANE} strokeDasharray="9 8" fill="none" />
    </Svg>
  );
}

/**
 * A checkpoint on the road: a white stop line across the lane and a highway-style sign beside it
 * with the term and its name. The sign stands on the outside of the stop, away from the bends, so
 * the road never runs into it. Signs ahead are green; the ones behind are gray and also carry a
 * line or two about what the student learned or did.
 */
function Checkpoint({
  x,
  y,
  width,
  term,
  past,
  lines,
}: {
  x: number;
  y: number;
  width: number;
  term: RoadmapTermDoc;
  past: boolean;
  lines: string[];
}) {
  const colors = useJourneyColors();
  const centerX = (width * x) / 100;
  // Right of the middle: sign on the right. Left of the middle: on the left. A stop hugging the
  // left edge has no room there, so its sign stands on the right.
  const onRight = x < 20 || x > X_CENTER;
  const reach = ROAD / 2 + 10;
  const room = onRight ? width - centerX - reach - 4 : centerX - reach - 4;
  const signWidth = Math.max(96, Math.min(190, room));
  const background = past ? colors.signPast : colors.signGreen;

  return (
    <>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: centerX - ROAD / 2,
          top: y - 2.5,
          width: ROAD,
          height: 5,
          backgroundColor: colors.roadMark,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: y - 1,
          height: 2,
          width: reach - ROAD / 2,
          left: onRight ? centerX + ROAD / 2 : centerX - reach,
          backgroundColor: background,
        }}
      />
      <View
        style={[
          styles.sign,
          { top: y - 22, width: signWidth, backgroundColor: background },
          onRight ? { left: centerX + reach } : { left: centerX - reach - signWidth },
        ]}>
        <View style={styles.signTop}>
          <ThemedText type="code" style={styles.signEyebrow}>
            {term.label}
          </ThemedText>
          {past ? <ThemedText style={styles.signCheck}>✓</ThemedText> : null}
        </View>
        <ThemedText type="smallBold" numberOfLines={4} style={styles.signTitle}>
          {term.title}
        </ThemedText>
        {past
          ? (lines.length > 0 ? lines : ['Nothing logged']).map((line) => (
              <ThemedText key={line} type="small" numberOfLines={1} style={styles.signLine}>
                {line}
              </ThemedText>
            ))
          : null}
      </View>
    </>
  );
}

function PersonNode({ x, width }: { x: number; width: number }) {
  const colors = useJourneyColors();

  return (
    <View
      style={[
        styles.node,
        {
          left: (width * x) / 100 - CURRENT_NODE / 2,
          top: CURRENT_NODE_Y - CURRENT_NODE / 2,
          width: CURRENT_NODE,
          height: CURRENT_NODE,
        },
      ]}>
      <Halo size={74} nodeSize={CURRENT_NODE} color={colors.accentSoft} />
      <View style={[styles.core, { borderRadius: CURRENT_NODE / 2, backgroundColor: colors.accent }]}>
        <SymbolView
          name={{ ios: 'figure.walk', android: 'directions_walk', web: 'directions_walk' }}
          size={30}
          tintColor={colors.onAccent}
        />
      </View>
    </View>
  );
}

/* ---------- current stop ---------- */

/**
 * What is happening now, in as few words as possible: where you are, then at most three short
 * points (what is due this week, or if nothing is, what you finished this week), or one line
 * asking to set the week. The term's goals are one tap away.
 */
function CurrentStop({
  term,
  activity,
  doneIds,
  pins,
  internshipCount,
  onToggleGoal,
  onTogglePin,
  onUseSuggestions,
}: {
  term: RoadmapTermDoc;
  activity: ActivityLike | null | undefined;
  doneIds: ReadonlySet<string>;
  pins: Highlight[];
  internshipCount: number;
  onToggleGoal: (goalId: string, done: boolean) => void;
  onTogglePin: (pin: Highlight, done: boolean) => void;
  onUseSuggestions: () => Promise<unknown>;
}) {
  const colors = useJourneyColors();
  const [showGoals, setShowGoals] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const { goals, done, total } = termProgress(term, activity, doneIds);

  const due = pins.filter((pin) => !isHighlightDone(pin, activity)).slice(0, MAX_POINTS);
  const finished = pins
    .filter((pin) => isHighlightDone(pin, activity))
    .slice(0, MAX_POINTS - due.length);
  const empty = due.length + finished.length === 0;

  return (
    <View style={styles.currentStop}>
      <View style={[styles.nowChip, { backgroundColor: colors.accentSoft }]}>
        <ThemedText type="code" style={[styles.chipText, { color: colors.accent }]}>
          You are here · {term.label}
        </ThemedText>
      </View>

      {empty ? (
        <View style={styles.askRow}>
          <ThemedText type="small" themeColor="textSecondary">
            Nothing set for this week.
          </ThemedText>
          <View style={styles.links}>
            <Link href="/weekly-planner/events" asChild>
              <Pressable accessibilityRole="link" style={({ pressed }) => pressed && styles.pressed}>
                <ThemedText type="smallBold" style={{ color: colors.accent }}>
                  Set this week
                </ThemedText>
              </Pressable>
            </Link>
            <Pressable
              accessibilityRole="button"
              disabled={suggesting}
              onPress={() => {
                setSuggesting(true);
                void onUseSuggestions()
                  .catch(() => {})
                  .finally(() => setSuggesting(false));
              }}
              style={({ pressed }) => (pressed || suggesting) && styles.pressed}>
              <ThemedText type="smallBold" style={{ color: colors.accent }}>
                {suggesting ? 'Picking…' : 'Use our picks'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.points}>
          {due.map((pin) => (
            <TickRow
              key={`${pin.kind}-${pin.id}`}
              checked={false}
              text={pin.name}
              onPress={() => onTogglePin(pin, true)}
              onOpen={() => void Linking.openURL(pin.url)}
            />
          ))}
          {finished.map((pin) => (
            <TickRow
              key={`${pin.kind}-${pin.id}`}
              checked
              dim
              text={recapLine(pin.kind, pin.name)}
              onPress={() => onTogglePin(pin, false)}
            />
          ))}
        </View>
      )}

      <View style={styles.links}>
        {empty ? null : (
          <Link href="/weekly-planner/events" asChild>
            <Pressable accessibilityRole="link" style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="smallBold" style={{ color: colors.accent }}>
                Edit week
              </ThemedText>
            </Pressable>
          </Link>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showGoals }}
          onPress={() => setShowGoals((open) => !open)}
          style={({ pressed }) => pressed && styles.pressed}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Goals {done}/{total} {showGoals ? '▴' : '▾'}
          </ThemedText>
        </Pressable>
      </View>

      {showGoals ? (
        <View style={styles.points}>
          {goals.map((entry) => (
            <TickRow
              key={entry.goal.id}
              checked={entry.done}
              dim={entry.done}
              text={entry.goal.text}
              note={
                entry.goal.kind !== 'task' && entry.target > 1 && !entry.done
                  ? `${entry.count} of ${entry.target}`
                  : entry.auto && !entry.ticked
                    ? 'From your activity log'
                    : undefined
              }
              onPress={entry.auto && !entry.ticked ? undefined : () => onToggleGoal(entry.goal.id, !entry.done)}
            />
          ))}
          <Link href="/weekly-planner/internships" asChild>
            <Pressable accessibilityRole="link" style={({ pressed }) => pressed && styles.pressed}>
              <ThemedText type="smallBold" style={{ color: colors.accent }}>
                Internships: {internshipCount > 0 ? `${internshipCount} matched` : 'see matches'}
              </ThemedText>
            </Pressable>
          </Link>
        </View>
      ) : null}
    </View>
  );
}

function kindLabel(kind: Highlight['kind']) {
  return kind === 'event' ? 'Event' : kind === 'course' ? 'Course' : 'Internship';
}

function TickRow({
  checked,
  dim,
  text,
  note,
  onPress,
  onOpen,
}: {
  checked: boolean;
  dim?: boolean;
  text: string;
  note?: string;
  onPress?: () => void;
  onOpen?: () => void;
}) {
  const colors = useJourneyColors();
  const theme = useTheme();

  return (
    <View style={[styles.tickRow, dim && styles.dim]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled: !onPress }}
        accessibilityLabel={text}
        disabled={!onPress}
        hitSlop={8}
        onPress={onPress}
        style={[
          styles.check,
          checked
            ? { backgroundColor: colors.accent, borderColor: colors.accent }
            : { backgroundColor: theme.background, borderColor: colors.track },
        ]}>
        {checked ? <ThemedText style={[styles.checkGlyph, { color: colors.onAccent }]}>✓</ThemedText> : null}
      </Pressable>
      <Pressable
        accessibilityRole={onOpen ? 'link' : undefined}
        disabled={!onOpen}
        onPress={onOpen}
        style={styles.tickText}>
        <ThemedText type="small" numberOfLines={2}>
          {text}
        </ThemedText>
        {note ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.note}>
            {note}
          </ThemedText>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    fontSize: 11,
  },
  textRight: {
    textAlign: 'right',
  },
  destination: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.two,
    marginBottom: Spacing.two,
  },
  destinationTitle: {
    fontSize: 26,
    lineHeight: 32,
    textAlign: 'center',
  },
  barTrack: {
    alignSelf: 'stretch',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    borderRadius: 3,
  },
  hillClip: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  hillBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  hillCircle: {
    position: 'absolute',
    left: '50%',
  },
  node: {
    position: 'absolute',
  },
  core: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roadSvg: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  label: {
    position: 'absolute',
    justifyContent: 'center',
    gap: 2,
  },
  sign: {
    position: 'absolute',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 2,
  },
  signTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  signEyebrow: {
    color: 'rgba(255,255,255,0.8)',
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontSize: 10,
  },
  signCheck: {
    color: '#FFFFFF',
    fontSize: 12,
    lineHeight: 14,
    fontWeight: 700,
  },
  signTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    lineHeight: 16,
  },
  signLine: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    lineHeight: 16,
  },
  currentRow: {
    justifyContent: 'flex-start',
    paddingBottom: 14,
  },
  currentStop: {
    gap: 8,
    paddingTop: 2,
  },
  points: {
    gap: 8,
  },
  askRow: {
    gap: 4,
  },
  links: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  nowChip: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  currentTitle: {
    fontSize: 22,
    lineHeight: 28,
  },
  week: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  askBlock: {
    gap: 10,
  },
  askButtons: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  askPrimary: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  askSecondary: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  goalsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
  },
  tickRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkGlyph: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: 700,
  },
  tickText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  note: {
    fontSize: 12,
  },
  dim: {
    opacity: 0.7,
  },
  internshipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pressed: {
    opacity: 0.7,
  },
});
