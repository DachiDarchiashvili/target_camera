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
  /** A new aim ended it before it was full. */
  cut: boolean;
  /** Widest centre-to-centre distance; null until there are two shots. */
  sizeMm: number | null;
  moa: number | null;
  centre: Point;
};

/** Where the group that starts at `start` ends: after `perGroup` shots, or at an earlier break. */
const groupEnd = (start: number, perGroup: number, breaks: number[]) =>
  Math.min(start + perGroup, ...breaks.filter((b) => b > start));

/** Splits the shots into groups of `perGroup`; a shot index in `breaks` starts a new group early. */
export function groupHits(hits: Hit[], perGroup: number, distanceM: number, breaks: number[] = []): Group[] {
  const groups: Group[] = [];
  for (let start = 0; start < hits.length; start = groupEnd(start, perGroup, breaks)) {
    const end = groupEnd(start, perGroup, breaks);
    const shots = hits.slice(start, end);
    const sizeMm =
      shots.length > 1 ? Math.max(...shots.flatMap((a) => shots.map((b) => distance(a, b)))) : null;
    groups.push({
      number: groups.length + 1,
      start,
      hits: shots,
      cut: end < start + perGroup && breaks.includes(end) && end <= hits.length,
      sizeMm,
      moa: sizeMm === null ? null : moa(sizeMm, distanceM),
      centre: {
        x: shots.reduce((sum, h) => sum + h.x, 0) / shots.length,
        y: shots.reduce((sum, h) => sum + h.y, 0) / shots.length,
      },
    });
  }
  return groups;
}

/** The group sight correction works from: the newest full one, else the newest. */
export const sightGroup = (groups: Group[], perGroup: number): Group | undefined =>
  groups.findLast((g) => g.hits.length === perGroup) ?? groups.at(-1);

/** The hits to highlight on the video, and the number of the first one. Holes stay on the paper either way. */
export function highlighted(hits: Hit[], perGroup: number, lastGroupOnly: boolean, breaks: number[] = []) {
  if (!lastGroupOnly || hits.length === 0) return { hits, firstNumber: 1 };
  let start = 0;
  while (groupEnd(start, perGroup, breaks) < hits.length) start = groupEnd(start, perGroup, breaks);
  return { hits: hits.slice(start), firstNumber: start + 1 };
}
