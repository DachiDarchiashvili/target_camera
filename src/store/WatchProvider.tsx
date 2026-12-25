import { usePathname } from 'expo-router';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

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
  /** Whether the camera's stream carries sound. Null until the video plays. */
  hasAudio: boolean | null;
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
  const { setup, calibration, log, paper, streamAudio, hitEffect, detectedId } = state;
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

  const { t } = useTranslation();
  const title = t(link.state === 'reconnecting' ? 'watching.reconnecting' : 'watching.title');
  const text = t('live.shots', { count: log.hits.length });
  const channelName = t('watching.channel');
  const stopLabel = t('watching.stop');
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    // `allowed` is here to show the notification again once the user has agreed to see it.
    if (on) showWatching(title, text, channelName, stopLabel).catch(() => {});
  }, [on, title, text, channelName, stopLabel, allowed]);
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

  useEffect(() => {
    cameraNative?.setStreamAudio(streamAudio).catch(() => {});
  }, [streamAudio, link.state]);

  // The link counts as live before the first video too; a session screen means the video has played.
  const [heard, setHeard] = useState<boolean | null>(null);
  const playing = watching && link.state === 'live';
  useEffect(() => {
    if (playing) cameraNative?.streamHasAudio().then(setHeard, () => {});
  }, [playing]);
  const hasAudio = link.state === 'live' ? heard : null;

  // One beep for each newly detected hole; changing the setting alone makes none.
  const beeped = useRef(detectedId);
  useEffect(() => {
    if (detectedId === beeped.current) return;
    beeped.current = detectedId;
    if (detectedId !== null && hitEffect === 'audio') cameraNative?.playBeep().catch(() => {});
  }, [detectedId, hitEffect]);

  return <WatchContext value={{ link, detection, hasAudio, relearn, setWatching }}>{children}</WatchContext>;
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
