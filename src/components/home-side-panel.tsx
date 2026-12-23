import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useJourneyColors } from '@/hooks/use-journey-colors';
import { type Highlight } from '@/lib/roadmap-progress';

type Pick = { id: string; name: string; url?: string; meta?: string };

const KIND_LABEL: Record<Highlight['kind'], string> = {
  event: 'Event',
  course: 'Course',
  internship: 'Internship',
};

/**
 * The right-hand pane of Home on tablets and desktops: what the student set for this week, and the
 * top of each planner list. It reads what the planner already saved, so it costs no extra model work.
 */
export function HomeSidePanel({
  pins,
  events,
  courses,
  internships,
}: {
  pins: Highlight[];
  events: Pick[];
  courses: Pick[];
  internships: Pick[];
}) {
  return (
    <View style={styles.panel}>
      <Section title="This week" empty="Nothing pinned yet. Pin events and courses in the planner.">
        {pins.map((pin) => (
          <Row key={`${pin.kind}:${pin.id}`} name={pin.name} url={pin.url} meta={pin.meta ?? KIND_LABEL[pin.kind]} />
        ))}
      </Section>
      <Section title="Events near you" empty="Open the planner to load events.">
        {events.slice(0, 4).map((item) => (
          <Row key={item.id} name={item.name} url={item.url} meta={item.meta} />
        ))}
      </Section>
      <Section title="Courses" empty="Open the planner to load courses.">
        {courses.slice(0, 3).map((item) => (
          <Row key={item.id} name={item.name} url={item.url} meta={item.meta} />
        ))}
      </Section>
      <Section title="Internships" empty="Open the planner to load internships.">
        {internships.slice(0, 4).map((item) => (
          <Row key={item.id} name={item.name} url={item.url} meta={item.meta} />
        ))}
      </Section>
    </View>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  const colors = useJourneyColors();

  return (
    <ThemedView type="backgroundElement" style={styles.section}>
      <ThemedText type="code" themeColor="textSecondary" style={[styles.title, { color: colors.accent }]}>
        {title}
      </ThemedText>
      {children.length > 0 ? (
        children
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {empty}
        </ThemedText>
      )}
    </ThemedView>
  );
}

function Row({ name, url, meta }: { name: string; url?: string; meta?: string }) {
  return (
    <Pressable
      accessibilityRole={url ? 'link' : undefined}
      disabled={!url}
      onPress={() => url && void Linking.openURL(url)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <ThemedText type="smallBold" numberOfLines={2}>
        {name}
      </ThemedText>
      {meta ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: Spacing.three,
  },
  section: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  title: {
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  row: {
    gap: 2,
  },
});
