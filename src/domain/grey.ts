/** An 8-bit grey picture, row by row. */
export type Grey = { width: number; height: number; data: Uint8Array };

/** The overlap of `ref` pixel (x, y) with `frame` pixel (x + dx, y + dy), as pixel ranges in `ref`. */
function overlap(g: Grey, dx: number, dy: number) {
  return {
    x0: Math.max(0, -dx),
    x1: Math.min(g.width, g.width - dx),
    y0: Math.max(0, -dy),
    y1: Math.min(g.height, g.height - dy),
  };
}

/** Every how many pixels, across and down, the shift search looks. */
const SAMPLE = 4;

/** Mean absolute difference of the overlap at one shift, looking at every `every`-th pixel each way. */
function shiftCost(ref: Grey, frame: Grey, dx: number, dy: number, every: number): number {
  const { x0, x1, y0, y1 } = overlap(ref, dx, dy);
  const a = ref.data;
  const b = frame.data;
  let sum = 0;
  let n = 0;
  // Each sampled row starts one pixel further along, so upright stripes cannot hide between samples.
  for (let y = y0, row = 0; y < y1; y += every, row++) {
    const start = x0 + (row % every);
    const end = y * ref.width + x1;
    const toFrame = (y + dy) * frame.width + dx - y * ref.width;
    for (let r = y * ref.width + start; r < end; r += every) {
      const d = a[r] - b[r + toFrame];
      sum += d < 0 ? -d : d;
      n++;
    }
  }
  return n ? sum / n : Infinity;
}

/**
 * The whole-pixel shift within ±max such that `ref(x, y)` best matches `frame(x + dx, y + dy)`,
 * judged by the mean absolute difference over the part that overlaps.
 *
 * Runs on every frame in JavaScript, so the search looks at a sample of the pixels; the gain of the
 * winner is then measured on all of them. On a plain picture every shift looks alike, so trust a
 * shift only when `gain` is clearly above 0.
 */
export function estimateShift(
  ref: Grey,
  frame: Grey,
  max: number,
): { dx: number; dy: number; atEdge: boolean; gain: number } {
  let best = { dx: 0, dy: 0, cost: shiftCost(ref, frame, 0, 0, SAMPLE) };
  for (let dy = -max; dy <= max; dy++) {
    for (let dx = -max; dx <= max; dx++) {
      const cost = shiftCost(ref, frame, dx, dy, SAMPLE);
      // On a tie, prefer the smaller shift.
      const closer = Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy);
      if (cost < best.cost - 1e-9 || (closer && cost <= best.cost + 1e-9)) best = { dx, dy, cost };
    }
  }
  const { dx, dy } = best;
  const gain = dx || dy ? shiftCost(ref, frame, 0, 0, 1) - shiftCost(ref, frame, dx, dy, 1) : 0;
  return {
    dx,
    dy,
    atEdge: max > 0 && (Math.abs(dx) === max || Math.abs(dy) === max),
    // How much better the best shift is than no shift, in grey levels; near 0 on a plain picture.
    gain,
  };
}

/** Median of `ref − frame` over the overlap, so a few dark spots do not move it. */
export function medianOffset(ref: Grey, frame: Grey, dx: number, dy: number): number {
  const { x0, x1, y0, y1 } = overlap(ref, dx, dy);
  const counts = new Uint32Array(511);
  let n = 0;
  for (let y = y0; y < y1; y++) {
    let r = y * ref.width + x0;
    let f = (y + dy) * frame.width + x0 + dx;
    for (let x = x0; x < x1; x++, r++, f++) {
      counts[ref.data[r] - frame.data[f] + 255]++;
      n++;
    }
  }
  if (n === 0) return 0;
  let seen = 0;
  for (let i = 0; i < counts.length; i++) {
    seen += counts[i];
    if (seen * 2 >= n) return i - 255;
  }
  return 0;
}

/** A group of joined pixels; x, y is its centre, in pixel-index coordinates. */
export type Blob = { x: number; y: number; area: number; width: number; height: number };

/** The 4-connected groups of non-zero pixels in `mask`. */
export function findBlobs(mask: Uint8Array, width: number, height: number): Blob[] {
  const seen = new Uint8Array(mask.length);
  const blobs: Blob[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let area = 0,
      sx = 0,
      sy = 0;
    let minX = width,
      maxX = 0,
      minY = height,
      maxY = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      area++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const next = [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        y > 0 ? i - width : -1,
        y < height - 1 ? i + width : -1,
      ];
      for (const j of next) {
        if (j >= 0 && mask[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    blobs.push({
      x: sx / area,
      y: sy / area,
      area,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    });
  }
  return blobs;
}
