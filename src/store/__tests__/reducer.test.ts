import { describe, expect, it } from 'vitest';

import type { Calibration } from '@/domain/calibration';
import { currentSession, initialState, reducer, type Action } from '@/store/reducer';

const cal: Calibration = {
  shape: 'square',
  handles: [{ x: 100, y: 100 }, { x: 1100, y: 100 }, { x: 1100, y: 1100 }, { x: 100, y: 1100 }],
  widthCm: 40,
  heightCm: 40,
};
const setup = { distanceM: 200, caliberId: '6.5cm' as const, customMm: null };

const run = (...actions: Action[]) => actions.reduce(reducer, initialState);
const ready = run({ type: 'setupSaved', setup }, { type: 'calibrated', calibration: cal });
const oneHit = reducer(ready, { type: 'hitDetected', framePoint: { x: 600, y: 600 } });

describe('app state', () => {
  it('maps a detected hit onto the target', () => {
    expect(oneHit.log.hits[0].x).toBeCloseTo(200, 6);
    expect(oneHit.log.hits[0].y).toBeCloseTo(200, 6);
  });

  it('ignores hits before calibration', () => {
    const s = run({ type: 'hitDetected', framePoint: { x: 1, y: 1 } });
    expect(s.log.hits).toEqual([]);
  });

  it('clear keeps calibration, saves the string and cannot be undone', () => {
    const s = reducer(reducer(oneHit, { type: 'cleared' }), { type: 'undone' });
    expect(s.log.hits).toEqual([]);
    expect(s.strings).toHaveLength(1);
    expect(s.strings[0].target).toEqual({ width: 400, height: 400 });
    expect(s.calibration).toEqual(cal);
  });

  it('clear with no hits adds no string', () => {
    expect(reducer(ready, { type: 'cleared' }).strings).toEqual([]);
  });

  it('recalibrating saves hits at their old size and resets the aim', () => {
    const s = reducer(
      { ...oneHit, aim: { x: 1, y: 1 } },
      { type: 'calibrated', calibration: { ...cal, widthCm: 80 } },
    );
    expect(s.log.hits).toEqual([]);
    expect(s.strings).toEqual([{ target: { width: 400, height: 400 }, hits: oneHit.log.hits }]);
    expect(s.aim).toBeNull();
  });

  it('keeps shots per group between 2 and 20', () => {
    expect(run({ type: 'perGroupChanged', perGroup: 1 }).perGroup).toBe(2);
    expect(run({ type: 'perGroupChanged', perGroup: 99 }).perGroup).toBe(20);
  });

  it('builds the current session from cleared and live hits', () => {
    expect(currentSession(ready)).toBeNull();
    const s = reducer(reducer(oneHit, { type: 'cleared' }), {
      type: 'hitAdded',
      point: { x: 10, y: 10 },
    });
    const session = currentSession(s)!;
    expect(session.label).toBe('Today · 200 m');
    expect(session.caliber).toBe('6.5 Creedmoor');
    expect(session.strings.map((x) => x.hits.length)).toEqual([1, 1]);
    expect(session.example).toBe(false);
  });
});
