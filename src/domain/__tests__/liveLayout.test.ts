import { describe, expect, it } from 'vitest';

import { longestSide, targetWindow } from '../liveLayout';

describe('targetWindow', () => {
  it('is as on the design board on a 390 by 844 screen', () => {
    const { width, height } = targetWindow({ width: 390, height: 844 }, { top: 28, bottom: 0 });
    expect(width).toBe(358);
    expect(height).toBeCloseTo(429.6);
  });

  it('gets shorter on a short screen, so that a group card still fits', () => {
    const { height } = targetWindow({ width: 360, height: 640 }, { top: 24, bottom: 48 });
    expect(height).toBe(640 - 72 - 64 - 60 - 124);
  });

  it('never collapses', () => {
    expect(targetWindow({ width: 640, height: 360 }, { top: 24, bottom: 0 }).height).toBe(200);
  });
});

describe('longestSide', () => {
  const view = { width: 300, height: 400 };

  it('is limited by the width for a square and a wide target', () => {
    expect(longestSide({ width: 50, height: 50 }, view)).toBe(300);
    expect(longestSide({ width: 100, height: 50 }, view)).toBe(300);
  });

  it('is limited by the height for a tall target', () => {
    expect(longestSide({ width: 50, height: 100 }, view)).toBe(400);
  });
});
