import { findBlobs, type Grey } from "./grey";

export type DetectorConfig = {
  /** How many grey levels darker than the reference a pixel must be to count as changed. */
  darker: number;
  /** Width of a hole in grid pixels. */
  holePx: number;
  minArea: number;
  maxArea: number;
  /** Area divided by the area of a disc that fills the blob's box; 1 for a perfect disc. */
  minRound: number;
  /** Frames in a row a spot must show before it counts as a hole. */
  confirmFrames: number;
  /** Fraction of changed pixels above which detection pauses. */
  pauseFraction: number;
  /** Largest picture shift, in pixels, that is cancelled. */
  maxShift: number;
  /** Frames averaged into the reference. */
  referenceFrames: number;
};

export const defaultConfig = (holePx = 8): DetectorConfig => {
  const disc = Math.PI * (holePx / 2) ** 2;
  return {
    darker: 25,
    holePx,
    minArea: 0.4 * disc,
    maxArea: 2.5 * disc,
    minRound: 0.6,
    confirmFrames: 4,
    pauseFraction: 0.15,
    maxShift: 3,
    referenceFrames: 5,
  };
};

export type DetectorStatus = "learning" | "watching" | "paused";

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
};

export const createDetector = (config: DetectorConfig): Detector => ({
  config,
  status: "learning",
  sum: null,
  learned: 0,
  reference: null,
  candidates: [],
  steady: 0,
});

/** A grid, in pixels, on which a hole of `caliberMm` is about 8 px wide; the long side is at most 400. */
export function gridFor(widthMm: number, heightMm: number, caliberMm: number) {
  const scale = Math.min(8 / caliberMm, 400 / Math.max(widthMm, heightMm));
  return {
    width: Math.round(widthMm * scale),
    height: Math.round(heightMm * scale),
  };
}

export function step(
  d: Detector,
  frame: Grey,
): { detector: Detector; hits: { x: number; y: number }[] } {
  const c = d.config;
  if (d.status === "learning") {
    const sum = d.sum ?? new Float32Array(frame.data.length);
    for (let i = 0; i < sum.length; i++) sum[i] += frame.data[i];
    const learned = d.learned + 1;
    if (learned < c.referenceFrames)
      return { detector: { ...d, sum, learned }, hits: [] };
    const data = new Uint8Array(sum.length);
    for (let i = 0; i < sum.length; i++) data[i] = Math.round(sum[i] / learned);
    const reference = { width: frame.width, height: frame.height, data };
    return {
      detector: { ...d, status: "watching", sum: null, learned, reference },
      hits: [],
    };
  }

  const ref = d.reference!;
  const mask = new Uint8Array(frame.data.length);
  for (let i = 0; i < mask.length; i++)
    mask[i] = ref.data[i] - frame.data[i] > c.darker ? 1 : 0;

  const blobs = findBlobs(mask, frame.width, frame.height).filter((b) => {
    if (b.area < c.minArea || b.area > c.maxArea) return false;
    return (b.area / (b.width * b.height)) * (4 / Math.PI) >= c.minRound;
  });

  const hits: { x: number; y: number }[] = [];
  const candidates: Candidate[] = [];
  for (const b of blobs) {
    const near = d.candidates.find(
      (k) => Math.hypot(k.x - b.x, k.y - b.y) <= c.holePx / 2,
    );
    const seen = (near?.seen ?? 0) + 1;
    if (seen >= c.confirmFrames) {
      hits.push({ x: b.x, y: b.y });
      paint(ref, frame, b);
    } else {
      candidates.push({ x: b.x, y: b.y, seen });
    }
  }
  return { detector: { ...d, candidates }, hits };
}

/** Copies the frame into the reference around a blob, so the hole becomes part of the background. */
function paint(
  ref: Grey,
  frame: Grey,
  b: { x: number; y: number; width: number; height: number },
) {
  const pad = 2;
  const x0 = Math.max(0, Math.floor(b.x - b.width / 2) - pad);
  const x1 = Math.min(ref.width, Math.ceil(b.x + b.width / 2) + pad);
  const y0 = Math.max(0, Math.floor(b.y - b.height / 2) - pad);
  const y1 = Math.min(ref.height, Math.ceil(b.y + b.height / 2) + pad);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++)
      ref.data[y * ref.width + x] = frame.data[y * frame.width + x];
  }
}
