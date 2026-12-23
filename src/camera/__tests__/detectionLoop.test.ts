import { afterEach, describe, expect, it } from 'vitest';

import { startDetection, type Detection } from '@/camera/detectionLoop';
import type { Calibration, Warp } from '@/domain/calibration';
import type { Point } from '@/domain/geometry';
import type { Grey } from '@/domain/grey';

const calibration: Calibration = {
  shape: 'rectangle',
  handles: [{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 600 }, { x: 0, y: 600 }],
  widthCm: 15,
  heightCm: 10,
};
const RADIUS = 3.35;

/** What the native side would deliver: every grid pixel averages the paper it covers. */
function photograph({ outWidth, outHeight }: Warp, holes: Point[]): Grey {
  const mm = { x: 150 / outWidth, y: 100 / outHeight };
  const data = new Uint8Array(outWidth * outHeight).fill(200);
  for (const h of holes) {
    for (let y = 0; y < outHeight; y++) {
      for (let x = 0; x < outWidth; x++) {
        let sum = 0;
        for (const a of [1, 3, 5]) {
          for (const b of [1, 3, 5]) sum += Math.hypot((x + a / 6) * mm.x - h.x, (y + b / 6) * mm.y - h.y) <= RADIUS ? 40 : 200;
        }
        if (sum < 1800) data[y * outWidth + x] = sum / 9;
      }
    }
  }
  return { width: outWidth, height: outHeight, data };
}

const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

function watch() {
  const t = { holes: [] as Point[], fail: false, held: false, hits: [] as Point[], seen: [] as Detection[], grabs: 0, stop: () => {} };
  t.stop = startDetection({
    calibration,
    caliberMm: 6.7,
    frameMs: 1,
    errorMs: 1,
    held: () => t.held,
    grab: async (warp) => {
      t.grabs++;
      if (t.fail) throw new Error('No new picture');
      return photograph(warp, t.holes);
    },
    onHit: (p) => t.hits.push(p),
    onChange: (d) => t.seen.push(d),
  });
  stops.push(t.stop);
  const frames = async (n: number) => {
    const until = t.grabs + n;
    while (t.grabs < until) await new Promise((r) => setTimeout(r, 1));
  };
  return { t, frames };
}

describe('detection loop', () => {
  it('reports a new hole where it is, without a half-pixel slant', async () => {
    const { t, frames } = watch();
    await frames(8);
    const holes = [{ x: 40, y: 30 }, { x: 101.3, y: 62.7 }, { x: 77.7, y: 81.1 }];
    t.holes = holes;
    await frames(8);
    expect(t.hits).toHaveLength(3);
    const off = (axis: 'x' | 'y') =>
      t.hits.reduce((sum, h) => {
        const near = holes.reduce((a, b) => (Math.hypot(a.x - h.x, a.y - h.y) < Math.hypot(b.x - h.x, b.y - h.y) ? a : b));
        return sum + h[axis] - near[axis];
      }, 0) / 3;
    expect(Math.abs(off('x'))).toBeLessThan(0.15);
    expect(Math.abs(off('y'))).toBeLessThan(0.15);
  });

  it('keeps its reference over missing pictures, so a hole made meanwhile still counts once', async () => {
    const { t, frames } = watch();
    await frames(8);
    t.fail = true;
    await frames(3);
    expect(t.seen.at(-1)).toMatchObject({ error: 'No new picture' });
    t.holes = [{ x: 50, y: 50 }];
    t.fail = false;
    await frames(12);
    expect(t.hits).toHaveLength(1);
    expect(t.seen.at(-1)).toEqual({ status: 'watching', error: null, moved: false });
  });

  it('looks at nothing while held, then goes on with the same reference', async () => {
    const { t, frames } = watch();
    await frames(8);
    t.held = true;
    await new Promise((r) => setTimeout(r, 10));
    const grabs = t.grabs;
    await new Promise((r) => setTimeout(r, 20));
    expect(t.grabs).toBe(grabs);
    t.holes = [{ x: 50, y: 50 }];
    t.held = false;
    await frames(12);
    expect(t.hits).toHaveLength(1);
  });

  it('takes no more pictures once stopped', async () => {
    const { t, frames } = watch();
    await frames(3);
    t.stop();
    const grabs = t.grabs;
    await new Promise((r) => setTimeout(r, 20));
    expect(t.grabs).toBe(grabs);
  });
});
