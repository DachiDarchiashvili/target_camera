import { describe, expect, it } from 'vitest';

import { bulletMm } from '@/domain/calibers';
import { groupHits, highlighted, moa, sightGroup } from '@/domain/grouping';
import { addHit, deleteHit, emptyLog, moveHit, pickHit, reorderHit, undo } from '@/domain/hits';
import { parsePositive } from '@/domain/input';
import { bestMoa, sessionLabel, shotCount } from '@/domain/session';
import { sightCorrection, type ClickValue } from '@/domain/sight';

const three = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 0, y: 20 },
].reduce(addHit, emptyLog);

describe('number input', () => {
  it.each([
    ['40,5', 40.5],
    ['200', 200],
    [' 7 ', 7],
  ])('reads %s', (text, n) => {
    expect(parsePositive(text)).toBe(n);
  });

  it.each(['', '0', '-3', 'abc', '4,0,1', 'Infinity'])('rejects %j', (text) => {
    expect(parsePositive(text)).toBeNull();
  });
});

describe('calibers', () => {
  it('resolves bullet diameters', () => {
    expect(bulletMm('6.5cm', null)).toBe(6.7);
    expect(bulletMm('custom', 7.2)).toBe(7.2);
    expect(bulletMm('custom', null)).toBeNull();
  });
});

describe('hit log', () => {
  it('reorders, moves and deletes with undo', () => {
    const [a, b] = three.hits;
    expect(reorderHit(three, b.id, -1).hits[0].id).toBe(b.id);
    expect(reorderHit(three, a.id, -1)).toBe(three);
    expect(moveHit(three, a.id, { x: 5, y: 6 }).hits[0]).toEqual({ id: a.id, x: 5, y: 6 });
    const cut = deleteHit(three, a.id);
    expect(cut.hits).toHaveLength(2);
    expect(undo(cut).hits).toEqual(three.hits);
    expect(undo(emptyLog)).toBe(emptyLog);
  });

  it('never reuses ids', () => {
    const cut = deleteHit(three, three.hits[2].id);
    expect(addHit(cut, { x: 1, y: 1 }).hits.at(-1)!.id).toBeGreaterThan(three.hits[2].id);
  });

  it('cycles between overlapping hits', () => {
    const hits = [
      { id: 1, x: 50, y: 50 },
      { id: 2, x: 51, y: 50 },
    ];
    const first = pickHit(hits, { x: 50, y: 50 }, 22, null);
    const second = pickHit(hits, { x: 50, y: 50 }, 22, first);
    expect(second).not.toBe(first);
    expect(pickHit(hits, { x: 50, y: 50 }, 22, second)).toBe(first);
    expect(pickHit(hits, { x: 200, y: 200 }, 22, null)).toBeNull();
  });
});

describe('groups', () => {
  it('groups in firing order', () => {
    const g = groupHits(three.hits, 2, 200);
    expect(g.map((x) => x.hits.length)).toEqual([2, 1]);
    expect(g[0].sizeMm).toBe(10);
    expect(g[0].centre).toEqual({ x: 5, y: 0 });
    expect(g[1].moa).toBeNull();
    expect(moa(58.18, 200)).toBeCloseTo(1, 3);
  });

  it('corrects from the newest full group, else the newest group', () => {
    expect(sightGroup(groupHits(three.hits, 2, 200), 2)!.number).toBe(1);
    expect(sightGroup(groupHits(three.hits, 5, 200), 5)!.number).toBe(1);
    expect(sightGroup([], 5)).toBeUndefined();
  });
});

describe('highlighted hits', () => {
  const hits = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, x: i, y: i }));

  it('shows every hit when not limited to the last group', () => {
    expect(highlighted(hits, 5, false)).toEqual({ hits, firstNumber: 1 });
  });

  it('shows only the last group, numbered from its first shot', () => {
    const r = highlighted(hits, 5, true);
    expect(r.hits.map((h) => h.id)).toEqual([6, 7]);
    expect(r.firstNumber).toBe(6);
  });

  it('keeps a just-finished group highlighted until the next shot', () => {
    const r = highlighted(hits.slice(0, 5), 5, true);
    expect(r.hits).toHaveLength(5);
    expect(r.firstNumber).toBe(1);
  });

  it('shows nothing before the first shot', () => {
    expect(highlighted([], 5, true)).toEqual({ hits: [], firstNumber: 1 });
  });
});

describe('sight correction', () => {
  const MOA: ClickValue = { unit: 'moa', value: 0.25 };
  const MRAD: ClickValue = { unit: 'mrad', value: 0.1 };
  const at = (click: ClickValue) =>
    sightCorrection({ x: 244, y: 264 }, { x: 200, y: 200 }, 200, click);

  it('gives clicks towards the aim point', () => {
    expect(at(MOA).windage).toEqual({ clicks: 3, direction: 'LEFT' });
    expect(at(MOA).elevation).toEqual({ clicks: 4, direction: 'UP' });
    expect(at(MRAD).windage.clicks).toBe(2);
    expect(at(MRAD).elevation.clicks).toBe(3);
  });

  it('flips the directions for a high left group', () => {
    const c = sightCorrection({ x: 100, y: 100 }, { x: 200, y: 200 }, 200, MOA);
    expect(c.windage.direction).toBe('RIGHT');
    expect(c.elevation.direction).toBe('DOWN');
  });
});

const base = {
  id: 's',
  label: 'x',
  distanceM: 200,
  caliber: '6.5 Creedmoor',
  perGroup: 5,
  strings: [],
  notes: '',
  imageUri: null,
};

describe('sessions', () => {
  it('counts shots across strings and labels a session by its date', () => {
    const target = { width: 400, height: 400 };
    const hits = [{ id: 1, x: 0, y: 0 }];
    const session = { ...base, strings: [{ target, hits }, { target, hits }] };
    expect(shotCount(session)).toBe(2);
    expect(sessionLabel(new Date(2026, 11, 5, 9), 300)).toBe('5 Dec · 300 m');
  });

  it('takes the best group across strings', () => {
    const target = { width: 400, height: 400 };
    const session = {
      ...base,
      distanceM: 200,
      strings: [
        { target, hits: three.hits },
        {
          target,
          hits: [
            { id: 1, x: 0, y: 0 },
            { id: 2, x: 4, y: 0 },
          ],
        },
      ],
    };
    expect(bestMoa(session, 5)).toBeCloseTo(moa(4, 200), 6);
    expect(bestMoa({ ...session, strings: [] }, 5)).toBeNull();
  });
});
