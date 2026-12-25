import { warpFor, type Calibration, type Warp } from '@/domain/calibration';
import { createDetector, defaultConfig, gridFor, isMoved, step, type DetectorStatus } from '@/domain/detector';
import type { Point } from '@/domain/geometry';
import type { Grey } from '@/domain/grey';
import { t } from '@/i18n';
import { later } from '@/timers';

export type Detection = {
  status: DetectorStatus | 'off';
  /** Why the last picture could not be used, if it could not. */
  error: string | null;
  /** The picture is steady but no longer matches the reference: the camera or target has moved. */
  moved: boolean;
};

export const DETECTION_OFF: Detection = { status: 'off', error: null, moved: false };

type Options = {
  /** The next picture of the straightened target. */
  grab: (warp: Warp) => Promise<Grey>;
  calibration: Calibration;
  caliberMm: number;
  /** A new hole, in millimetres from the target's top-left. */
  onHit: (mm: Point) => void;
  onChange: (detection: Detection) => void;
  /** True while the camera or target is being moved on purpose: nothing is looked at. */
  held?: () => boolean;
  frameMs?: number;
  /** Wait after a picture that did not come. */
  errorMs?: number;
};

/** Watches the straightened target for new holes until the returned function is called. */
export function startDetection({
  grab,
  calibration,
  caliberMm,
  onHit,
  onChange,
  held = () => false,
  frameMs = 100,
  errorMs = 500,
}: Options): () => void {
  const widthMm = calibration.widthCm * 10;
  const heightMm = calibration.heightCm * 10;
  const grid = gridFor(widthMm, heightMm, caliberMm);
  const warp = warpFor(calibration, Math.max(grid.width, grid.height));
  const mmPerPx = { x: widthMm / warp.outWidth, y: heightMm / warp.outHeight };

  let detector = createDetector(defaultConfig(Math.max(3, caliberMm / mmPerPx.x)));
  let shown = DETECTION_OFF;
  let stopped = false;
  let cancel = () => {};

  const show = (next: Detection) => {
    if (next.status === shown.status && next.error === shown.error && next.moved === shown.moved) return;
    shown = next;
    onChange(next);
  };

  /** Drops half-confirmed spots and waits for steady frames before trusting the picture again. */
  const pause = () => {
    if (detector.status === 'watching') detector = { ...detector, status: 'paused', candidates: [], steady: 0 };
  };

  const look = async (): Promise<boolean> => {
    if (held()) {
      pause();
      return true;
    }
    try {
      const frame = await grab(warp);
      if (stopped) return true;
      const result = step(detector, frame);
      detector = result.detector;
      // A pixel's centre is half a pixel in from its corner.
      for (const h of result.hits) onHit({ x: (h.x + 0.5) * mmPerPx.x, y: (h.y + 0.5) * mmPerPx.y });
      show({ status: detector.status, error: null, moved: isMoved(detector) });
      return true;
    } catch (e) {
      if (stopped) return false;
      // Pictures went missing, so what was seen before cannot be trusted to match what comes next.
      pause();
      show({ ...shown, error: e instanceof Error ? e.message : t('calibrate.noPicture') });
      return false;
    }
  };

  const run = async () => {
    const began = Date.now();
    const ok = await look();
    if (!stopped) cancel = later(run, ok ? Math.max(0, frameMs - (Date.now() - began)) : errorMs);
  };
  void run();

  return () => {
    stopped = true;
    cancel();
  };
}
