import { distance, type Point } from './geometry';
import type { Hit } from './hits';

/** Millimetres covered by one minute of angle at one metre. */
export const MM_PER_MOA_PER_M = 0.2909;

export const moa = (sizeMm: number, distanceM: number): number =>
  sizeMm / (distanceM * MM_PER_MOA_PER_M);

export type Group = {
  number: number;
  hits: Hit[];
  /** Widest centre-to-centre distance; null until there are two shots. */
  sizeMm: number | null;
  moa: number | null;
  centre: Point;
};

export function groupHits(hits: Hit[], perGroup: number, distanceM: number): Group[] {
  const groups: Group[] = [];
  for (let start = 0; start < hits.length; start += perGroup) {
    const shots = hits.slice(start, start + perGroup);
    const sizeMm =
      shots.length > 1
        ? Math.max(...shots.flatMap((a) => shots.map((b) => distance(a, b))))
        : null;
    groups.push({
      number: groups.length + 1,
      hits: shots,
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
