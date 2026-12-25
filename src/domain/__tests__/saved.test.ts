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
  hitEffect: 'audio',
  streamAudio: true,
  language: 'ka',
};

describe('saved settings', () => {
  it('round-trips', () => {
    expect(parseSettings(serializeSettings(settings))).toEqual(settings);
  });

  it('keeps the picture size the calibration was made on, and drops a bad one', () => {
    const frame = { width: 2560, height: 1440 };
    const sized = { ...settings, calibration: { ...settings.calibration!, frame } };
    expect(parseSettings(serializeSettings(sized)).calibration!.frame).toEqual(frame);
    const bad = JSON.parse(serializeSettings(sized));
    bad.calibration.frame = { width: 0, height: 'x' };
    expect(parseSettings(JSON.stringify(bad)).calibration).toEqual(settings.calibration);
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

  it('loads v2.0.0 settings without the new fields', () => {
    expect(parseSettings('{"version":1,"perGroup":4}')).toEqual({ perGroup: 4 });
  });

  it('ignores a nonsense hit effect', () => {
    expect(parseSettings('{"version":1,"hitEffect":"loud","streamAudio":"yes"}')).toEqual({});
  });

  it('keeps the new settings', () => {
    expect(parseSettings('{"version":1,"hitEffect":"audio","streamAudio":true}')).toEqual({
      hitEffect: 'audio',
      streamAudio: true,
    });
  });

  it('ignores a language the app does not have', () => {
    expect(parseSettings('{"version":1,"language":"xx"}')).toEqual({});
  });

  it('keeps no language before one is chosen', () => {
    expect(parseSettings(serializeSettings({ ...settings, language: null }))).not.toHaveProperty('language');
  });
});
