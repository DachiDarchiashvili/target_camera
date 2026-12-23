import { useEffect, useRef, useState } from 'react';

import { DETECTION_OFF, startDetection, type Detection } from '@/camera/detectionLoop';
import type { CameraSource } from '@/camera/types';
import type { Calibration } from '@/domain/calibration';
import type { Point } from '@/domain/geometry';

type Options = {
  camera: CameraSource;
  calibration: Calibration | null;
  caliberMm: number | null;
  /** False ends detection; true starts it with a fresh reference. */
  on: boolean;
  /** True while the camera or target is being moved on purpose. The reference is kept. */
  held: boolean;
  /** A new value starts over with a fresh reference. */
  paper: number;
  /** A new hole, in millimetres from the target's top-left. */
  onHit: (mm: Point) => void;
};

/**
 * Watches the straightened target for new holes, on the screen or not. A new calibration starts over.
 * Does nothing without a real camera.
 */
export function useDetection({ camera, calibration, caliberMm, on, held, paper, onHit }: Options) {
  const [detection, setDetection] = useState<Detection>(DETECTION_OFF);
  const [lesson, setLesson] = useState(0);
  const latest = useRef({ onHit, held });
  useEffect(() => {
    latest.current = { onHit, held };
  }, [onHit, held]);

  useEffect(() => {
    const grab = camera.captureGray;
    if (!on || !grab || !calibration || !caliberMm) return;
    const stop = startDetection({
      grab,
      calibration,
      caliberMm,
      onHit: (mm) => latest.current.onHit(mm),
      held: () => latest.current.held,
      onChange: setDetection,
    });
    return () => {
      stop();
      setDetection(DETECTION_OFF);
    };
  }, [camera, calibration, caliberMm, on, paper, lesson]);

  return {
    detection,
    /** Learns a new reference from the current picture. Hits are kept. */
    relearn: () => setLesson((n) => n + 1),
  };
}
