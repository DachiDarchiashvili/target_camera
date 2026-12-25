import { describe, expect, it } from 'vitest';

import type { Calibration } from '@/domain/calibration';
import { groupHits } from '@/domain/grouping';
import { aimPlan } from '@/domain/sight';
import { splitFor } from '@/domain/split';
import { currentSession, initialState, reducer, setupChangeAffectsShots, type Action } from '@/store/reducer';

const cal: Calibration = {
  shape: 'square',
  handles: [
    { x: 100, y: 100 },
    { x: 1100, y: 100 },
    { x: 1100, y: 1100 },
    { x: 100, y: 1100 },
  ],
  widthCm: 40,
  heightCm: 40,
};
const setup = { distanceM: 200, caliberId: '6.5cm' as const, customMm: null };

const run = (...actions: Action[]) => actions.reduce(reducer, initialState);
const ready = run({ type: 'setupSaved', setup }, { type: 'calibrated', calibration: cal });
const oneHit = reducer(ready, { type: 'hitDetected', framePoint: { x: 600, y: 600 } });

const aimAt = (x: number, y: number): Action => ({ type: 'aimSet', point: { x, y } });
const shot = (n: number): Action[] =>
  Array.from({ length: n }, () => ({ type: 'hitAdded', point: { x: 1, y: 1 } }) as Action);

describe('aim points', () => {
  const plan = (s: ReturnType<typeof run>) => aimPlan(s.aims, s.log.hits).map((e) => e.fromShot);
  const groupSizes = (s: ReturnType<typeof run>) =>
    groupHits(s.log.hits, s.perGroup, 200, splitFor(s.log.hits, s.aims, s.sizeMarks)).map((g) => g.hits.length);
  const play = (...actions: Action[]) => actions.reduce(reducer, ready);

  it('aimSet before any shot applies from shot 0', () => {
    expect(play(aimAt(5, 6)).aims).toEqual([{ fromId: 1, point: { x: 5, y: 6 } }]);
    expect(plan(play(aimAt(5, 6)))).toEqual([0]);
  });

  it('aimSet in the middle of a group starts a new group', () => {
    expect(groupSizes(play(...shot(3), aimAt(5, 6), ...shot(2)))).toEqual([3, 2]);
  });

  it('later groups are counted from where the new one started', () => {
    expect(groupSizes(play(...shot(2), aimAt(5, 6), ...shot(7)))).toEqual([2, 5, 2]);
  });

  it('aimSet twice before shooting replaces the first', () => {
    const s = play(...shot(3), aimAt(1, 1), aimAt(2, 2));
    expect(s.aims).toEqual([{ fromId: 4, point: { x: 2, y: 2 } }]);
  });

  it('going back to the aim in force before shooting does not end the group', () => {
    const s = play(aimAt(1, 1), ...shot(3), aimAt(2, 2), aimAt(1, 1), ...shot(2));
    expect(groupSizes(s)).toEqual([5]);
    expect(play(...shot(3), aimAt(200, 200), ...shot(2)).aims).toEqual([]);
  });

  it('undoing and deleting a shot keep the groups on their own side of the new aim', () => {
    const s = play(...shot(3), aimAt(5, 6), ...shot(2));
    const act = (...a: Action[]) => a.reduce(reducer, s);
    expect(groupSizes(act({ type: 'hitDeleted', id: 1 }))).toEqual([2, 2]);
    expect(groupSizes(act({ type: 'hitDeleted', id: 3 }, { type: 'undone' }))).toEqual([3, 2]);
    expect(groupSizes(act({ type: 'undone' }, { type: 'undone' }, { type: 'undone' }, ...shot(1)))).toEqual([2, 1]);
    expect(groupSizes(act({ type: 'hitReordered', id: 3, step: 1 }))).toEqual([3, 2]);
  });

  it('keeps the breaks with the shots once they are cleared', () => {
    const s = play(...shot(3), aimAt(5, 6), ...shot(2), { type: 'cleared' });
    expect(s.strings[0].breaks).toEqual([3]);
  });

  it('clear keeps the last aim as the aim from shot 0', () => {
    const s = [
      aimAt(1, 1),
      ...shot(5),
      aimAt(2, 2),
      ...shot(2),
      { type: 'cleared' } as Action,
    ].reduce(reducer, ready);
    expect(s.aims).toEqual([{ fromId: 0, point: { x: 2, y: 2 } }]);
  });

  it('clear with no aim set leaves none', () => {
    expect(reducer(ready, { type: 'cleared' }).aims).toEqual([]);
  });

  it('keeps the click value, default 0.1 mrad', () => {
    expect(ready.click).toEqual({ unit: 'mrad', value: 0.1 });
    const s = reducer(ready, { type: 'clickSet', click: { unit: 'moa', value: 0.25 } });
    expect(s.click).toEqual({ unit: 'moa', value: 0.25 });
  });
});

