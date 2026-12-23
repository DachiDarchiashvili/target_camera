type Wait = (ms: number) => Promise<void>;

let wait: Wait | null = null;

/** Lets the phone keep the time for `later`. With null, JavaScript timers do. */
export function waitWith(next: Wait | null): void {
  wait = next;
}

/**
 * Runs something once after `ms`, and returns how to cancel it. Use this instead of `setTimeout` for
 * work that must go on in the background: React Native runs JavaScript timers on the screen's refresh
 * signal, which Samsung phones stop for apps that are not on the screen.
 */
export function later(run: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelled = false;
  if (wait) {
    wait(ms).then(
      () => {
        if (!cancelled) run();
      },
      () => {
        if (!cancelled) timer = setTimeout(run, ms);
      },
    );
  } else {
    timer = setTimeout(run, ms);
  }
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
