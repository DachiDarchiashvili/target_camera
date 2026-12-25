import type { Size } from './geometry';
import { groupHits } from './grouping';
import type { Hit } from './hits';

/** One run of shots between clears, with the target it was shot on (mm). */
/** `breaks` are the shot indexes where a new aim started a new group. */
export type ShotString = { hits: Hit[]; target: Size; breaks?: number[] };

export type SessionRecord = {
  id: string;
  label: string;
  distanceM: number;
  caliber: string;
  /** Shots per group when the session was shot. */
  perGroup: number;
  strings: ShotString[];
  notes: string;
  /** The saved picture of the target with its hits; null for the run still going. */
  imageUri: string | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "17 Dec · 200 m" for a session saved at `when`. */
export const sessionLabel = (when: Date, distanceM: number): string =>
  `${when.getDate()} ${MONTHS[when.getMonth()]} · ${distanceM} m`;

export const shotCount = (s: SessionRecord): number =>
  s.strings.reduce((sum, string) => sum + string.hits.length, 0);

/** Smallest group in MOA, grouping each string on its own; null if none has two shots. */
export function bestMoa(s: SessionRecord, perGroup: number): number | null {
  const values = s.strings.flatMap((string) =>
    groupHits(string.hits, perGroup, s.distanceM, string.breaks).flatMap((g) => (g.moa === null ? [] : [g.moa])),
  );
  return values.length ? Math.min(...values) : null;
}