describe('changing the group size', () => {
  const size = (perGroup: number): Action => ({ type: 'perGroupChanged', perGroup });
  const play = (...actions: Action[]) => actions.reduce(reducer, ready);
  const sizes = (...actions: Action[]) => {
    const s = play(...actions);
    return groupHits(s.log.hits, s.perGroup, 200, splitFor(s.log.hits, s.aims, s.sizeMarks)).map(
      (g) => g.hits.length,
    );
  };

  it('ends a group that already has that many shots or more', () => {
    expect(sizes(...shot(4), size(3), ...shot(4))).toEqual([4, 3, 1]);
    expect(sizes(...shot(3), size(3), ...shot(1))).toEqual([3, 1]);
  });

  it('lets a shorter group fill up to the new size', () => {
    expect(sizes(...shot(3), size(4), ...shot(2))).toEqual([4, 1]);
    expect(sizes(...shot(3), size(7), ...shot(5))).toEqual([7, 1]);
  });

  it('leaves finished groups as they were', () => {
    expect(sizes(...shot(7), size(10))).toEqual([5, 2]);
    expect(sizes(...shot(7), size(2), ...shot(3))).toEqual([5, 2, 2, 1]);
    expect(sizes(...shot(5), size(10), ...shot(2))).toEqual([5, 2]);
  });

  it('counts only the final value of several presses', () => {
    expect(sizes(...shot(3), size(4), size(3), size(2), size(3), size(4), size(5), ...shot(3))).toEqual([5, 1]);
  });

  it('keeps the groups through undo and a change of aim', () => {
    expect(sizes(...shot(4), size(3), ...shot(1), { type: 'undone' }, ...shot(1))).toEqual([4, 1]);
    expect(sizes(...shot(3), aimAt(9, 9), ...shot(3), size(2), ...shot(1))).toEqual([3, 3, 1]);
  });

  it('keeps the groups of cleared targets', () => {
    const cleared = play(...shot(5), { type: 'cleared' }, size(3));
    expect(cleared.strings[0].sizes).toEqual([{ fromShot: 0, perGroup: 5 }]);
    const later = play(...shot(4), size(3), ...shot(1), { type: 'cleared' }, ...shot(1));
    expect(later.strings[0].sizes).toEqual([
      { fromShot: 0, perGroup: 5 },
      { fromShot: 4, perGroup: 3 },
    ]);
    expect(later.sizeMarks).toEqual([]);
  });
});

describe('new paper', () => {
  it.each([
    ['clear with hits', oneHit, { type: 'cleared' }],
    ['clear without hits', ready, { type: 'cleared' }],
    ['calibrate', ready, { type: 'calibrated', calibration: cal }],
    ['finish a session', oneHit, { type: 'sessionFinished', id: 'a', now: new Date().toISOString(), imageUri: null }],
  ] as [string, typeof ready, Action][])('%s asks for a new reference picture', (_name, before, action) => {
    expect(reducer(before, action).paper).toBe(before.paper + 1);
  });

  it('editing hits does not', () => {
    const s = [...shot(2), { type: 'undone' } as Action, { type: 'hitDeleted', id: 1 } as Action].reduce(reducer, ready);
    expect(s.paper).toBe(ready.paper);
  });
});

