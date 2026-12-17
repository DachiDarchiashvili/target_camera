export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Quad = [Point, Point, Point, Point];
/** 3×3 projective transform, row-major. */
export type Homography = number[];

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function applyHomography(h: Homography, p: Point): Point {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  return {
    x: (h[0] * p.x + h[1] * p.y + h[2]) / w,
    y: (h[3] * p.x + h[4] * p.y + h[5]) / w,
  };
}

/** The transform taking each src point to the matching dst point, or null if there is none. */
export function homographyFrom(src: Quad, dst: Quad): Homography | null {
  // Two equations per point in the unknowns h0..h7, with h8 = 1.
  const rows: number[][] = [];
  src.forEach(({ x, y }, i) => {
    const { x: u, y: v } = dst[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });

  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) {
      if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    }
    if (Math.abs(rows[pivot][col]) < 1e-10) return null;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const factor = rows[r][col] / rows[col][col];
      for (let c = col; c < 9; c++) rows[r][c] -= factor * rows[col][c];
    }
  }

  return [...rows.map((row, i) => row[8] / row[i]), 1];
}

export function invert(h: Homography): Homography {
  const [a, b, c, d, e, f, g, i, j] = h;
  // Adjugate; the common determinant factor cancels in projective coordinates.
  const adj = [
    e * j - f * i, c * i - b * j, b * f - c * e,
    f * g - d * j, a * j - c * g, c * d - a * f,
    d * i - e * g, b * g - a * i, a * e - b * d,
  ];
  const det = a * adj[0] + b * adj[3] + c * adj[6];
  return adj.map((v) => v / det);
}

/** The transform that applies `inner` and then `outer`. */
export function compose(outer: Homography, inner: Homography): Homography {
  return Array.from({ length: 9 }, (_, n) => {
    const row = Math.floor(n / 3);
    const col = n % 3;
    return (
      outer[row * 3] * inner[col] +
      outer[row * 3 + 1] * inner[3 + col] +
      outer[row * 3 + 2] * inner[6 + col]
    );
  });
}

/** Strictly convex, and wound top-left → top-right → bottom-right → bottom-left on screen. */
export function isConvexQuad(q: Quad): boolean {
  return q.every((a, i) => {
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 1e-6;
  });
}
