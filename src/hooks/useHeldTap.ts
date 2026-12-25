import { useCallback, useEffect, useMemo, useRef } from 'react';

import { DOUBLE_TAP_MS } from '@/domain/viewport';

/**
 * Holds what a tap on a Zoomable does until the tap cannot be the start of a double tap, so zooming
 * never changes anything. Call `drop` from `onDoubleTap`, and when what was tapped for is given up.
 */
export function useHeldTap() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const hold = useCallback(
    (act: () => void) => {
      drop();
      timer.current = setTimeout(() => {
        timer.current = null;
        act();
      }, DOUBLE_TAP_MS);
    },
    [drop],
  );
  useEffect(() => drop, [drop]);
  return useMemo(() => ({ hold, drop }), [hold, drop]);
}