describe('changing the setup with shots on the board', () => {
  const farther = { ...setup, distanceM: 300 };

  it('needs a decision only when there are shots and something they depend on changed', () => {
    expect(setupChangeAffectsShots(oneHit, farther)).toBe(true);
    expect(setupChangeAffectsShots(oneHit, { ...setup, caliberId: '308' })).toBe(true);
    expect(setupChangeAffectsShots(oneHit, setup)).toBe(false);
    expect(setupChangeAffectsShots(ready, farther)).toBe(false);
  });

  it('counts shots cleared from the board earlier in the session', () => {
    expect(setupChangeAffectsShots(reducer(oneHit, { type: 'cleared' }), farther)).toBe(true);
  });

  it('a new session keeps the old shots at their old distance', () => {
    const s = [
      { type: 'sessionFinished', id: 'a', now: new Date().toISOString(), imageUri: null } as Action,
      { type: 'setupSaved', setup: farther } as Action,
    ].reduce(reducer, oneHit);
    expect(s.history[0]).toMatchObject({ distanceM: 200 });
    expect(s.setup!.distanceM).toBe(300);
    expect(s.log.hits).toEqual([]);
  });
});

describe('highlight setting', () => {
  it('highlights every shot at first, and can be limited to the last group', () => {
    expect(ready.lastGroupOnly).toBe(false);
    expect(reducer(ready, { type: 'lastGroupOnlySet', value: true }).lastGroupOnly).toBe(true);
  });

  it('survives clearing the board', () => {
    const s = [
      { type: 'lastGroupOnlySet', value: true } as Action,
      { type: 'cleared' } as Action,
    ].reduce(reducer, ready);
    expect(s.lastGroupOnly).toBe(true);
  });
});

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

  it('recalibrating saves hits at their old size and clears the aims', () => {
    const s = reducer(
      { ...oneHit, aims: [{ fromId: 0, point: { x: 1, y: 1 } }] },
      { type: 'calibrated', calibration: { ...cal, widthCm: 80 } },
    );
    expect(s.log.hits).toEqual([]);
    expect(s.strings).toEqual([{ target: { width: 400, height: 400 }, hits: oneHit.log.hits }]);
    expect(s.aims).toEqual([]);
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
    expect(session.imageUri).toBeNull();
  });

  it('finishes a session into history and starts a new one, keeping setup, calibration and aim', () => {
    const shot = reducer(reducer(oneHit, aimAt(3, 4)), { type: 'notesChanged', notes: 'windy' });
    const done = reducer(shot, { type: 'sessionFinished', id: 'a', now: new Date(2026, 11, 17, 12).toISOString(), imageUri: 'file:///a.png' });
    expect(done.history).toHaveLength(1);
    expect(done.history[0]).toMatchObject({ id: 'a', label: '17 Dec · 200 m', imageUri: 'file:///a.png', notes: 'windy', perGroup: 5 });
    expect(done.history[0].strings[0].hits).toHaveLength(1);
    expect(currentSession(done)).toBeNull();
    expect(done.notes).toBe('');
    expect(done.log.hits).toEqual([]);
    expect(done.setup).toEqual(setup);
    expect(done.calibration).toEqual(cal);
    expect(done.aims).toEqual([{ fromId: 0, point: { x: 3, y: 4 } }]);
  });

  it('ignores finishing when there are no shots, and deletes from history', () => {
    expect(reducer(ready, { type: 'sessionFinished', id: 'a', now: new Date().toISOString(), imageUri: null })).toBe(ready);
    const done = reducer(oneHit, { type: 'sessionFinished', id: 'a', now: new Date().toISOString(), imageUri: null });
    expect(reducer(done, { type: 'sessionDeleted', id: 'a' }).history).toEqual([]);
  });
});

