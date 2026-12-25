import { DOUBLE_TAP_MS } from './viewport';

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

/**
 * Whether they take presses. Not at first after a tap made them appear at `shownAt`: the second tap
 * of a double tap may land on them and is meant for the target.
 */
export const quickPressable = (s: { shownAt: number | null; now: number; screenReader: boolean }): boolean =>
  s.screenReader || s.shownAt === null || s.now - s.shownAt >= DOUBLE_TAP_MS;
