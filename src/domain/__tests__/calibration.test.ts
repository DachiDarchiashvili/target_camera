import { describe, expect, it } from 'vitest';

import {
  defaultHandles,
  fitsFrame,
  positionGuides,
  frameToTarget,
  moveHandle,
  pixelsPerHole,
  targetPoints,
  warpFor,
  type Calibration,
} from '@/domain/calibration';
import { applyHomography, invert, type Quad } from '@/domain/geometry';

const sq: Quad = [{ x: 100, y: 100 }, { x: 1100, y: 100 }, { x: 1100, y: 1100 }, { x: 100, y: 1100 }];
const cal: Calibration = { shape: 'square', handles: sq, widthCm: 40, heightCm: 40 };
const frame = { width: 2560, height: 2780 };

describe('calibration', () => {
  it('maps skewed corners to the true rectangle', () => {
    const handles: Quad = [{ x: 82, y: 66 }, { x: 276, y: 44 }, { x: 294, y: 272 }, { x: 62, y: 236 }];
    const h = frameToTarget({ shape: 'rectangle', handles, widthCm: 30, heightCm: 40 });
    targetPoints('rectangle', 300, 400).forEach((want, i) => {
      const got = applyHomography(h, handles[i]);
      expect(got.x).toBeCloseTo(want.x, 6);
      expect(got.y).toBeCloseTo(want.y, 6);
    });
    const back = applyHomography(invert(h), applyHomography(h, { x: 150, y: 150 }));
    expect(back.x).toBeCloseTo(150, 6);
  });

  it('places circle handles on the edge midpoints', () => {
    expect(targetPoints('circle', 200, 200)).toEqual([
      { x: 100, y: 0 }, { x: 200, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 100 },
    ]);
  });

  it('refuses crossed, collinear or mirrored handles', () => {
    expect(moveHandle(sq, 0, { x: 1200, y: 1200 }, frame)).toBe(sq);
    expect(moveHandle(sq, 0, { x: 600, y: 600 }, frame)).toBe(sq);
    const mirrored: Quad = [sq[1], sq[0], sq[3], sq[2]];
    expect(moveHandle(mirrored, 0, mirrored[0], frame)).toBe(mirrored);
  });

  it('clamps a handle to the frame', () => {
    expect(moveHandle(sq, 0, { x: -50, y: 90 }, frame)[0]).toEqual({ x: 0, y: 90 });
  });

  it('measures hole size in pixels', () => {
    expect(pixelsPerHole(cal, 6.7)).toBeCloseTo(16.75, 2);
  });
});

describe('warp for the camera', () => {
  it('maps the handles onto a picture of the target, long side 900 px', () => {
    expect(warpFor(cal)).toEqual({
      src: [100, 100, 1100, 100, 1100, 1100, 100, 1100],
      dst: [0, 0, 900, 0, 900, 900, 0, 900],
      outWidth: 900,
      outHeight: 900,
    });
  });

  it('keeps the target proportions and uses edge points for a circle', () => {
    const wide = warpFor({ ...cal, shape: 'circle', widthCm: 40, heightCm: 20 }, 800);
    expect([wide.outWidth, wide.outHeight]).toEqual([800, 400]);
    expect(wide.dst).toEqual([400, 0, 800, 200, 400, 400, 0, 200]);
  });
});

describe('default handles', () => {
  it('centres a box on the frame, half the short side', () => {
    const frame = { width: 2560, height: 1440 };
    expect(defaultHandles('square', frame)).toEqual([
      { x: 920, y: 360 }, { x: 1640, y: 360 }, { x: 1640, y: 1080 }, { x: 920, y: 1080 },
    ]);
    expect(defaultHandles('circle', frame)).toEqual([
      { x: 1280, y: 360 }, { x: 1640, y: 720 }, { x: 1280, y: 1080 }, { x: 920, y: 720 },
    ]);
  });
});

describe('positioning guides', () => {
  it('draws thirds lines and a centre cross, as [x1, y1, x2, y2], in frame pixels', () => {
    expect(positionGuides({ width: 2400, height: 1200 })).toEqual({
      thirds: [
        [800, 0, 800, 1200],
        [1600, 0, 1600, 1200],
        [0, 400, 2400, 400],
        [0, 800, 2400, 800],
      ],
      cross: [
        [1200 - 60, 600, 1200 + 60, 600],
        [1200, 600 - 60, 1200, 600 + 60],
      ],
    });
  });
});

describe('person silhouettes', () => {
  it.each(['silhouetteSquare', 'silhouetteRound'] as const)('%s uses the four corners of its box', (shape) => {
    expect(targetPoints(shape, 450, 750)).toEqual([
      { x: 0, y: 0 }, { x: 450, y: 0 }, { x: 450, y: 750 }, { x: 0, y: 750 },
    ]);
  });

  it('starts as a tall box in the middle of the frame', () => {
    const frame = { width: 2560, height: 1440 };
    const [tl, tr, br] = defaultHandles('silhouetteRound', frame);
    expect(br.y - tr.y).toBeCloseTo(1440 * 0.7);
    expect((tr.x - tl.x) / (br.y - tr.y)).toBeCloseTo(0.6);
    expect((tl.x + tr.x) / 2).toBeCloseTo(1280);
    expect((tr.y + br.y) / 2).toBeCloseTo(720);
  });
});

describe('fitsFrame', () => {
  const made = {
    shape: 'square' as const,
    handles: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] as Quad,
    widthCm: 10,
    heightCm: 10,
  };
  const frame = { width: 2560, height: 1440 };

  it('is true for the same picture size only', () => {
    expect(fitsFrame({ ...made, frame }, frame)).toBe(true);
    expect(fitsFrame({ ...made, frame }, { width: 640, height: 368 })).toBe(false);
  });

  it('for an older calibration without a size, asks that the handles lie inside the picture', () => {
    expect(fitsFrame(made, frame)).toBe(true);
    expect(fitsFrame(made, { width: 5, height: 5 })).toBe(false);
  });
});
