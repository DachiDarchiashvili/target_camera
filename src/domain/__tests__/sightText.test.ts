import { describe, expect, it } from 'vitest';

import { sightCorrection, type ClickValue } from '../sight';
import { describeCorrection } from '../sightText';

const MRAD: ClickValue = { unit: 'mrad', value: 0.1 };
const at = (centre: { x: number; y: number }, click = MRAD) =>
  describeCorrection(sightCorrection(centre, { x: 200, y: 200 }, 200, click), click);

describe('describeCorrection', () => {
  it('says how far, in cm, and which way', () => {
    expect(at({ x: 232, y: 211 }).miss).toBe('3.2 cm right, 1.1 cm low');
    expect(at({ x: 180, y: 190 }).miss).toBe('2.0 cm left, 1.0 cm high');
  });

  it('gives the angular error in mrad and MOA', () => {
    // 32 mm right, 11 mm low at 200 m: 0.16 / 0.055 mrad.
    expect(at({ x: 232, y: 211 }).angle).toBe('Off by 0.16 / 0.06 mrad (0.55 / 0.19 MOA)');
  });

  it('gives clicks towards the aim with the click value', () => {
    // 3.2 cm right at 0.1 mrad (20 mm) is 1.6 clicks, 1.1 cm low is 0.55 clicks.
    expect(at({ x: 232, y: 211 }).adjust).toBe('2 clicks LEFT, 1 click UP (0.1 mrad)');
    expect(at({ x: 232, y: 211 }, { unit: 'moa', value: 0.25 }).adjust).toBe(
      '2 clicks LEFT, 1 click UP (1/4 MOA)',
    );
  });

  it('leaves out an axis that needs no clicks', () => {
    expect(at({ x: 240, y: 201 }).adjust).toBe('2 clicks LEFT (0.1 mrad)');
  });

  it('says on target instead of 0 clicks', () => {
    expect(at({ x: 201, y: 199 }).adjust).toBe('On target, no change needed');
  });
});
