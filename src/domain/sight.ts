import type { Point } from './geometry';
import { MM_PER_MOA_PER_M } from './grouping';

export type ClickUnit = 'moa' | 'mrad';

export const clickSizeMm = (unit: ClickUnit, distanceM: number): number =>
  unit === 'moa' ? 0.25 * distanceM * MM_PER_MOA_PER_M : 0.1 * distanceM;

/** Clicks that move the group centre onto the aim point. `right` and `low` are the error in mm. */
export function sightCorrection(centre: Point, aim: Point, distanceM: number, unit: ClickUnit) {
  const right = centre.x - aim.x;
  const low = centre.y - aim.y;
  const clicks = (mm: number) => Math.round(Math.abs(mm) / clickSizeMm(unit, distanceM));
  return {
    right,
    low,
    windage: { clicks: clicks(right), direction: right > 0 ? ('LEFT' as const) : ('RIGHT' as const) },
    elevation: { clicks: clicks(low), direction: low > 0 ? ('UP' as const) : ('DOWN' as const) },
  };
}
