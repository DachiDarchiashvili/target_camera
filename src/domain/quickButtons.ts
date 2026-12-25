export const QUICK_MS = 4000;

/**
 * Whether Add hit and Undo show over the target. `tappedAt` is the last touch on the target or on
 * them; `busy` means a menu or popup is open, or a tap on the target is awaited.
 */
export function quickVisible(s: {
  tappedAt: number | null;
  now: number;
  busy: boolean;
  screenReader: boolean;
}): boolean {
  if (s.busy) return false;
  if (s.screenReader) return true;
  return s.tappedAt !== null && s.now - s.tappedAt < QUICK_MS;
}
