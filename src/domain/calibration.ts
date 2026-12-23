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
import type { SilhouetteKind } from './silhouette';

export type Shape = 'square' | 'rectangle' | 'circle' | 'silhouetteSquare' | 'silhouetteRound';

/** A person-shaped target: its handles go on the corners of the box around the figure. */
export const isSilhouette = (shape: Shape): shape is SilhouetteKind =>
  shape === 'silhouetteSquare' || shape === 'silhouetteRound';

/** Handles are in frame pixels: corners TL, TR, BR, BL, or for a circle top, right, bottom, left. */
export type Calibration = {
  shape: Shape;
  handles: Quad;
  widthCm: number;
  heightCm: number;
  /** Size of the picture the handles were placed on. Missing in calibrations saved by older versions. */
  frame?: Size;
};

/** The middle of the target, in millimetres from its top-left. */
export const targetCentre = (c: Calibration): Point => ({ x: c.widthCm * 5, y: c.heightCm * 5 });

/** Whether a kept calibration can be used on pictures of this size. */
export function fitsFrame({ frame, handles }: Calibration, size: Size): boolean {
  if (frame) return frame.width === size.width && frame.height === size.height;
  return handles.every((p) => p.x <= size.width && p.y <= size.height);
}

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
  const centre = targetCentre(c);
  const at = (p: Point) => applyHomography(toFrame, p);
  return Math.min(
    distance(at(centre), at({ x: centre.x + bulletMm, y: centre.y })),
    distance(at(centre), at({ x: centre.x, y: centre.y + bulletMm })),
  );
}

/** What the camera needs to cut the target out of a frame: handle points to target-picture points. */
export type Warp = { src: number[]; dst: number[]; outWidth: number; outHeight: number };

export function warpFor(c: Calibration, longSidePx = 900): Warp {
  const widthMm = c.widthCm * 10;
  const heightMm = c.heightCm * 10;
  const pixelsPerMm = longSidePx / Math.max(widthMm, heightMm);
  const outWidth = Math.round(widthMm * pixelsPerMm);
  const outHeight = Math.round(heightMm * pixelsPerMm);
  const flat = (quad: Quad) => quad.flatMap((p) => [p.x, p.y]);
  return {
    src: flat(c.handles),
    dst: flat(targetPoints(c.shape, outWidth, outHeight)),
    outWidth,
    outHeight,
  };
}

/** Handles for a first try: a box in the middle of the frame, half the short side. */
export function defaultHandles(shape: Shape, frame: Size): Quad {
  if (isSilhouette(shape)) {
    // A person is taller than wide.
    const height = Math.min(frame.width, frame.height) * 0.7;
    const width = height * 0.6;
    const left = (frame.width - width) / 2;
    const top = (frame.height - height) / 2;
    return [
      { x: left, y: top },
      { x: left + width, y: top },
      { x: left + width, y: top + height },
      { x: left, y: top + height },
    ];
  }
  const side = Math.min(frame.width, frame.height) / 2;
  const left = (frame.width - side) / 2;
  const top = (frame.height - side) / 2;
  const [a, b, c, d] = targetPoints(shape, side, side);
  return [a, b, c, d].map((p) => ({ x: left + p.x, y: top + p.y })) as Quad;
}

type Segment = [number, number, number, number];

/** Lines to help square the camera to the target: thirds, and a cross at the centre. */
export function positionGuides({ width, height }: Size): { thirds: Segment[]; cross: Segment[] } {
  const arm = width * 0.025;
  const cx = width / 2;
  const cy = height / 2;
  return {
    thirds: [
      [width / 3, 0, width / 3, height],
      [(2 * width) / 3, 0, (2 * width) / 3, height],
      [0, height / 3, width, height / 3],
      [0, (2 * height) / 3, width, (2 * height) / 3],
    ],
    cross: [
      [cx - arm, cy, cx + arm, cy],
      [cx, cy - arm, cx, cy + arm],
    ],
  };
}
