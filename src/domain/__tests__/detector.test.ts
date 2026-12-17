import { describe, expect, it } from 'vitest';

import { createDetector, defaultConfig, gridFor, isMoved, step, type Detector } from '../detector';
import type { Grey } from '../grey';

function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296 - 0.5;
  };
}

const W = 80;
const H = 100;
type Dot = { x: number; y: number };

/** Light paper (200) with ±6 noise and dark round dots (diameter 8, level 40). */
function picture(
  dots: Dot[],
  rnd: () => number,
  o: { shift?: Dot; light?: number; block?: boolean } = {},
): Grey {
  const data = new Uint8Array(W * H);
  const sx = o.shift?.x ?? 0;
  const sy = o.shift?.y ?? 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = 200 + (o.light ?? 0) + rnd() * 12;
      for (const d of dots) {
        if ((x - sx - d.x) ** 2 + (y - sy - d.y) ** 2 <= 16) v = 40;
      }
      if (o.block && x > 20 && x < 60 && y > 20 && y < 80) v = 60;
      data[y * W + x] = Math.max(0, Math.min(255, v));
    }
  }
  return { width: W, height: H, data };
}

/** A detector that has finished learning from clean pictures. */
function learned(rnd: () => number): Detector {
  let d = createDetector(defaultConfig(8));
  for (let i = 0; i < d.config.referenceFrames; i++) d = step(d, picture([], rnd)).detector;
  return d;
}

/** A detector that learned from pictures that already hold `dots`. */
function learnedWith(dots: Dot[], rnd: () => number, maxShift = 3): Detector {
  let d = createDetector({ ...defaultConfig(8), maxShift });
  for (let i = 0; i < d.config.referenceFrames; i++) d = step(d, picture(dots, rnd)).detector;
  return d;
}

/** Runs `n` frames of the same dots; returns the detector and every hit reported. */
function run(d: Detector, dots: Dot[], n: number, rnd: () => number) {
  const hits: Dot[] = [];
  for (let i = 0; i < n; i++) {
    const r = step(d, picture(dots, rnd));
    d = r.detector;
    hits.push(...r.hits);
  }
  return { d, hits };
}

