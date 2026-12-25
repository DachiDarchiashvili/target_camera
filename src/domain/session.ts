import type { TFunction } from 'i18next';

import { t as current } from '@/i18n';

import type { Size } from './geometry';
import { groupHits, type SizeEntry } from './grouping';
import type { Hit } from './hits';

/** One run of shots between clears, with the target it was shot on (mm). */
/**
 * `breaks` are the shot indexes where a new aim started a new group. `sizes` are the group sizes it was
 * shot with, when they are not simply the session's.
 */
export type ShotString = { hits: Hit[]; target: Size; breaks?: number[]; sizes?: SizeEntry[] };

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

/** "17 Dec · 200 m" for a session saved at `when`. */
export const sessionLabel = (when: Date, distanceM: number, t: TFunction = current): string =>
  t('sessions.date', {
    day: when.getDate(),
    month: t(`months.${when.getMonth()}`),
    distance: distanceM,
    unit: t('units.m'),
  });

/**
 * A session's name in the current language, built from the time in its id; any other id keeps its
 * stored label. A component passes its own `t`, so that the React Compiler words it again.
 */
export function sessionTitle(s: SessionRecord, t: TFunction = current): string {
  if (s.id === 'current') return t('sessions.today', { distance: s.distanceM, unit: t('units.m') });
  const saved = /^session-(\d+)$/.exec(s.id);
  return saved ? sessionLabel(new Date(Number(saved[1])), s.distanceM, t) : s.label;
}

export const shotCount = (s: SessionRecord): number =>
  s.strings.reduce((sum, string) => sum + string.hits.length, 0);

/** Smallest group in MOA, grouping each string on its own; null if none has two shots. */
export function bestMoa(s: SessionRecord, perGroup: number): number | null {
  const values = s.strings.flatMap((string) =>
    groupHits(string.hits, perGroup, s.distanceM, string).flatMap((g) => (g.moa === null ? [] : [g.moa])),
  );
  return values.length ? Math.min(...values) : null;
}
