import { describe, expect, it } from 'vitest';

import { groupHits } from '../grouping';
import {
  aimForShot,
  clickLabel,
  clickSizeMm,
  groupCorrections,
  nextAimShot,
  setAim,
  sightCorrection,
  type ClickValue,
} from '../sight';

const MRAD: ClickValue = { unit: 'mrad', value: 0.1 };
const QUARTER: ClickValue = { unit: 'moa', value: 0.25 };
const EIGHTH: ClickValue = { unit: 'moa', value: 0.125 };

describe('click sizes', () => {
  it('0.1 mrad is 20 mm at 200 m', () => expect(clickSizeMm(MRAD, 200)).toBeCloseTo(20));
  it('1/4 MOA is 14.5 mm at 200 m', () => expect(clickSizeMm(QUARTER, 200)).toBeCloseTo(14.545, 2));
  it('1/8 MOA is half of 1/4 MOA', () =>
    expect(clickSizeMm(EIGHTH, 300)).toBeCloseTo(clickSizeMm(QUARTER, 300) / 2));
  it('has readable labels', () => {
    expect(clickLabel(MRAD)).toBe('0.1 mrad');
    expect(clickLabel(QUARTER)).toBe('1/4 MOA');
    expect(clickLabel(EIGHTH)).toBe('1/8 MOA');
    expect(clickLabel({ unit: 'moa', value: 1 })).toBe('1 MOA');
    expect(clickLabel({ unit: 'mrad', value: 0.05 })).toBe('0.05 mrad');
  });
});

describe('sightCorrection angles', () => {
  it('reports the angular error in mrad and moa', () => {
    const c = sightCorrection({ x: 240, y: 180 }, { x: 200, y: 200 }, 200, MRAD);
    expect(c.mrad.x).toBeCloseTo(0.2); // 40 mm right at 200 m
    expect(c.mrad.y).toBeCloseTo(-0.1); // 20 mm high
    expect(c.moa.x).toBeCloseTo(40 / (200 * 0.2909), 3);
    expect(c.exact.windage).toBeCloseTo(2);
    expect(c.exact.elevation).toBeCloseTo(1);
  });
});

describe('aim plan', () => {
  const a = { x: 10, y: 10 };
  const b = { x: 20, y: 20 };
  const centre = { x: 0, y: 0 };

  it('nextAimShot is the next multiple of perGroup, or the same when a group just finished', () => {
    expect(nextAimShot(0, 5)).toBe(0);
    expect(nextAimShot(3, 5)).toBe(5);
    expect(nextAimShot(5, 5)).toBe(5);
    expect(nextAimShot(6, 5)).toBe(10);
  });

  it('aimForShot uses the latest entry at or before the shot', () => {
    const plan = [
      { fromShot: 0, point: a },
      { fromShot: 10, point: b },
    ];
    expect(aimForShot(plan, 0, centre)).toEqual(a);
    expect(aimForShot(plan, 9, centre)).toEqual(a);
    expect(aimForShot(plan, 10, centre)).toEqual(b);
    expect(aimForShot([], 3, centre)).toEqual(centre);
  });

  it('setAim replaces an entry with the same fromShot and keeps earlier ones', () => {
    const plan = setAim(setAim(setAim([], 0, b), 10, a), 10, b);
    expect(plan).toEqual([
      { fromShot: 0, point: b },
      { fromShot: 10, point: b },
    ]);
  });

  it('setAim drops aims planned for later shots, so an old one cannot come back', () => {
    expect(setAim([{ fromShot: 10, point: a }], 5, b)).toEqual([{ fromShot: 5, point: b }]);
  });
});

describe('groupCorrections', () => {
  const hit = (id: number, x: number, y: number) => ({ id, x, y });
  const hits = [
    hit(1, 110, 100),
    hit(2, 110, 100),
    hit(3, 300, 300),
    hit(4, 300, 300),
    hit(5, 400, 400),
  ];
  const groups = groupHits(hits, 2, 200);
  const plan = [
    { fromShot: 0, point: { x: 100, y: 100 } },
    { fromShot: 2, point: { x: 300, y: 300 } },
  ];

  it('gives each group its own aim', () => {
    const r = groupCorrections(groups, plan, 2, { x: 0, y: 0 }, 200, MRAD);
    expect(r.map((x) => x.aim)).toEqual([
      { x: 100, y: 100 },
      { x: 300, y: 300 },
      { x: 300, y: 300 },
    ]);
    expect(r[0].correction!.right).toBeCloseTo(10);
    expect(r[1].correction!.right).toBeCloseTo(0);
  });

  it('is null for a one-shot group', () => {
    const r = groupCorrections(groups, plan, 2, { x: 0, y: 0 }, 200, MRAD);
    expect(r[2].correction).toBeNull();
  });
});