describe('hit effect and stream audio settings', () => {
  it('shows hits without sound at first', () => {
    expect(ready.hitEffect).toBe('visual');
    expect(ready.streamAudio).toBe(false);
  });

  it('can be changed, and survive clearing the board', () => {
    const s = [
      { type: 'hitEffectSet', value: 'audio' } as Action,
      { type: 'streamAudioSet', value: true } as Action,
      { type: 'cleared' } as Action,
    ].reduce(reducer, ready);
    expect(s.hitEffect).toBe('audio');
    expect(s.streamAudio).toBe(true);
  });
});

describe('detected hit', () => {
  const point = { x: 1, y: 1 };
  const found = reducer(ready, { type: 'hitAdded', point, detected: true });

  it('remembers a detected hit', () => {
    expect(found.detectedId).toBe(1);
    expect(oneHit.detectedId).toBe(1);
  });

  it('ignores hits added by hand', () => {
    expect(reducer(ready, { type: 'hitAdded', point }).detectedId).toBeNull();
    expect(reducer(found, { type: 'hitAdded', point }).detectedId).toBe(1);
  });

  it.each([
    { type: 'undone' },
    { type: 'hitDeleted', id: 1 },
    { type: 'cleared' },
    { type: 'calibrated', calibration: cal },
    { type: 'sessionFinished', id: 'a', now: '2026-12-26T12:00:00Z', imageUri: null },
  ] as Action[])('is forgotten on $type', (action) => {
    expect(reducer(found, action).detectedId).toBeNull();
  });

  it('is kept while the hit stays on the board', () => {
    const moved = reducer(found, { type: 'hitMoved', id: 1, point: { x: 2, y: 2 } });
    expect(moved.detectedId).toBe(1);
    expect(reducer(moved, { type: 'undone' }).detectedId).toBe(1);
  });
});

describe('setup reset', () => {
  const reset: Action = { type: 'setupReset', id: 's1', now: '2026-12-26T10:00:00Z', imageUri: null };
  const withHits = [aimAt(3, 4), { type: 'notesChanged', notes: 'windy' } as Action].reduce(reducer, oneHit);

  it('saves the shots, then forgets the setup', () => {
    const next = reducer(withHits, reset);
    expect(next.history).toHaveLength(1);
    expect(next.history[0]).toMatchObject({ id: 's1', distanceM: 200, notes: 'windy' });
    expect(next.history[0].strings).toEqual([{ target: { width: 400, height: 400 }, hits: oneHit.log.hits }]);
    expect(next).toMatchObject({ setup: null, calibration: null, strings: [], aims: [], notes: '', detectedId: null });
    expect(next.log.hits).toEqual([]);
  });

  it('saves no empty session', () => {
    const next = reducer({ ...ready, notes: 'windy' }, reset);
    expect(next.history).toEqual([]);
    expect(next).toMatchObject({ setup: null, calibration: null, notes: '' });
  });

  it('keeps saved sessions and the shooter’s choices', () => {
    const saved = reducer(oneHit, { type: 'sessionFinished', id: 'old', now: '2026-12-25T10:00:00Z', imageUri: null });
    const next = reducer({ ...saved, perGroup: 4, hitEffect: 'off', streamAudio: true }, reset);
    expect(next).toMatchObject({ perGroup: 4, hitEffect: 'off', streamAudio: true, click: saved.click });
    expect(next.history).toEqual(saved.history);
  });
});

describe('language', () => {
  it('is null until chosen', () => {
    expect(initialState.language).toBeNull();
  });

  it('is stored when chosen', () => {
    expect(run({ type: 'languageSet', language: 'ka' }).language).toBe('ka');
  });

  it('is kept by a reset', () => {
    const chosen = reducer(oneHit, { type: 'languageSet', language: 'ka' });
    const reset = reducer(chosen, { type: 'setupReset', id: 's', now: '2026-12-26T10:00:00Z', imageUri: null });
    expect(reset.language).toBe('ka');
    expect(reset.setup).toBeNull();
  });
});
