import { useCallback, useEffect, useRef, useState } from 'react';
import type { NotAnswering } from './pty-connection';

/** How long a terminal may take to open before the person is told why. */
const SLOW_OPEN_MS = 3000;
/** While its box does not answer, a terminal is opened again at this pace. */
const AGAIN_AFTER_MS = 2000;
/** For this long: past a planned restart, or the whole of an update its host announced. */
const UNANSWERED_FOR_MS = 2 * 60_000;
const UPDATING_FOR_MS = 10 * 60_000;
const MISSING_FOR_MS = 5_000;

const WAITS_FOR_MS = {
  silent: UNANSWERED_FOR_MS,
  busy: UNANSWERED_FOR_MS,
  updating: UPDATING_FOR_MS,
  missing: MISSING_FOR_MS,
};

/** Shown only until a terminal has opened once: a later drop says Reconnecting by itself. */
const WAITING = {
  silent: 'Connecting. The sandbox is not answering yet.',
  busy: 'Too much was opened at once. This terminal opens by itself in a moment.',
  updating: 'The sandbox’s host is updating. This terminal opens when it is back.',
  // Soon over, so the view keeps its own words for connecting.
  missing: null,
};

/** What a terminal that is still opening tells the person, until it opened or failed (`over`). */
export function useOpeningNotice(over: boolean) {
  const [waiting, setWaiting] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When the terminal was first refused; undefined when it is not waiting. */
  const since = useRef<number>(undefined);
  const missing = useRef(false);
  const again = useRef(false);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting(null);
    since.current = undefined;
    again.current = false;
  }, []);
  /** Whether this opening repeats one that got no answer; the wait then goes on. */
  const opening = useCallback(() => {
    const repeats = again.current;
    again.current = false;
    if (repeats) return true;
    clear();
    timer.current = setTimeout(
      () => setWaiting('Still connecting. The sandbox may be restarting.'),
      SLOW_OPEN_MS,
    );
    return false;
  }, [clear]);
  /** Says so and gives the timer that opens again; undefined once it took too long. */
  const unanswered = useCallback((open: () => void, { why, afterMs = AGAIN_AFTER_MS }: NotAnswering) => {
    const wait = why ?? 'silent';
    clearTimeout(timer.current);
    if (missing.current !== (why === 'missing')) since.current = undefined;
    missing.current = why === 'missing';
    since.current ??= performance.now();
    const waited = performance.now() - since.current;
    const left = WAITS_FOR_MS[wait] - waited;
    if (left <= 0) return undefined;
    setWaiting(WAITING[wait]);
    return setTimeout(() => {
      again.current = true;
      open();
    }, Math.min(afterMs, left));
  }, []);

  useEffect(() => {
    if (over) clear();
  }, [over, clear]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { waiting, opening, unanswered };
}
