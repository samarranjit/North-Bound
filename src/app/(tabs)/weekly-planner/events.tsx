import { useAction, useConvexAuth, useQuery } from 'convex/react';

import { EventCard } from '@/components/planner-cards';
import { PlannerFrame, PlannerGrid, RefreshButton } from '@/components/planner-frame';
import { ThemedText } from '@/components/themed-text';
import { useCompletedItems } from '@/hooks/use-completed-items';
import { usePlannerLoad } from '@/hooks/use-planner-load';
import { useWeekPins } from '@/hooks/use-week-pins';
import { api } from '@convex/_generated/api';

export default function WeeklyEventsScreen() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : 'skip');
  const latest = useQuery(api.analyzer.latest, isAuthenticated ? {} : 'skip');
  const analyzeEvents = useAction(api.analyzer.analyzeEvents);
  const { completedIds, setItemCompleted } = useCompletedItems('event');
  const { pinnedKeys, setPinned } = useWeekPins();
  const { busy, error, refresh } = usePlannerLoad({
    ready: Boolean(isAuthenticated && user),
    hasLatest: latest === undefined ? undefined : latest !== null,
    createdAt: latest?.createdAt,
    load: () => analyzeEvents({}),
    fallbackError: 'Could not update events',
  });

  return (
    <PlannerFrame>
      {!user ? (
        <ThemedText type="small" themeColor="textSecondary">
          Loading this week's plan…
        </ThemedText>
      ) : (
        <>
          <RefreshButton busy={busy} label="Refresh events" onPress={refresh} />

          {error ? (
            <ThemedText type="small" themeColor="textSecondary">
              {error}
            </ThemedText>
          ) : null}

          {latest === undefined ? (
            <ThemedText type="small" themeColor="textSecondary">
              Loading events…
            </ThemedText>
          ) : latest === null || latest.events.length === 0 ? (
            busy ? null : (
              <ThemedText type="small" themeColor="textSecondary">
                No nearby events this week.
              </ThemedText>
            )
          ) : (
            <PlannerGrid>
            {latest.events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                attended={completedIds.has(event.id)}
                onAttendedChange={(attended) => setItemCompleted(event.id, attended)}
                pinned={pinnedKeys.has(`event:${event.id}`)}
                onPinnedChange={(pinned) => setPinned('event', event.id, pinned)}
              />
            ))}
            </PlannerGrid>
          )}
        </>
      )}
    </PlannerFrame>
  );
}
