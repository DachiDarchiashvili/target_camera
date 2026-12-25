import { t } from '@/i18n';
import { later } from '@/timers';

/** What the video link is doing, for the screen. */
export type Link =
  | { state: 'live' }
  | { state: 'reconnecting'; attempt: number; detail: string }
  /** Stopped by the user, until they resume it. */
  | { state: 'stopped' };

type Deps = {
  /** Starts the video again. Rejects with a reason if it does not come back. */
  attempt: () => Promise<void>;
  onChange: (link: Link) => void;
  /** Milliseconds to wait before each try; the last one repeats. */
  delaysMs?: number[];
};

export type Reconnector = {
  /** The video stopped arriving. Does nothing while already reconnecting. */
  lost(reason: string): void;
  /** Tries again now instead of waiting. */
  retryNow(): void;
  /** Gives up on any reconnecting, for example when the connection is started over. */
  stop(): void;
};

/** Brings a lost video back by itself, waiting a little longer after each failure. */
export function createReconnector({ attempt, onChange, delaysMs = [500, 1000, 2000, 4000, 8000] }: Deps): Reconnector {
  let running = false;
  let generation = 0;
  let cancel = () => {};
  let wake: (() => void) | undefined;

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      wake = resolve;
      cancel = later(resolve, ms);
    });

  const run = async (reason: string, mine: number) => {
    let tries = 0;
    let detail = reason;
    while (generation === mine) {
      onChange({ state: 'reconnecting', attempt: tries + 1, detail });
      await wait(delaysMs[Math.min(tries, delaysMs.length - 1)]);
      if (generation !== mine) return;
      try {
        await attempt();
        if (generation !== mine) return;
        running = false;
        onChange({ state: 'live' });
        return;
      } catch (error) {
        detail = error instanceof Error ? error.message : t('camera.notBack');
        tries++;
      }
    }
  };

  return {
    lost(reason) {
      if (running) return;
      running = true;
      generation++;
      void run(reason, generation);
    },
    retryNow() {
      if (!running) return;
      cancel();
      wake?.();
    },
    stop() {
      generation++;
      cancel();
      wake?.();
      if (running) {
        running = false;
        onChange({ state: 'live' });
      }
    },
  };
}
