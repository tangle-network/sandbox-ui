import { useEffect, useMemo, useRef } from 'react';

/** A connection that lived this long was real, so the next loss starts the waits again. */
const SETTLED_MS = 10_000;
/** Each wait is drawn between half of its step and twice it, so what one outage cut off returns spread out. */
const LONGEST_STEP_MS = 15_000;

export interface Reconnect {
  /** An attempt starts: no other one is waiting. */
  starting: () => void;
  opened: () => void;
  /** Try again after a random wait whose step doubles with each failed attempt, 30 s at the longest. */
  after: (connect: () => void) => void;
  /** Stop trying. The next attempt starts from the first wait. */
  stop: () => void;
}

/** Spaces a lost connection's attempts out, and tries at once when the person or the network comes back. */
export function useReconnect(firstWaitMs: number): Reconnect {
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; connect: () => void } | null>(null);
  const failures = useRef(0);
  const openedAt = useRef(0);

  const reconnect = useMemo<Reconnect>(() => {
    const starting = () => {
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      openedAt.current = 0;
    };
    return {
      starting,
      opened: () => { openedAt.current = Date.now(); },
      after: (connect) => {
        if (openedAt.current && Date.now() - openedAt.current >= SETTLED_MS) failures.current = 0;
        const step = Math.min(firstWaitMs * 2 ** failures.current, LONGEST_STEP_MS);
        const wait = step * (0.5 + 1.5 * Math.random());
        failures.current += 1;
        pending.current = { timer: setTimeout(connect, wait), connect };
      },
      stop: () => {
        starting();
        failures.current = 0;
      },
    };
  }, [firstWaitMs]);

  useEffect(() => {
    const now = () => {
      if (document.visibilityState !== 'hidden') pending.current?.connect();
    };
    window.addEventListener('online', now);
    document.addEventListener('visibilitychange', now);
    return () => {
      window.removeEventListener('online', now);
      document.removeEventListener('visibilitychange', now);
    };
  }, []);

  return reconnect;
}
