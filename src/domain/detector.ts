import { estimateShift, findBlobs, medianOffset, type Grey } from './grey';

export type DetectorConfig = {
  /** How many grey levels darker than the reference a pixel must be to count as changed. */
  darker: number;
  /** Width of a hole in grid pixels. */
  holePx: number;
  minArea: number;
  maxArea: number;
  /** Area divided by the area of a disc that fills the blob's box; 1 for a perfect disc. */
  minRound: number;
  /** A hole must be at least this many grey levels darker than the paper just around it. */
  minContrast: number;
  /** Frames in a row a spot must show before it counts as a hole. */
  confirmFrames: number;
  /** Fraction of changed pixels above which detection pauses. */
  pauseFraction: number;
  /** Largest picture shift, in pixels, that is cancelled. */
  maxShift: number;
  /** Frames averaged into the reference. */
  referenceFrames: number;
  /** Fraction of pixels that may differ clearly from the previous frame while the picture still counts as steady. */
  steadyFraction: number;
  /** Steady frames in a row, while paused, after which the target counts as moved. */
  movedFrames: number;
};

export const defaultConfig = (holePx = 8): DetectorConfig => {
  const disc = Math.PI * (holePx / 2) ** 2;
  return {
    darker: 25,
    holePx,
    minArea: 0.4 * disc,
    maxArea: 2.5 * disc,
    minRound: 0.6,
    minContrast: 50,
    confirmFrames: 4,
    pauseFraction: 0.15,
    maxShift: 3,
    referenceFrames: 5,
    steadyFraction: 0.01,
    movedFrames: 100,
  };
};

/** Grey levels a shift must improve the match by before it is believed. */
const MIN_SHIFT_GAIN = 0.3;

export type DetectorStatus = 'learning' | 'watching' | 'paused';

type Candidate = { x: number; y: number; seen: number };

/**
 * Plain data. `step` returns a new object but changes the reference picture in place, so keep
 * one detector going and do not step an old copy again.
 */
export type Detector = {
  config: DetectorConfig;
  status: DetectorStatus;
  /** Sum of the learning frames, until the reference is ready. */
  sum: Float32Array | null;
  learned: number;
  reference: Grey | null;
  candidates: Candidate[];
  /** Steady frames in a row since the last pause. */
  steady: number;
  /** While paused: the last frame, to see whether the picture has settled. */
  previous: Grey | null;
  /** While paused: frames in a row that matched the one before. */
  stuck: number;
};

/**
 * True when the picture has been steady for a long time yet still does not match the reference:
 * the camera or the target has moved, rather than somebody walking past.
 */
export const isMoved = (d: Detector): boolean => d.status === 'paused' && d.stuck >= d.config.movedFrames;

export const createDetector = (config: DetectorConfig): Detector => ({
  config,
  status: 'learning',
  sum: null,
  learned: 0,
  reference: null,
  candidates: [],
  steady: 0,
  previous: null,
  stuck: 0,
});

/** A grid, in pixels, on which a hole of `caliberMm` is about 8 px wide; the long side is at most 400. */
export function gridFor(widthMm: number, heightMm: number, caliberMm: number) {
  const scale = Math.min(8 / caliberMm, 400 / Math.max(widthMm, heightMm));
  return {
    width: Math.round(widthMm * scale),
    height: Math.round(heightMm * scale),
  };
}

/** A confirmed hole: centre in grid pixels, plus what it looked like (for tuning). */
export type Found = { x: number; y: number; area: number; contrast: number };

