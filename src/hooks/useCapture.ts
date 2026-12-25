import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CameraSource } from '@/camera/types';
import type { Warp } from '@/domain/calibration';

import { useAppActive } from './useAppActive';

type Result = {
  /** Image file of the latest real picture; null while simulated or before the first one arrives. */
  uri: string | null;
  /** Why the last picture failed, if it did. */
  error: string | null;
  /** Take another picture now. */
  retake: () => void;
};

/**
 * Real pictures from the camera. Takes one when the screen opens, and then every `everyMs` when given.
 * Only the screen being shown asks, because earlier screens stay mounted underneath and the app keeps
 * running in the background. Without a real camera (`camera.capture` absent) it stays empty and the
 * simulated scene is shown.
 */
export function useCapture(camera: CameraSource, warp?: Warp, everyMs?: number): Result {
  const [uri, setUri] = useState<string | null>(null);
  const { t } = useTranslation();
  // Empty for a failure that came without a message of its own.
  const [error, setError] = useState<string | null>(null);
  const active = useAppActive();
  const focused = useIsFocused();
  const visible = active && focused;
  const busy = useRef(false);
  const warpRef = useRef(warp);
  useEffect(() => {
    warpRef.current = warp;
  }, [warp]);

  const take = useCallback(() => {
    if (!camera.capture || busy.current) return;
    busy.current = true;
    camera
      .capture(warpRef.current)
      .then((frame) => {
        setUri(frame.uri);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : ''))
      .finally(() => {
        busy.current = false;
      });
  }, [camera]);

  useEffect(() => {
    if (!visible) return;
    take();
    if (!everyMs) return;
    const timer = setInterval(take, everyMs);
    return () => clearInterval(timer);
  }, [take, everyMs, visible]);

  return { uri, error: error === '' ? t('calibrate.noPicture') : error, retake: take };
}
