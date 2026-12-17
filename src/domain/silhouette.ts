import type { Point } from './geometry';

export type SilhouetteKind = 'silhouetteSquare' | 'silhouetteRound';

const HEAD = { cx: 0.5, cy: 0.12, rx: 0.17, ry: 0.12 };
const NECK = { x: 0.58, top: 0.27 };

/** Right half of the rounded figure, from the top of the head down to the bottom corner. */
function roundedRightHalf(): Point[] {
  const points: Point[] = [];
  // Head: an ellipse from its top, clockwise, to where the neck starts.
  const steps = 14;
  const from = -Math.PI / 2;
  const to = Math.acos((NECK.x - HEAD.cx) / HEAD.rx);
  for (let i = 0; i <= steps; i++) {
    const angle = from + ((to - from) * i) / steps;
    points.push({ x: HEAD.cx + HEAD.rx * Math.cos(angle), y: HEAD.cy + HEAD.ry * Math.sin(angle) });
  }
  points.push({ x: NECK.x, y: NECK.top });
  // Shoulder: a smooth curve from the neck out to the full width.
  const start = { x: NECK.x, y: NECK.top };
  const control = { x: 0.92, y: NECK.top };
  const end = { x: 1, y: 0.46 };
  const curve = 12;
  for (let i = 1; i <= curve; i++) {
    const t = i / curve;
    const u = 1 - t;
    points.push({
      x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
      y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
    });
  }
  points.push({ x: 1, y: 1 });
  return points;
}

/**
 * Outline of a person (head, neck, shoulders and body down to the bottom edge) in a 1 × 1 box,
 * clockwise from the top left. Stretch it to the real width and height of the target.
 */
export function silhouetteOutline(kind: SilhouetteKind): Point[] {
  if (kind === 'silhouetteSquare') {
    return [
      [0.32, 0], [0.68, 0], [0.68, 0.2], [0.58, 0.2], [0.58, 0.27], [1, 0.27],
      [1, 1], [0, 1], [0, 0.27], [0.42, 0.27], [0.42, 0.2], [0.32, 0.2],
    ].map(([x, y]) => ({ x, y }));
  }
  const right = roundedRightHalf();
  // The left side mirrors the right, leaving out the shared top-of-head point and the bottom corners already placed.
  const left = right.slice(1).reverse().map((p) => ({ x: 1 - p.x, y: p.y }));
  return [...right, ...left];
}
