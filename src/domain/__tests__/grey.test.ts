import { describe, expect, it } from 'vitest';

import { estimateShift, findBlobs, medianOffset, type Grey } from '../grey';

/** Small deterministic noise, so tests do not depend on Math.random. */
function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296 - 0.5;
  };
}

function paint(width: number, height: number, f: (x: number, y: number) => number): Grey {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = f(x, y);
  return { width, height, data };
}

/** A textured picture, so shifts can be told apart. */
const texture = (x: number, y: number) => 120 + 60 * Math.sin(x * 0.7) * Math.cos(y * 0.5);

describe('estimateShift', () => {
  it('finds a shift of (2,-1)', () => {
    const ref = paint(60, 60, texture);
    const frame = paint(60, 60, (x, y) => texture(x - 2, y + 1));
    const { dx, dy, atEdge } = estimateShift(ref, frame, 3);
    expect({ dx, dy }).toEqual({ dx: 2, dy: -1 });
    expect(atEdge).toBe(false);
  });

  it('reports atEdge when the best shift is the limit', () => {
    const ref = paint(60, 60, texture);
    const frame = paint(60, 60, (x, y) => texture(x - 3, y));
    const r = estimateShift(ref, frame, 3);
    expect(r.dx).toBe(3);
    expect(r.atEdge).toBe(true);
  });
});

/** The straightforward search over every pixel, to compare the quick one with. */
function slowShift(ref: Grey, frame: Grey, max: number) {
  let best = { dx: 0, dy: 0, cost: Infinity };
  for (let dy = -max; dy <= max; dy++) {
    for (let dx = -max; dx <= max; dx++) {
      let sum = 0;
      let n = 0;
      for (let y = Math.max(0, -dy); y < Math.min(ref.height, ref.height - dy); y++) {
        for (let x = Math.max(0, -dx); x < Math.min(ref.width, ref.width - dx); x++) {
          sum += Math.abs(ref.data[y * ref.width + x] - frame.data[(y + dy) * ref.width + x + dx]);
          n++;
        }
      }
      if (sum / n < best.cost) best = { dx, dy, cost: sum / n };
    }
  }
  return best;
}

describe('estimateShift on target pictures', () => {
  // Pale paper with noise, two thin rings and a few holes: little to hold on to.
  const target = (rnd: () => number, sx: number, sy: number) =>
    paint(200, 160, (x, y) => {
      const r = Math.hypot(x - sx - 100, y - sy - 80);
      const hole = [[60, 50], [130, 90], [90, 120]].some(([hx, hy]) => Math.hypot(x - sx - hx, y - sy - hy) < 4);
      return (hole ? 40 : (r > 40 && r < 42) || (r > 65 && r < 67) ? 60 : 200) + rnd() * 12;
    });

  it('agrees with a search over every pixel for every shift', () => {
    const rnd = noise(9);
    const ref = target(rnd, 0, 0);
    for (let sy = -3; sy <= 3; sy++) {
      for (let sx = -3; sx <= 3; sx++) {
        const frame = target(rnd, sx, sy);
        const slow = slowShift(ref, frame, 3);
        const quick = estimateShift(ref, frame, 3);
        expect({ dx: quick.dx, dy: quick.dy }).toEqual({ dx: slow.dx, dy: slow.dy });
        if (sx || sy) expect(quick.gain).toBeGreaterThan(0.3);
      }
    }
  });

  it('is not fooled by stripes that line up with the sampling', () => {
    const stripes = (x: number, y: number) => (x % 4 === 0 ? 80 : 200) + (y % 8 === 0 ? -40 : 0);
    const ref = paint(120, 120, stripes);
    const frame = paint(120, 120, (x, y) => stripes(x - 1 + 8, y + 1));
    expect(estimateShift(ref, frame, 3)).toMatchObject({ dx: 1, dy: -1 });
  });

  it('claims no gain on plain paper', () => {
    const rnd = noise(10);
    const plain = () => paint(200, 160, () => 200 + rnd() * 12);
    expect(estimateShift(plain(), plain(), 3).gain).toBeLessThan(0.3);
  });

  it('looks at far fewer pixels than a full search', () => {
    const ref = paint(400, 400, texture);
    let reads = 0;
    const counted: Grey = {
      ...ref,
      data: new Proxy(ref.data, { get: (d, k) => (reads++, d[k as unknown as number]) }),
    };
    estimateShift(ref, counted, 3);
    expect(reads).toBeLessThan((49 * 400 * 400) / 8);
  });
});

describe('medianOffset', () => {
  it('median offset ignores a small dark spot', () => {
    const rnd = noise(1);
    const ref = paint(50, 50, () => 200);
    const frame = paint(50, 50, (x, y) =>
      x > 20 && x < 26 && y > 20 && y < 26 ? 30 : 170 + rnd() * 4,
    );
    const offset = medianOffset(ref, frame, 0, 0);
    expect(offset).toBeGreaterThanOrEqual(29);
    expect(offset).toBeLessThanOrEqual(31);
  });
});

describe('findBlobs', () => {
  it('returns centroid, area and box of two separate squares', () => {
    const w = 30;
    const mask = new Uint8Array(w * 20);
    const fill = (x0: number, y0: number, n: number) => {
      for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) mask[y * w + x] = 1;
    };
    fill(2, 3, 4);
    fill(20, 10, 3);
    const blobs = findBlobs(mask, w, 20).sort((a, b) => a.x - b.x);
    expect(blobs).toHaveLength(2);
    expect(blobs[0]).toEqual({ x: 3.5, y: 4.5, area: 16, width: 4, height: 4 });
    expect(blobs[1]).toEqual({ x: 21, y: 11, area: 9, width: 3, height: 3 });
  });

  it('does not join diagonal neighbours', () => {
    const mask = new Uint8Array(4 * 4);
    mask[0] = 1;
    mask[5] = 1;
    expect(findBlobs(mask, 4, 4)).toHaveLength(2);
  });
});
