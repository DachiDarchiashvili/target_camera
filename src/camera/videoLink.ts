import { t } from '@/i18n';

import { createReconnector, type Link } from './reconnect';

export type FrameSize = { width: number; height: number };

/** Plays a stream. Implemented by the native module. */
export type Video = {
  /** Resolves with the picture size once the first frame arrives. A size of 0 means unknown. */
  start: (url: string, expectedWidth: number, expectedHeight: number) => Promise<FrameSize>;
  stop: () => void;
  /** Called when a playing video stops arriving or fails. Returns an unsubscribe function. */
  onLost?: (listener: (reason: string) => void) => () => void;
  /** Waits before each try to bring a lost video back, in milliseconds. */
  retryDelaysMs?: number[];
};

type Target = { url: string; width: number; height: number };

/**
 * Owns the one video that plays: starts it, brings it back when it is lost, and stops it.
 * Only the newest start counts; an older one that finishes late changes nothing.
 */
export function createVideoLink(video: Video, onChange: (link: Link) => void) {
  /** What should be playing now. Null before the first picture and after a stop. */
  let playing: Target | null = null;
  /** What `stop` ended, for `resume`. */
  let stopped: Target | null = null;
  let frameSize: FrameSize | null = null;
  let turn = 0;
  let starting = false;
  /** Set when the video is lost before its start has been reported. */
  let lostEarly: string | null = null;

  /** Starts `target`; false when something newer took over meanwhile. */
  const start = async ({ url, width, height }: Target): Promise<boolean> => {
    const mine = ++turn;
    starting = true;
    lostEarly = null;
    try {
      const size = await video.start(url, width, height);
      if (mine !== turn) return false;
      frameSize = size;
      return true;
    } catch (error) {
      if (mine !== turn) return false;
      throw error;
    } finally {
      if (mine === turn) starting = false;
    }
  };

  const reconnector = createReconnector({
    delaysMs: video.retryDelaysMs,
    onChange,
    attempt: async () => {
      if (playing && (await start(playing)) && lostEarly !== null) throw new Error(lostEarly);
    },
  });

  const unsubscribe = video.onLost?.((reason) => {
    if (starting) lostEarly = reason;
    else if (playing) reconnector.lost(reason);
  });

  /** Ends whatever plays, is starting or is being brought back. */
  const halt = () => {
    const active = playing !== null || starting;
    turn++;
    starting = false;
    playing = null;
    reconnector.stop();
    if (active) video.stop();
  };

  return {
    /** Size of the pictures the video delivers, once it plays. */
    get frameSize() {
      return frameSize;
    },
    halt,
    /** Ends the video for good: nothing is left to resume. */
    forget() {
      halt();
      frameSize = null;
      if (!stopped) return;
      stopped = null;
      onChange({ state: 'live' });
    },
    /** Plays a new stream. Resolves with its picture size, or null when something newer took over. */
    async play(target: Target): Promise<FrameSize | null> {
      if (!(await start(target))) return null;
      playing = target;
      if (stopped) {
        stopped = null;
        onChange({ state: 'live' });
      }
      if (lostEarly !== null) reconnector.lost(lostEarly);
      return frameSize;
    },
    /** Stops the video on the user's request, until `resume`. */
    stop() {
      const target = playing;
      halt();
      if (!target) return;
      stopped = target;
      onChange({ state: 'stopped' });
    },
    /** Starts a stopped video again. */
    resume() {
      if (!stopped) return;
      playing = stopped;
      stopped = null;
      reconnector.lost(t('camera.restarting'));
    },
    /** Tries to bring a lost video back now. */
    retryNow: () => reconnector.retryNow(),
    dispose() {
      halt();
      unsubscribe?.();
    },
  };
}
