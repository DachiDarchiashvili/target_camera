import { describe, expect, it } from 'vitest';

import { parseRun, serializeRun, type SavedRun } from '@/domain/savedSessions';

const target = { width: 400, height: 400 };
const run: SavedRun = {
  hits: [{ id: 1, x: 10, y: 20 }, { id: 3, x: 30, y: 40 }],
  nextId: 4,
  strings: [{ target, hits: [{ id: 1, x: 5, y: 5 }] }],
  aims: [{ fromShot: 0, point: { x: 200, y: 180 } }],
  notes: 'windy',
  history: [
    {
      id: 'session-1',
      label: '5 Dec · 200 m',
      distanceM: 200,
      caliber: '6.5 Creedmoor',
      perGroup: 5,
      strings: [{ target, hits: [{ id: 1, x: 1, y: 2 }] }],
      notes: '',
      imageUri: 'file:///sessions/session-1.png',
    },
  ],
};

describe('saved run', () => {
  it('round-trips', () => {
    expect(parseRun(serializeRun(run))).toEqual(run);
  });

  it('gives nothing for missing, broken or other-version text', () => {
    expect(parseRun(null)).toEqual({});
    expect(parseRun('nope')).toEqual({});
    expect(parseRun('{"version":9}')).toEqual({});
  });

  it('keeps good parts and drops bad ones', () => {
    const text = JSON.stringify({
      version: 1,
      hits: [{ id: 1, x: 'a', y: 2 }],
      nextId: 2,
      strings: run.strings,
      aims: 'x',
      notes: 7,
      history: [run.history[0], { id: 'broken' }],
    });
    expect(parseRun(text)).toEqual({ strings: run.strings, history: run.history });
  });

  it('refuses hits whose next id would clash with an existing one', () => {
    const text = JSON.stringify({ version: 1, hits: run.hits, nextId: 2 });
    expect(parseRun(text)).toEqual({});
  });
});
