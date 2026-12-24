import { useEffect, useMemo, useRef } from 'react';

/** A connection that lived this long was real, so the next loss starts the waits again. */
const SETTLED_MS = 10_000;
export const FIRST_WAIT_MS = 1_000;
const LONGEST_WAIT_MS = 30_000;

export interface Reconnect {
  /** An attempt starts: no other one is waiting. */
  starting: () => void;
  opened: () => void;
  /** Try again after a wait that doubles with each failed attempt, from 1 s to 30 s. */
  after: (connect: () => void) => void;
  /** Stop trying. The next attempt starts from the first wait. */
  stop: () => void;
}

/** Spaces a lost connection's attempts out, and tries at once when the person or the network comes back. */
export function useReconnect(): Reconnect {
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
        const wait = Math.min(FIRST_WAIT_MS * 2 ** failures.current, LONGEST_WAIT_MS);
        failures.current += 1;
        pending.current = { timer: setTimeout(connect, wait), connect };
      },
      stop: () => {
        starting();
        failures.current = 0;
      },
    };
  }, []);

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
