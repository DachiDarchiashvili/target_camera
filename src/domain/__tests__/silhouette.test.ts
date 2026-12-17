import { describe, expect, it } from 'vitest';

import { silhouetteOutline } from '@/domain/silhouette';

const kinds = ['silhouetteSquare', 'silhouetteRound'] as const;

describe('silhouetteOutline', () => {
  it.each(kinds)('%s stays inside the unit box and touches all four sides', (kind) => {
    const points = silhouetteOutline(kind);
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(0);
    expect(Math.max(...xs)).toBeCloseTo(1);
    expect(Math.min(...ys)).toBeCloseTo(0);
    expect(Math.max(...ys)).toBeCloseTo(1);
  });

  it('the square one has only horizontal and vertical edges', () => {
    const points = silhouetteOutline('silhouetteSquare');
    points.forEach((p, i) => {
      const next = points[(i + 1) % points.length];
      expect(p.x === next.x || p.y === next.y).toBe(true);
    });
  });

  it('the round one is curved: many points, with a round head', () => {
    const points = silhouetteOutline('silhouetteRound');
    expect(points.length).toBeGreaterThan(40);
    const diagonal = points.filter((p, i) => {
      const next = points[(i + 1) % points.length];
      return p.x !== next.x && p.y !== next.y;
    });
    expect(diagonal.length).toBeGreaterThan(30);
  });

  it.each(kinds)('%s is symmetrical left to right', (kind) => {
    const points = silhouetteOutline(kind);
    for (const p of points) {
      const mirrored = points.some((q) => Math.abs(q.x - (1 - p.x)) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
      expect(mirrored).toBe(true);
    }
  });
});
