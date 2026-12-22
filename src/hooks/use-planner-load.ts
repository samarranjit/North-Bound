import { useEffect, useRef, useState } from 'react';

/** A saved plan older than this is replaced the next time its tab opens. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Runs a planner fetch once when the tab is ready and there is no saved result yet, or the saved
 * one is older than a day. `refresh` runs it again on demand.
 */
export function usePlannerLoad({
  ready,
  hasLatest,
  createdAt,
  load,
  fallbackError,
}: {
  ready: boolean;
  hasLatest: boolean | undefined;
  createdAt?: number;
  load: () => Promise<unknown>;
  fallbackError: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const running = useRef(false);

  const refresh = () => {
    if (running.current) {
      return;
    }

    running.current = true;
    setError(null);
    setBusy(true);
    void load()
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : fallbackError);
      })
      .finally(() => {
        running.current = false;
        setBusy(false);
      });
  };

  useEffect(() => {
    if (!ready || hasLatest === undefined || started.current) {
      return;
    }

    const stale = createdAt !== undefined && Date.now() - createdAt > STALE_AFTER_MS;
    if (hasLatest && !stale) {
      return;
    }

    started.current = true;
    refresh();
    // `refresh` is recreated every render and only reads refs and the latest `load`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdAt, hasLatest, ready]);

  return { busy, error, refresh };
}
