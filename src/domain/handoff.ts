import { bulletMm, caliberName, type CaliberId } from './calibers';
import { targetCentre, type Calibration } from './calibration';
import type { Point } from './geometry';
import { groupHits, MM_PER_MOA_PER_M, type SizeEntry } from './grouping';
import type { Hit } from './hits';
import { aimBreaks, aimForShot, type AimEntry } from './sight';

/** How far a point is from the aim. Right and up are positive; millimetres unless named. */
export type Offset = {
  rightMm: number;
  upMm: number;
  distanceMm: number;
  mrad: { right: number; up: number };
  moa: { right: number; up: number };
};

/** A position on the target (millimetres from its top-left) and its offset from the aim. */
export type Located = Point & Offset;
export type SnapshotShot = Located & { number: number };

export type Snapshot =
  | { version: 1; updatedAt: string; available: false }
  | {
      version: 1;
      updatedAt: string;
      available: true;
      distanceM: number;
      caliber: { name: string; bulletMm: number | null };
      target: { widthMm: number; heightMm: number };
      /** Where the last group was aimed, mm from the target's top-left (x right, y down). */
      aim: Point;
      /** The group of the newest shot, complete or not; null before the first shot. */
      group: null | {
        number: number;
        shotCount: number;
        perGroup: number;
        complete: boolean;
        centre: Located;
        sizeMm: number | null;
        moa: number | null;
        shots: SnapshotShot[];
      };
    };

type Input = {
  setup: { distanceM: number; caliberId: CaliberId; customMm: number | null } | null;
  calibration: Calibration | null;
  hits: Hit[];
  perGroup: number;
  aims: AimEntry[];
  sizes?: SizeEntry[];
  now: Date;
};

/** What Biallistics reads: the aim, the last group's shots, and every distance from the aim. */
export function handoffSnapshot({
  setup,
  calibration,
  hits,
  perGroup,
  aims,
  sizes,
  now,
}: Input): Snapshot {
  const updatedAt = now.toISOString();
  if (!setup || !calibration) return { version: 1, updatedAt, available: false };

  const widthMm = calibration.widthCm * 10;
  const heightMm = calibration.heightCm * 10;
  const centre = targetCentre(calibration);
  const group = groupHits(hits, perGroup, setup.distanceM, { breaks: aimBreaks(aims), sizes }).at(-1);
  const aim = aimForShot(aims, group ? group.start : hits.length, centre);

  const located = (p: Point): Located => {
    const rightMm = p.x - aim.x;
    const upMm = aim.y - p.y;
    const d = setup.distanceM;
    const moa = d * MM_PER_MOA_PER_M;
    return {
      x: p.x,
      y: p.y,
      rightMm,
      upMm,
      distanceMm: Math.hypot(rightMm, upMm),
      mrad: { right: rightMm / d, up: upMm / d },
      moa: { right: rightMm / moa, up: upMm / moa },
    };
  };

  return {
    version: 1,
    updatedAt,
    available: true,
    distanceM: setup.distanceM,
    caliber: {
      // Biallistics reads this, so it keeps its own wording for a custom diameter.
      name: setup.caliberId === 'custom' ? `${setup.customMm} mm bullet` : caliberName(setup.caliberId, setup.customMm),
      bulletMm: bulletMm(setup.caliberId, setup.customMm),
    },
    target: { widthMm, heightMm },
    aim,
    group: group
      ? {
          number: group.number,
          shotCount: group.hits.length,
          perGroup: group.size,
          complete: group.hits.length === group.size,
          centre: located(group.centre),
          sizeMm: group.sizeMm,
          moa: group.moa,
          shots: group.hits.map((h, i) => ({
            number: group.start + i + 1,
            ...located(h),
          })),
        }
      : null,
  };
}
