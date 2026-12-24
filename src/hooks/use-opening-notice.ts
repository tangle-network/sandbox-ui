import { useCallback, useEffect, useRef, useState } from 'react';

/** How long a terminal may take to open before the person is told why. */
const SLOW_OPEN_MS = 3000;
/** While its host updates, a terminal is opened again at this pace, for this long. */
const UPDATING_PAUSE_MS = 2000;
const UPDATING_FOR_MS = 10 * 60_000;

/** What a terminal that is still opening tells the person, until it opened or failed (`over`). */
export function useOpeningNotice(over: boolean) {
  const [waiting, setWaiting] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When a terminal waiting for its host is given up; undefined when none waits. */
  const until = useRef<number>(undefined);
  const again = useRef(false);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting(null);
    until.current = undefined;
    again.current = false;
  }, []);
  /** Whether this opening repeats one that its updating host refused; the wait then goes on. */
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
  const updating = useCallback((open: () => void) => {
    clearTimeout(timer.current);
    const now = performance.now();
    until.current ??= now + UPDATING_FOR_MS;
    if (now > until.current) return undefined;
    setWaiting('The sandbox’s host is updating. This terminal opens when it is back.');
    return setTimeout(() => {
      again.current = true;
      open();
    }, UPDATING_PAUSE_MS);
  }, []);

  useEffect(() => {
    if (over) clear();
  }, [over, clear]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { waiting, opening, updating };
}
