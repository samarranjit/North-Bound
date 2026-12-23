import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useCallback, useMemo } from 'react';

import { api } from '@convex/_generated/api';

export type PinKind = 'event' | 'course' | 'internship';

/** What the student has set for this week, and ways to change it. */
export function useWeekPins() {
  const { isAuthenticated } = useConvexAuth();
  const pins = useQuery(api.pins.thisWeek, isAuthenticated ? {} : 'skip');
  const setPinnedMutation = useMutation(api.pins.setPinned);
  const suggestMutation = useMutation(api.pins.pinSuggested);

  const pinnedKeys = useMemo(
    () => new Set((pins ?? []).map((pin) => `${pin.kind}:${pin.itemId}`)),
    [pins],
  );

  const setPinned = useCallback(
    (kind: PinKind, itemId: string, pinned: boolean) => setPinnedMutation({ kind, itemId, pinned }),
    [setPinnedMutation],
  );
  const pinSuggestions = useCallback(() => suggestMutation({}), [suggestMutation]);

  return { pins, pinnedKeys, setPinned, pinSuggestions };
}
