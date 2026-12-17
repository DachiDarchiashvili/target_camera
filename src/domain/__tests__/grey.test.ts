import { describe, expect, it } from 'vitest';

import { estimateShift, findBlobs, meanOffset, type Grey } from '../grey';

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

describe('meanOffset', () => {
  it('median offset ignores a small dark spot', () => {
    const rnd = noise(1);
    const ref = paint(50, 50, () => 200);
    const frame = paint(50, 50, (x, y) =>
      x > 20 && x < 26 && y > 20 && y < 26 ? 30 : 170 + rnd() * 4,
    );
    const offset = meanOffset(ref, frame, 0, 0);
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
