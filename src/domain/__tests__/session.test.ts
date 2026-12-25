import { afterEach, describe, expect, it } from 'vitest';

import { caliberName, shownCaliber } from '@/domain/calibers';
import { handoffSnapshot } from '@/domain/handoff';
import { sessionTitle, type SessionRecord } from '@/domain/session';
import { setLanguage, t } from '@/i18n';
import { initialState, reducer } from '@/store/reducer';

afterEach(() => setLanguage('en'));

const when = new Date(2026, 11, 17, 9);
const session = (id: string, label = 'stored'): SessionRecord => ({
  id,
  label,
  distanceM: 200,
  caliber: '6.5 Creedmoor',
  perGroup: 5,
  strings: [],
  notes: '',
  imageUri: null,
});

describe('sessionTitle', () => {
  it('dates a saved session from its id', () => {
    expect(sessionTitle(session(`session-${when.getTime()}`))).toBe('17 Dec · 200 m');
  });
  it('words the date in the current language', () => {
    setLanguage('ka');
    expect(sessionTitle(session(`session-${when.getTime()}`))).toBe(`17 ${t('months.11')} · 200 მ`);
    expect(t('months.11')).toBe('დეკ');
  });
  it('words the running session', () => {
    expect(sessionTitle(session('current'))).toBe('Today · 200 m');
    setLanguage('ka');
    expect(sessionTitle(session('current'))).toBe('დღეს · 200 მ');
  });
  it('keeps the stored label of an unknown id', () => {
    expect(sessionTitle(session('old-1', '3 Jan · 100 m'))).toBe('3 Jan · 100 m');
  });
});

describe('custom caliber', () => {
  it('is its diameter, in the current language', () => {
    expect(caliberName('custom', 7)).toBe('7 mm');
    setLanguage('ka');
    expect(caliberName('custom', 7)).toBe('7 მმ');
    expect(caliberName('308', null)).toBe('.308 Winchester');
  });
  it('words a stored name, old or new, and leaves the others', () => {
    setLanguage('ka');
    expect(shownCaliber('7 mm')).toBe('7 მმ');
    expect(shownCaliber('7.62 mm bullet')).toBe('7.62 მმ');
    expect(shownCaliber('.22 LR')).toBe('.22 LR');
  });
});

describe('stored and handed-over data', () => {
  const setup = { distanceM: 200, caliberId: 'custom' as const, customMm: 7 };
  const calibration = {
    shape: 'square' as const,
    handles: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] as const,
    widthCm: 30,
    heightCm: 30,
    frame: { width: 100, height: 100 },
  };

  it('is stored in English whatever the language', () => {
    setLanguage('ka');
    let state = reducer(initialState, { type: 'setupSaved', setup });
    state = reducer(state, { type: 'calibrated', calibration: { ...calibration, handles: [...calibration.handles] } });
    state = reducer(state, { type: 'hitAdded', point: { x: 1, y: 1 } });
    state = reducer(state, { type: 'sessionFinished', id: `session-${when.getTime()}`, now: when.toISOString(), imageUri: null });
    expect(state.history[0]).toMatchObject({ label: '17 Dec · 200 m', caliber: '7 mm' });
  });
  it('is handed to Biallistics in its own English wording', () => {
    setLanguage('ka');
    const snapshot = handoffSnapshot({
      setup,
      calibration: { ...calibration, handles: [...calibration.handles] },
      hits: [],
      perGroup: 5,
      aims: [],
      now: when,
    });
    expect(snapshot.available && snapshot.caliber.name).toBe('7 mm bullet');
  });
});
