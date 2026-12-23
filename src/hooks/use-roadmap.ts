import { useAction, useQuery } from 'convex/react';
import { useEffect, useRef, useState } from 'react';

import { api } from '@convex/_generated/api';

type KeyProfile = {
  collegeYear?: string;
  roleInterest?: string;
  industryInterest?: string;
  preferredCompany?: string;
};

/** Must match `roadmapProfileKey` in convex/roadmap.ts. */
export function roadmapProfileKey(profile: KeyProfile) {
  return [
    'v1',
    profile.collegeYear ?? '',
    profile.roleInterest ?? '',
    profile.industryInterest ?? '',
    profile.preferredCompany ?? '',
  ].join('|');
}

/**
 * The student's roadmap. If none is saved yet, or the profile has changed since it was written,
 * the model writes a new one in the background (once per profile). The old one stays on screen
 * until the new one arrives.
 */
export function useRoadmap(profile: KeyProfile | null | undefined, enabled: boolean) {
  const roadmap = useQuery(api.roadmap.latest, enabled ? {} : 'skip');
  const generate = useAction(api.roadmap.generate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedFor = useRef<string | null>(null);
  const key = profile?.roleInterest ? roadmapProfileKey(profile) : null;

  const run = () => {
    setError(null);
    setBusy(true);
    void generate({})
      .catch((generateError: unknown) => {
        setError(
          generateError instanceof Error ? generateError.message : 'Could not build your roadmap',
        );
      })
      .finally(() => {
        setBusy(false);
      });
  };

  useEffect(() => {
    if (!enabled || !key || roadmap === undefined || roadmap?.profileKey === key) {
      return;
    }
    if (startedFor.current === key) {
      return;
    }

    startedFor.current = key;
    run();
    // `run` only uses state setters and the `generate` action, which are stable enough here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, roadmap]);

  const retry = () => {
    startedFor.current = key;
    run();
  };

  return {
    roadmap: roadmap ?? null,
    loading: enabled && (roadmap === undefined || (roadmap === null && !error)),
    busy,
    error,
    retry,
  };
}
