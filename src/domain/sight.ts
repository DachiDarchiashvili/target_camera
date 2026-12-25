import type { Point } from './geometry';
import { MM_PER_MOA_PER_M, type Group } from './grouping';
import type { Hit } from './hits';

/** One click of a scope turret: `value` mrad or MOA. */
export type ClickValue = { unit: 'mrad' | 'moa'; value: number };

export const CLICK_PRESETS: ClickValue[] = [
  { unit: 'mrad', value: 0.05 },
  { unit: 'mrad', value: 0.1 },
  { unit: 'moa', value: 0.125 },
  { unit: 'moa', value: 0.25 },
  { unit: 'moa', value: 0.5 },
  { unit: 'moa', value: 1 },
];

export const DEFAULT_CLICK: ClickValue = { unit: 'mrad', value: 0.1 };

const FRACTIONS: Record<number, string> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };

export const clickLabel = (c: ClickValue): string =>
  c.unit === 'mrad' ? `${c.value} mrad` : `${FRACTIONS[c.value] ?? c.value} MOA`;

/** Millimetres one click moves the point of impact at `distanceM` metres. */
export const clickSizeMm = (c: ClickValue, distanceM: number): number =>
  c.unit === 'mrad' ? c.value * distanceM : c.value * distanceM * MM_PER_MOA_PER_M;

/** Clicks that move the group centre onto the aim point. `right` and `low` are the error in mm. */
export function sightCorrection(centre: Point, aim: Point, distanceM: number, click: ClickValue) {
  const right = centre.x - aim.x;
  const low = centre.y - aim.y;
  const size = clickSizeMm(click, distanceM);
  const clicks = (mm: number) => Math.round(Math.abs(mm) / size);
  return {
    right,
    low,
    /** Angular error, positive right and low. */
    mrad: { x: right / distanceM, y: low / distanceM },
    moa: { x: right / (distanceM * MM_PER_MOA_PER_M), y: low / (distanceM * MM_PER_MOA_PER_M) },
    exact: { windage: Math.abs(right) / size, elevation: Math.abs(low) / size },
    windage: {
      clicks: clicks(right),
      direction: right > 0 ? ('LEFT' as const) : ('RIGHT' as const),
    },
    elevation: { clicks: clicks(low), direction: low > 0 ? ('UP' as const) : ('DOWN' as const) },
  };
}

/** From shot number `fromShot` on (counting from 0), the shooter aims at `point`. */
export type AimEntry = { fromShot: number; point: Point };

/**
 * An aim as it is kept: shots with a number (`Hit.id`) from `fromId` on were taken at `point`.
 * Numbers outlast deleting, undoing and reordering, which positions would not.
 */
export type AimMark = { fromId: number; point: Point };

const shotsBefore = (hits: Hit[], fromId: number) => hits.filter((h) => h.id < fromId).length;

/** The aims by position among `hits`, which is what grouping works from. */
export const aimPlan = (marks: AimMark[], hits: Hit[]): AimEntry[] =>
  marks.map(({ fromId, point }) => ({ fromShot: shotsBefore(hits, fromId), point }));

/** The shot indexes where a change of aim starts a new group. */
export const aimBreaks = (plan: AimEntry[]): number[] => plan.map((e) => e.fromShot);

/** The aim in force for the shot at index `shot`: the latest entry at or before it, else `fallback`. */
export function aimForShot(plan: AimEntry[], shot: number, fallback: Point): Point {
  return plan.findLast((e) => e.fromShot <= shot)?.point ?? fallback;
}

/**
 * Aims at `point` from the next shot on, numbered `nextId`. An aim that no shot was taken with is
 * replaced, and going back to the aim in force changes nothing. `fallback` is the aim before any.
 */
export function setAim(marks: AimMark[], hits: Hit[], nextId: number, point: Point, fallback: Point): AimMark[] {
  const used = marks.filter((m) => shotsBefore(hits, m.fromId) < hits.length);
  const inForce = used.at(-1)?.point ?? fallback;
  return inForce.x === point.x && inForce.y === point.y ? used : [...used, { fromId: nextId, point }];
}

/** The aims once numbering starts again: the last one carries on. */
export const carryAim = (marks: AimMark[]): AimMark[] =>
  marks.slice(-1).map(({ point }) => ({ fromId: 0, point }));

/** Each group with the aim it was shot at and its correction; null until the group has 2 shots. */
export function groupCorrections(
  groups: Group[],
  plan: AimEntry[],
  fallback: Point,
  distanceM: number,
  click: ClickValue,
) {
  return groups.map((group) => {
    const aim = aimForShot(plan, group.start, fallback);
    const correction =
      group.hits.length < 2 ? null : sightCorrection(group.centre, aim, distanceM, click);
    return { group, aim, correction };
  });
}
