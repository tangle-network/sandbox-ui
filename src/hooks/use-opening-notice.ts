import { useCallback, useEffect, useRef, useState } from 'react';

/** How long a terminal may take to open before the person is told why. */
const SLOW_OPEN_MS = 3000;

/** What a terminal that is still opening tells the person, once there is something to tell. */
export function useOpeningNotice() {
  const [waiting, setWaiting] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settled = useCallback(() => clearTimeout(timer.current), []);
  const opening = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting(null);
    timer.current = setTimeout(
      () => setWaiting('Still connecting. The sandbox may be restarting.'),
      SLOW_OPEN_MS,
    );
  }, []);
  const updating = useCallback(() => {
    clearTimeout(timer.current);
    setWaiting('The sandbox’s host is updating. This terminal opens when it is back.');
  }, []);
  useEffect(() => settled, [settled]);
  return { waiting, opening, updating, settled };
}
