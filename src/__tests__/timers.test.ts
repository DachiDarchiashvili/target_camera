import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { later, waitWith } from '../timers';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  waitWith(null);
  vi.useRealTimers();
});

describe('later', () => {
  it('uses JavaScript timers when the phone offers none', () => {
    const run = vi.fn();
    later(run, 100);
    later(run, 100)();
    vi.advanceTimersByTime(100);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs with no JavaScript timer at all once the phone keeps the time', async () => {
    let ring = () => {};
    const wait = vi.fn((_ms: number) => new Promise<void>((resolve) => (ring = resolve)));
    waitWith(wait);
    const run = vi.fn();
    later(run, 100);
    expect(wait).toHaveBeenCalledWith(100);
    expect(vi.getTimerCount()).toBe(0);
    ring();
    await Promise.resolve();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not run after it was cancelled', async () => {
    let ring = () => {};
    waitWith(() => new Promise<void>((resolve) => (ring = resolve)));
    const run = vi.fn();
    later(run, 100)();
    ring();
    await Promise.resolve();
    expect(run).not.toHaveBeenCalled();
  });

  it('falls back to a JavaScript timer when the phone timer fails', async () => {
    waitWith(() => Promise.reject(new Error('gone')));
    const run = vi.fn();
    later(run, 100);
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
