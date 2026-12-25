import { describe, expect, it } from 'vitest';

import { quickVisible } from '../quickButtons';

const base = { tappedAt: 1000, now: 1000, busy: false, screenReader: false };

describe('quickVisible', () => {
  it('shows for 4 s after a touch', () => {
    expect(quickVisible(base)).toBe(true);
    expect(quickVisible({ ...base, now: 4999 })).toBe(true);
    expect(quickVisible({ ...base, now: 5000 })).toBe(false);
  });

  it('hides while busy, and before any tap', () => {
    expect(quickVisible({ ...base, busy: true })).toBe(false);
    expect(quickVisible({ ...base, tappedAt: null })).toBe(false);
  });

  it('stays with a screen reader', () => {
    expect(quickVisible({ ...base, tappedAt: null, screenReader: true })).toBe(true);
  });

  it('hides while busy even with a screen reader', () => {
    expect(quickVisible({ ...base, busy: true, screenReader: true })).toBe(false);
  });
});
