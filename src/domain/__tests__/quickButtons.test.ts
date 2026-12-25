import { describe, expect, it } from 'vitest';

import { quickPressable, quickVisible } from '../quickButtons';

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

describe('quickPressable', () => {
  it('lets the second tap of a double tap through after the buttons appear', () => {
    expect(quickPressable({ shownAt: 1000, now: 1000, screenReader: false })).toBe(false);
    expect(quickPressable({ shownAt: 1000, now: 1319, screenReader: false })).toBe(false);
    expect(quickPressable({ shownAt: 1000, now: 1320, screenReader: false })).toBe(true);
  });

  it('does not wait with a screen reader, or when no tap made them appear', () => {
    expect(quickPressable({ shownAt: 1000, now: 1000, screenReader: true })).toBe(true);
    expect(quickPressable({ shownAt: null, now: 0, screenReader: false })).toBe(true);
  });
});
