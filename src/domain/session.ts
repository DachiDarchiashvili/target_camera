import type { Size } from './geometry';
import { groupHits, MM_PER_MOA_PER_M } from './grouping';
import type { Hit } from './hits';

/** One run of shots between clears, with the target it was shot on (mm). */
export type ShotString = { hits: Hit[]; target: Size };

export type SessionRecord = {
  id: string;
  label: string;
  distanceM: number;
  caliber: string;
  strings: ShotString[];
  notes: string;
  example: boolean;
};

export const shotCount = (s: SessionRecord): number =>
  s.strings.reduce((sum, string) => sum + string.hits.length, 0);

/** Smallest group in MOA, grouping each string on its own; null if none has two shots. */
export function bestMoa(s: SessionRecord, perGroup: number): number | null {
  const values = s.strings.flatMap((string) =>
    groupHits(string.hits, perGroup, s.distanceM).flatMap((g) => (g.moa === null ? [] : [g.moa])),
  );
  return values.length ? Math.min(...values) : null;
}

/** Made-up hits around a point off centre, whose first five measure `best` MOA. */
function example(id: string, label: string, distanceM: number, shots: number, best: number): SessionRecord {
  const size = best * distanceM * MM_PER_MOA_PER_M;
  // Fractions of the group size; the first two points are exactly one size apart.
  const spread = [[0, 0], [1, 0], [0.5, 0.4], [0.3, -0.3], [0.7, 0.2]];
  const hits = Array.from({ length: shots }, (_, i) => {
    const [x, y] = spread[i % 5];
    const wider = i < 5 ? 1 : 1.2;
    return { id: i + 1, x: 230 + x * size * wider, y: 240 + y * size * wider };
  });
  return {
    id,
    label,
    distanceM,
    caliber: '6.5 Creedmoor',
    strings: [{ target: { width: 400, height: 400 }, hits }],
    notes: '',
    example: true,
  };
}

export const EXAMPLE_SESSIONS: SessionRecord[] = [
  example('example-1', 'Today · 200 m', 200, 7, 0.83),
  example('example-2', '12 Dec · 300 m', 300, 20, 0.94),
  example('example-3', '5 Dec · 200 m', 200, 15, 1.1),
];
