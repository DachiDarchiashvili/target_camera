import { homographyFrom, type Homography, type Point, type Quad } from '@/domain/geometry';

/** A flat target as the simulated camera sees it, described on a unit square. */
export type Scene = {
  /** Unit square → frame pixels. */
  toFrame: Homography;
  paper: Quad;
  rings: { centre: Point; radius: number; filled: boolean }[];
};

export const unitSquare: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

export function createScene(paper: Quad): Scene {
  const centre = { x: 0.5, y: 0.5 };
  return {
    toFrame: homographyFrom(unitSquare, paper)!,
    paper,
    rings: [
      { centre, radius: 150 / 358, filled: false },
      { centre, radius: 100 / 358, filled: false },
      { centre, radius: 46 / 358, filled: true },
    ],
  };
}

export const ringPoints = (centre: Point, radius: number, steps = 64): Point[] =>
  Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * 2 * Math.PI;
    return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
  });