describe('detector', () => {
  it('learns a reference from the first frames and reports no hits on noise', () => {
    const rnd = noise(1);
    let d = createDetector(defaultConfig(8));
    expect(d.status).toBe('learning');
    for (let i = 0; i < d.config.referenceFrames; i++) {
      const r = step(d, picture([], rnd));
      d = r.detector;
      expect(r.hits).toEqual([]);
    }
    expect(d.status).toBe('watching');
    expect(run(d, [], 30, rnd).hits).toEqual([]);
  });

  it("reports one hit at the dot's centre after 4 frames, not before", () => {
    const rnd = noise(2);
    const d = learned(rnd);
    const dot = { x: 30, y: 40 };
    expect(run(d, [dot], 3, rnd).hits).toEqual([]);
    const { hits } = run(d, [dot], 4, rnd);
    expect(hits).toHaveLength(1);
    expect(Math.abs(hits[0].x - dot.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(hits[0].y - dot.y)).toBeLessThanOrEqual(1);
  });

  it('ignores a dot that vanishes after 2 frames', () => {
    const rnd = noise(3);
    let r = run(learned(rnd), [{ x: 30, y: 40 }], 2, rnd);
    r = { d: r.d, hits: [...r.hits, ...run(r.d, [], 10, rnd).hits] };
    expect(r.hits).toEqual([]);
  });

  it('does not report an accepted hole again', () => {
    const rnd = noise(4);
    const dot = { x: 30, y: 40 };
    const first = run(learned(rnd), [dot], 4, rnd);
    expect(first.hits).toHaveLength(1);
    expect(run(first.d, [dot], 20, rnd).hits).toEqual([]);
  });

  it('reports two dots as two hits, in the order they appeared', () => {
    const rnd = noise(5);
    const a = { x: 20, y: 30 };
    const b = { x: 55, y: 70 };
    const one = run(learned(rnd), [a], 5, rnd);
    const two = run(one.d, [a, b], 5, rnd);
    const all = [...one.hits, ...two.hits];
    expect(all).toHaveLength(2);
    expect(Math.abs(all[0].x - a.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(all[1].x - b.x)).toBeLessThanOrEqual(1);
  });
});

describe('robustness', () => {
  const dot = { x: 30, y: 40 };

  it('ignores a whole-picture brightness change of -30 levels', () => {
    const rnd = noise(6);
    let d = learned(rnd);
    for (let i = 0; i < 20; i++) {
      const r = step(d, picture([], rnd, { light: -30 }));
      d = r.detector;
      expect(r.hits).toEqual([]);
      expect(d.status).toBe('watching');
    }
    const hits: Dot[] = [];
    for (let i = 0; i < 4; i++) {
      const r = step(d, picture([dot], rnd, { light: -30 }));
      d = r.detector;
      hits.push(...r.hits);
    }
    expect(hits).toHaveLength(1);
  });

  it('does not repeat an accepted hit when the picture shifts by 2 px', () => {
    const rnd = noise(7);
    let d = learnedWith([dot], rnd, 4);
    for (let i = 0; i < 20; i++) {
      const r = step(d, picture([dot], rnd, { shift: { x: 3, y: 1 } }));
      d = r.detector;
      expect(r.hits).toEqual([]);
      expect(d.status).toBe('watching');
    }
  });

  it('pauses when more than 15% of pixels change and resumes after 4 steady frames', () => {
    const rnd = noise(8);
    let d = learned(rnd);
    for (let i = 0; i < 3; i++) d = step(d, picture([], rnd, { block: true })).detector;
    expect(d.status).toBe('paused');
    for (let i = 0; i < 3; i++) d = step(d, picture([], rnd)).detector;
    expect(d.status).toBe('paused');
    d = step(d, picture([], rnd)).detector;
    expect(d.status).toBe('watching');
  });

  it('still finds a hole that appeared while paused once the blob clears', () => {
    const rnd = noise(9);
    let d = learned(rnd);
    for (let i = 0; i < 3; i++) d = step(d, picture([], rnd, { block: true })).detector;
    const { hits } = run(d, [dot], 6, rnd);
    expect(hits).toHaveLength(1);
  });

  it('pauses when the best shift is at the search limit', () => {
    const rnd = noise(10);
    const dots = [dot, { x: 55, y: 70 }];
    let d = learnedWith(dots, rnd);
    for (let i = 0; i < 3; i++) {
      const r = step(d, picture(dots, rnd, { shift: { x: 4, y: 0 } }));
      d = r.detector;
      expect(r.hits).toEqual([]);
    }
    expect(d.status).toBe('paused');
  });
});

describe('moved target', () => {
  it('is not moved at first, but is once the picture stays steady yet different for 10 seconds', () => {
    const rnd = noise(11);
    let d = learned(rnd);
    for (let i = 0; i < 99; i++) d = step(d, picture([], rnd, { block: true })).detector;
    expect(d.status).toBe('paused');
    expect(isMoved(d)).toBe(false);
    for (let i = 0; i < 3; i++) d = step(d, picture([], rnd, { block: true })).detector;
    expect(isMoved(d)).toBe(true);
  });

  it('is not moved while the picture keeps changing, as when somebody walks about', () => {
    const rnd = noise(12);
    let d = learned(rnd);
    for (let i = 0; i < 300; i++) d = step(d, picture([], rnd, { block: i % 2 === 0 })).detector;
    expect(isMoved(d)).toBe(false);
  });

  it('stops being moved when the picture matches the reference again', () => {
    const rnd = noise(13);
    let d = learned(rnd);
    for (let i = 0; i < 110; i++) d = step(d, picture([], rnd, { block: true })).detector;
    expect(isMoved(d)).toBe(true);
    d = step(d, picture([], rnd)).detector;
    expect(isMoved(d)).toBe(false);
  });
});

describe('false alarms seen on the real camera', () => {
  /** Light paper with analytic discs, so they can sit at fractional positions. */
  function soft(
    rnd: () => number,
    discs: { x: number; y: number; r: number }[],
    at: { x: number; y: number } = { x: 0, y: 0 },
    shadow?: { x: number; y: number },
  ): Grey {
    const data = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let v = 200 + rnd() * 12;
        for (const d of discs) {
          const dist = Math.hypot(x - at.x - d.x, y - at.y - d.y);
          // One pixel of edge blur gives partial coverage, like a real lens.
          v = Math.min(v, 200 - 160 * Math.max(0, Math.min(1, d.r - dist + 0.5)));
        }
        if (shadow) v -= 45 * Math.exp(-((x - shadow.x) ** 2 + (y - shadow.y) ** 2) / 18);
        data[y * W + x] = Math.max(0, Math.min(255, v));
      }
    }
    return { width: W, height: H, data };
  }
  // Fine dark detail, like the coils of a notebook spiral.
  const coils = Array.from({ length: 7 }, (_, i) => ({ x: 8, y: 8 + i * 13, r: 2.5 }));

  it('ignores fine detail that moves by less than a pixel', () => {
    const rnd = noise(11);
    let d = createDetector(defaultConfig(8));
    for (let i = 0; i < d.config.referenceFrames; i++) d = step(d, soft(rnd, coils)).detector;
    for (let i = 0; i < 30; i++) {
      const r = step(d, soft(rnd, coils, { x: 0.6, y: 0.4 }));
      d = r.detector;
      expect(r.hits).toEqual([]);
    }
  });

  it('ignores a soft shadow that is only a little darker than its surroundings', () => {
    const rnd = noise(12);
    let d = learned(rnd);
    for (let i = 0; i < 12; i++) {
      const r = step(d, soft(rnd, [], undefined, { x: 40, y: 50 }));
      d = r.detector;
      expect(r.hits).toEqual([]);
    }
  });
});

describe('gridFor', () => {
  it('sizes the grid so a 6.5 mm hole is about 8 px', () => {
    expect(gridFor(105, 140, 6.5)).toEqual({ width: 129, height: 172 });
  });
  it('caps the long side at 400', () => {
    const g = gridFor(1000, 500, 6.5);
    expect(g.height).toBe(200);
    expect(g.width).toBe(400);
  });
});