export function step(d: Detector, frame: Grey): { detector: Detector; hits: Found[] } {
  const c = d.config;
  if (d.status === 'learning') {
    const sum = d.sum ?? new Float32Array(frame.data.length);
    for (let i = 0; i < sum.length; i++) sum[i] += frame.data[i];
    const learned = d.learned + 1;
    if (learned < c.referenceFrames) return { detector: { ...d, sum, learned }, hits: [] };
    const data = new Uint8Array(sum.length);
    for (let i = 0; i < sum.length; i++) data[i] = Math.round(sum[i] / learned);
    const reference = { width: frame.width, height: frame.height, data };
    return {
      detector: { ...d, status: 'watching', sum: null, learned, reference },
      hits: [],
    };
  }

  const ref = d.reference!;
  // Cancel shake and light. On a plain picture every shift looks the same, so trust one only when it clearly helps.
  const found = estimateShift(ref, frame, c.maxShift);
  const trusted = found.gain > MIN_SHIFT_GAIN;
  const dx = trusted ? found.dx : 0;
  const dy = trusted ? found.dy : 0;
  const offset = medianOffset(ref, frame, dx, dy);
  const mask = new Uint8Array(ref.data.length);
  let changed = 0;
  let overlap = 0;
  const x0 = Math.max(0, -dx);
  const x1 = Math.min(ref.width, frame.width - dx);
  const threshold = offset + c.darker;
  for (let y = Math.max(0, -dy); y < Math.min(ref.height, frame.height - dy); y++) {
    const row = y * ref.width;
    const toFrame = (y + dy) * frame.width + dx - row;
    overlap += x1 - x0;
    for (let i = row + x0; i < row + x1; i++) {
      if (ref.data[i] - frame.data[i + toFrame] > threshold) {
        mask[i] = 1;
        changed++;
      }
    }
  }

  // A big change (a person, a shadow) or a shake too big to cancel: wait until things settle.
  if ((trusted && found.atEdge) || changed > c.pauseFraction * overlap) {
    const still = d.previous !== null && changedFraction(d.previous, frame, c.darker) < c.steadyFraction;
    return {
      detector: {
        ...d,
        status: 'paused',
        candidates: [],
        steady: 0,
        previous: frame,
        stuck: still ? d.stuck + 1 : 0,
      },
      hits: [],
    };
  }
  const steady = d.steady + 1;
  const status = d.status === 'paused' && steady < c.confirmFrames ? 'paused' : 'watching';

  const blobs = findBlobs(mask, ref.width, ref.height)
    .filter((b) => {
      if (b.area < c.minArea || b.area > c.maxArea) return false;
      return (b.area / (b.width * b.height)) * (4 / Math.PI) >= c.minRound;
    })
    .map((b) => ({ ...b, contrast: contrastOf(mask, frame, b, dx, dy, ref.width) }))
    // A shadow or a shifted edge is only a little darker than what is next to it; a hole is far darker.
    .filter((b) => b.contrast >= c.minContrast);

  const hits: Found[] = [];
  const candidates: Candidate[] = [];
  for (const b of blobs) {
    const near = d.candidates.find((k) => Math.hypot(k.x - b.x, k.y - b.y) <= c.holePx / 2);
    const seen = (near?.seen ?? 0) + 1;
    if (seen >= c.confirmFrames) {
      hits.push({ x: b.x, y: b.y, area: b.area, contrast: b.contrast });
      paint(ref, frame, b, dx, dy);
    } else {
      candidates.push({ x: b.x, y: b.y, seen });
    }
  }
  return { detector: { ...d, status, steady, candidates, previous: null, stuck: 0 }, hits };
}

/** Fraction of pixels that differ by more than `level` grey levels; 1 if the sizes differ. */
function changedFraction(a: Grey, b: Grey, level: number): number {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let n = 0;
  for (let i = 0; i < a.data.length; i++) if (Math.abs(a.data[i] - b.data[i]) > level) n++;
  return n / a.data.length;
}

/** How much darker the blob is than the ring of picture just around it, in grey levels. */
function contrastOf(
  mask: Uint8Array,
  frame: Grey,
  b: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
  maskWidth: number,
): number {
  const x0 = Math.floor(b.x - b.width / 2);
  const x1 = Math.ceil(b.x + b.width / 2);
  const y0 = Math.floor(b.y - b.height / 2);
  const y1 = Math.ceil(b.y + b.height / 2);
  let inside = 0,
    insideN = 0,
    ring = 0,
    ringN = 0;
  for (let y = y0 - 4; y <= y1 + 4; y++) {
    for (let x = x0 - 4; x <= x1 + 4; x++) {
      const fx = x + dx;
      const fy = y + dy;
      if (fx < 0 || fx >= frame.width || fy < 0 || fy >= frame.height) continue;
      const v = frame.data[fy * frame.width + fx];
      const within = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      if (within) {
        if (mask[y * maskWidth + x]) {
          inside += v;
          insideN++;
        }
      } else if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) {
        ring += v;
        ringN++;
      }
    }
  }
  if (insideN === 0 || ringN === 0) return 0;
  return ring / ringN - inside / insideN;
}

/** Copies the frame into the reference around a blob, so the hole becomes part of the background. */
function paint(
  ref: Grey,
  frame: Grey,
  b: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
) {
  const pad = 2;
  const x0 = Math.max(0, Math.floor(b.x - b.width / 2) - pad);
  const x1 = Math.min(ref.width, Math.ceil(b.x + b.width / 2) + pad);
  const y0 = Math.max(0, Math.floor(b.y - b.height / 2) - pad);
  const y1 = Math.min(ref.height, Math.ceil(b.y + b.height / 2) + pad);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const fx = x + dx;
      const fy = y + dy;
      if (fx >= 0 && fx < frame.width && fy >= 0 && fy < frame.height) {
        ref.data[y * ref.width + x] = frame.data[fy * frame.width + fx];
      }
    }
  }
}
