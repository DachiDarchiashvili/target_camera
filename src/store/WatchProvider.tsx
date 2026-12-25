import { usePathname } from 'expo-router';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import type { Detection } from '@/camera/detectionLoop';
import type { Link } from '@/camera/reconnect';
import { bulletMm } from '@/domain/calibers';
import { useDetection } from '@/hooks/useDetection';
import { useLink } from '@/hooks/useLink';
import { cameraNative } from '@/native/cameraNative';
import { askForNotifications, endWatching, showWatching } from '@/native/watching';

import { useAppStore } from './AppStore';

type Watch = {
  link: Link;
  detection: Detection;
  /** Learns a new reference from the current picture. Hits are kept. */
  relearn: () => void;
  setWatching: (on: boolean) => void;
};

const WatchContext = createContext<Watch | null>(null);

/**
 * Looks for new holes for as long as a session is on: on every screen and with the app in the
 * background, so that Biallistics always reads current data.
 */
export function WatchProvider({ children }: { children: ReactNode }) {
  const { state, dispatch, camera } = useAppStore();
  const { setup, calibration, log, paper } = state;
  const [watching, setWatching] = useState(false);
  const calibrating = usePathname().startsWith('/calibrate');
  const link = useLink(camera);

  // Without a calibration there is nothing to watch, and no notification should say there is.
  const on = watching && calibration !== null && link.state !== 'stopped' && camera.captureGray !== undefined;
  const { detection, relearn } = useDetection({
    camera,
    calibration,
    caliberMm: setup ? bulletMm(setup.caliberId, setup.customMm) : null,
    on,
    held: calibrating,
    paper,
    onHit: (point) => dispatch({ type: 'hitAdded', point, detected: true }),
  });

  const shots = log.hits.length;
  const title = link.state === 'reconnecting' ? 'Video lost. Reconnecting…' : 'Watching for holes';
  const text = shots === 1 ? '1 shot' : `${shots} shots`;
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    // `allowed` is here to show the notification again once the user has agreed to see it.
    if (on) showWatching(title, text).catch(() => {});
  }, [on, title, text, allowed]);
  useEffect(() => {
    if (!on) return;
    askForNotifications().then(setAllowed, () => {});
    return () => {
      endWatching().catch(() => {});
    };
  }, [on]);

  useEffect(() => {
    const subscription = cameraNative?.addListener('onWatchStopped', () => camera.stop?.());
    return () => subscription?.remove();
  }, [camera]);

  return <WatchContext value={{ link, detection, relearn, setWatching }}>{children}</WatchContext>;
}

function useWatchContext(): Watch {
  const watch = use(WatchContext);
  if (!watch) throw new Error('useWatchSession needs WatchProvider');
  return watch;
}

/** Keeps the session on while the calling screen exists, and tells how the video and detection are doing. */
export function useWatchSession(): Omit<Watch, 'setWatching'> {
  const { setWatching, ...watch } = useWatchContext();
  useEffect(() => {
    setWatching(true);
    return () => setWatching(false);
  }, [setWatching]);
  return watch;
}
