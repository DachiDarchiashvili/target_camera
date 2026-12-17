import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { CameraSource } from '@/camera/types';
import { warpFor, type Calibration } from '@/domain/calibration';
import {
  createDetector,
  defaultConfig,
  gridFor,
  step,
  type DetectorStatus,
} from '@/domain/detector';
import type { Point } from '@/domain/geometry';

const FRAME_MS = 100;

type Result = { status: DetectorStatus | 'off'; error: string | null };

/**
 * Watches the straightened target for new holes, about ten times a second, and reports each in
 * millimetres from the target's top-left. A new calibration or `resetKey` starts over with a fresh
 * reference. Does nothing without a real camera.
 */
export function useDetection(
  camera: CameraSource,
  calibration: Calibration | null,
  caliberMm: number | null,
  resetKey: number,
  onHit: (mm: Point) => void,
): Result {
  const focused = useIsFocused();
  const [result, setResult] = useState<Result>({ status: 'off', error: null });
  const onHitRef = useRef(onHit);
  useEffect(() => {
    onHitRef.current = onHit;
  }, [onHit]);

  useEffect(() => {
    const grab = camera.captureGray;
    if (!grab || !calibration || !caliberMm || !focused) return;
    const grid = gridFor(calibration.widthCm * 10, calibration.heightCm * 10, caliberMm);
    const warp = warpFor(calibration, Math.max(grid.width, grid.height));
    const mmPerPx = {
      x: (calibration.widthCm * 10) / warp.outWidth,
      y: (calibration.heightCm * 10) / warp.outHeight,
    };
    const holePx = Math.max(3, caliberMm * (warp.outWidth / (calibration.widthCm * 10)));
    let detector = createDetector(defaultConfig(holePx));
    let stopped = false;
    let busy = false;
    let last: DetectorStatus | 'off' = 'off';

    const tick = () => {
      if (busy) return;
      busy = true;
      grab(warp)
        .then((frame) => {
          if (stopped) return;
          const r = step(detector, frame);
          detector = r.detector;
          for (const h of r.hits) onHitRef.current({ x: h.x * mmPerPx.x, y: h.y * mmPerPx.y });
          if (detector.status !== last) {
            last = detector.status;
            setResult({ status: last, error: null });
          }
        })
        .catch((e: unknown) => {
          // Pictures went missing, so what was seen before cannot be trusted to match what comes next:
          // drop half-confirmed spots and wait for steady frames again.
          if (!stopped && detector.status === 'watching') {
            detector = { ...detector, status: 'paused', candidates: [], steady: 0 };
          }
          if (!stopped)
            setResult({
              status: last,
              error: e instanceof Error ? e.message : 'No picture from the camera',
            });
        })
        .finally(() => {
          busy = false;
        });
    };
    const timer = setInterval(tick, FRAME_MS);
    tick();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [camera, calibration, caliberMm, resetKey, focused]);

  return result;
}
