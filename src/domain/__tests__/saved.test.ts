import { describe, expect, it } from 'vitest';

import { parseSettings, serializeSettings, type SavedSettings } from '@/domain/saved';

const settings: SavedSettings = {
  setup: { distanceM: 200, caliberId: '6.5cm', customMm: null },
  calibration: {
    shape: 'rectangle',
    handles: [{ x: 1, y: 2 }, { x: 100, y: 2 }, { x: 100, y: 80 }, { x: 1, y: 80 }],
    widthCm: 50,
    heightCm: 40,
  },
  perGroup: 3,
  click: { unit: 'moa', value: 0.25 },
  lastGroupOnly: true,
};

describe('saved settings', () => {
  it('round-trips', () => {
    expect(parseSettings(serializeSettings(settings))).toEqual(settings);
  });

  it('gives nothing for missing or broken text', () => {
    expect(parseSettings(null)).toEqual({});
    expect(parseSettings('{oops')).toEqual({});
    expect(parseSettings('{"version":2}')).toEqual({});
  });

  it('drops only the parts that are invalid', () => {
    const bad = JSON.stringify({
      version: 1,
      setup: { distanceM: -5, caliberId: '6.5cm', customMm: null },
      calibration: { ...settings.calibration, widthCm: 0 },
      perGroup: 99,
      click: settings.click,
      lastGroupOnly: 'yes',
    });
    expect(parseSettings(bad)).toEqual({ click: settings.click });
  });

  it('needs a diameter for a custom caliber', () => {
    const text = JSON.stringify({ version: 1, setup: { distanceM: 100, caliberId: 'custom', customMm: null } });
    expect(parseSettings(text)).toEqual({});
  });
});
