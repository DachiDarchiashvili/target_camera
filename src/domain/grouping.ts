import { distance, type Point } from './geometry';
import type { Hit } from './hits';

/** Millimetres covered by one minute of angle at one metre. */
export const MM_PER_MOA_PER_M = 0.2909;

export const moa = (sizeMm: number, distanceM: number): number =>
  sizeMm / (distanceM * MM_PER_MOA_PER_M);

export type Group = {
  number: number;
  /** The index of its first shot among all the shots. */
  start: number;
  hits: Hit[];
  /** How many shots make it full. */
  size: number;
  /** A new aim or group size ended it before it was full. */
  cut: boolean;
  /** Widest centre-to-centre distance; null until there are two shots. */
  sizeMm: number | null;
  moa: number | null;
  centre: Point;
};

/** From shot index `fromShot` on, groups hold `perGroup` shots. */
export type SizeEntry = { fromShot: number; perGroup: number };

/** What makes groups differ from plain runs of one size: early starts, and sizes that changed. */
export type Split = { breaks?: number[]; sizes?: SizeEntry[] };

/** The size of the group that starts at `start`, and where it ends: when full, or at an earlier break. */
function groupBounds(start: number, perGroup: number, { breaks = [], sizes = [] }: Split) {
  const size = sizes.findLast((e) => e.fromShot <= start)?.perGroup ?? perGroup;
  const starts = [...breaks, ...sizes.map((e) => e.fromShot)].filter((b) => b > start);
  return { size, end: Math.min(start + size, ...starts) };
}

/** Splits the shots into groups of `perGroup`, or as `split` says where it differs. */
export function groupHits(hits: Hit[], perGroup: number, distanceM: number, split: Split = {}): Group[] {
  const groups: Group[] = [];
  let start = 0;
  while (start < hits.length) {
    const { size, end } = groupBounds(start, perGroup, split);
    const shots = hits.slice(start, end);
    const sizeMm =
      shots.length > 1 ? Math.max(...shots.flatMap((a) => shots.map((b) => distance(a, b)))) : null;
    groups.push({
      number: groups.length + 1,
      start,
      hits: shots,
      size,
      // Short of full and not waiting for more: something ended it here.
      cut: end < start + size && end <= hits.length,
      sizeMm,
      moa: sizeMm === null ? null : moa(sizeMm, distanceM),
      centre: {
        x: shots.reduce((sum, h) => sum + h.x, 0) / shots.length,
        y: shots.reduce((sum, h) => sum + h.y, 0) / shots.length,
      },
    });
    start = end;
  }
  return groups;
}

/** The group sight correction works from: the newest full one, else the newest. */
export const sightGroup = (groups: Group[]): Group | undefined =>
  groups.findLast((g) => g.hits.length === g.size) ?? groups.at(-1);

/** The hits to highlight on the video, and the number of the first one. Holes stay on the paper either way. */
export function highlighted(hits: Hit[], perGroup: number, lastGroupOnly: boolean, split: Split = {}) {
  if (!lastGroupOnly || hits.length === 0) return { hits, firstNumber: 1 };
  const { start } = groupHits(hits, perGroup, 1, split).at(-1)!;
  return { hits: hits.slice(start), firstNumber: start + 1 };
}
