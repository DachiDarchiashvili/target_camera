import {
  applyHomography,
  distance,
  homographyFrom,
  invert,
  isConvexQuad,
  type Homography,
  type Point,
  type Quad,
  type Size,
} from './geometry';

export type Shape = 'square' | 'rectangle' | 'circle';

/** Handles are in frame pixels: corners TL, TR, BR, BL, or for a circle top, right, bottom, left. */
export type Calibration = { shape: Shape; handles: Quad; widthCm: number; heightCm: number };

export const MIN_PIXELS_PER_HOLE = 8;

/** Where the handles sit on the real target, in millimetres from its top-left. */
export function targetPoints(shape: Shape, widthMm: number, heightMm: number): Quad {
  const w = widthMm;
  const h = heightMm;
  if (shape === 'circle') {
    return [{ x: w / 2, y: 0 }, { x: w, y: h / 2 }, { x: w / 2, y: h }, { x: 0, y: h / 2 }];
  }
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
}

export function frameToTarget(c: Calibration): Homography {
  const h = homographyFrom(c.handles, targetPoints(c.shape, c.widthCm * 10, c.heightCm * 10));
  // moveHandle only lets convex quads through, and every convex quad has a transform.
  if (!h) throw new Error('Calibration handles do not form a quadrilateral');
  return h;
}

export function moveHandle(handles: Quad, index: number, to: Point, frame: Size): Quad {
  const next = handles.slice() as Quad;
  next[index] = {
    x: Math.max(0, Math.min(frame.width, to.x)),
    y: Math.max(0, Math.min(frame.height, to.y)),
  };
  return isConvexQuad(next) ? next : handles;
}

/** How many frame pixels a bullet hole spans at the middle of the target. */
export function pixelsPerHole(c: Calibration, bulletMm: number): number {
  const toFrame = invert(frameToTarget(c));
  const centre = { x: c.widthCm * 5, y: c.heightCm * 5 };
  const at = (p: Point) => applyHomography(toFrame, p);
  return Math.min(
    distance(at(centre), at({ x: centre.x + bulletMm, y: centre.y })),
    distance(at(centre), at({ x: centre.x, y: centre.y + bulletMm })),
  );
}
