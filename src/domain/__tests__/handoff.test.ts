import { describe, expect, it } from 'vitest';

import type { Calibration } from '../calibration';
import { handoffSnapshot } from '../handoff';

const calibration: Calibration = {
  shape: 'square',
  handles: [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ],
  widthCm: 40,
  heightCm: 40,
};
const setup = { distanceM: 200, caliberId: '6.5cm' as const, customMm: null };
const now = new Date('2026-12-17T12:00:00.000Z');
const hit = (id: number, x: number, y: number) => ({ id, x, y });

const make = (over: Partial<Parameters<typeof handoffSnapshot>[0]> = {}) =>
  handoffSnapshot({ setup, calibration, hits: [], perGroup: 5, aims: [], now, ...over });

describe('handoffSnapshot', () => {
  it('is not available before setup and calibration', () => {
    expect(make({ setup: null })).toEqual({
      version: 1,
      updatedAt: now.toISOString(),
      available: false,
    });
    expect(make({ calibration: null })).toEqual({
      version: 1,
      updatedAt: now.toISOString(),
      available: false,
    });
  });

  it("has no group before the first shot and uses the next shot's aim", () => {
    const s = make({ aims: [{ fromShot: 0, point: { x: 150, y: 120 } }] });
    if (!s.available) throw new Error('expected available');
    expect(s.group).toBeNull();
    expect(s.aim).toEqual({ x: 150, y: 120 });
    expect(s.distanceM).toBe(200);
    expect(s.caliber).toEqual({ name: '6.5 Creedmoor', bulletMm: 6.7 });
    expect(s.target).toEqual({ widthMm: 400, heightMm: 400 });
  });

  it('defaults the aim to the target centre', () => {
    const s = make();
    if (!s.available) throw new Error('expected available');
    expect(s.aim).toEqual({ x: 200, y: 200 });
  });

  it('reports the last group with offsets right and up positive', () => {
    const s = make({
      hits: [hit(1, 110, 90), hit(2, 90, 110)],
      aims: [{ fromShot: 0, point: { x: 100, y: 100 } }],
    });
    if (!s.available || !s.group) throw new Error('expected a group');
    expect(s.group.shots[0]).toMatchObject({ number: 1, x: 110, y: 90, rightMm: 10, upMm: 10 });
    expect(s.group.shots[0].distanceMm).toBeCloseTo(Math.hypot(10, 10));
    expect(s.group.shots[1]).toMatchObject({ number: 2, rightMm: -10, upMm: -10 });
    expect(s.group.centre).toMatchObject({ x: 100, y: 100, rightMm: 0, upMm: 0, distanceMm: 0 });
    expect(s.group.sizeMm).toBeCloseTo(Math.hypot(20, 20));
  });

  it('converts offsets to mrad and moa at the distance', () => {
    const s = make({ hits: [hit(1, 140, 80)], aims: [{ fromShot: 0, point: { x: 100, y: 100 } }] });
    if (!s.available || !s.group) throw new Error('expected a group');
    const shot = s.group.shots[0]; // 40 mm right, 20 mm up at 200 m
    expect(shot.mrad.right).toBeCloseTo(0.2);
    expect(shot.mrad.up).toBeCloseTo(0.1);
    expect(shot.moa.right).toBeCloseTo(40 / (200 * 0.2909), 4);
  });

  it('marks a partial group incomplete and a full one complete', () => {
    const three = make({ hits: [hit(1, 1, 1), hit(2, 2, 2), hit(3, 3, 3)] });
    const five = make({ hits: [1, 2, 3, 4, 5].map((n) => hit(n, n, n)) });
    if (!three.available || !three.group || !five.available || !five.group) throw new Error('x');
    expect(three.group).toMatchObject({ number: 1, shotCount: 3, perGroup: 5, complete: false });
    expect(five.group).toMatchObject({ number: 1, shotCount: 5, complete: true });
  });

  it('uses the aim in force for the last group, not the latest aim', () => {
    // Group 1 has 5 shots at aim A; aim B was set for group 2, which has one shot.
    const hits = [1, 2, 3, 4, 5, 6].map((n) => hit(n, 100, 100));
    const s = make({
      hits,
      aims: [
        { fromShot: 0, point: { x: 10, y: 10 } },
        { fromShot: 5, point: { x: 90, y: 90 } },
      ],
    });
    if (!s.available || !s.group) throw new Error('expected a group');
    expect(s.group.number).toBe(2);
    expect(s.aim).toEqual({ x: 90, y: 90 });
    expect(s.group.shots).toHaveLength(1);
  });

  it('numbers shots overall', () => {
    const hits = [1, 2, 3, 4, 5, 6, 7].map((n) => hit(n, n, n));
    const s = make({ hits });
    if (!s.available || !s.group) throw new Error('expected a group');
    expect(s.group.shots.map((x) => x.number)).toEqual([6, 7]);
  });
});
