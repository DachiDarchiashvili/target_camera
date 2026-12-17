import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createReconnector, type Link } from '@/camera/reconnect';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(results: ('ok' | string)[]) {
  const links: Link[] = [];
  let calls = 0;
  const reconnector = createReconnector({
    attempt: async () => {
      const result = results[Math.min(calls++, results.length - 1)];
      if (result !== 'ok') throw new Error(result);
    },
    onChange: (l) => links.push(l),
    delaysMs: [100, 200],
  });
  return { reconnector, links, calls: () => calls };
}

describe('reconnector', () => {
  it('tries again after a wait and reports live when the video is back', async () => {
    const { reconnector, links, calls } = setup(['ok']);
    reconnector.lost('stalled');
    expect(links).toEqual([{ state: 'reconnecting', attempt: 1, detail: 'stalled' }]);
    await vi.advanceTimersByTimeAsync(99);
    expect(calls()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls()).toBe(1);
    expect(links.at(-1)).toEqual({ state: 'live' });
  });

  it('keeps trying with the last wait repeating, and shows the latest reason', async () => {
    const { reconnector, links, calls } = setup(['no route', 'no route', 'ok']);
    reconnector.lost('stalled');
    await vi.advanceTimersByTimeAsync(100); // first try fails
    expect(links.at(-1)).toEqual({ state: 'reconnecting', attempt: 2, detail: 'no route' });
    await vi.advanceTimersByTimeAsync(199);
    expect(calls()).toBe(1);
    await vi.advanceTimersByTimeAsync(1); // second try fails
    await vi.advanceTimersByTimeAsync(200); // third works
    expect(calls()).toBe(3);
    expect(links.at(-1)).toEqual({ state: 'live' });
  });

  it('ignores a second loss while reconnecting', async () => {
    const { reconnector, links } = setup(['ok']);
    reconnector.lost('a');
    reconnector.lost('b');
    expect(links).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
  });

  it('retries at once on request', async () => {
    const { reconnector, calls } = setup(['ok']);
    reconnector.lost('a');
    reconnector.retryNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls()).toBe(1);
  });

  it('stops quietly, and can start again after', async () => {
    const { reconnector, links, calls } = setup(['no']);
    reconnector.lost('a');
    reconnector.stop();
    expect(links.at(-1)).toEqual({ state: 'live' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls()).toBe(0);
    reconnector.lost('b');
    expect(links.at(-1)).toMatchObject({ state: 'reconnecting' });
    reconnector.stop();
  });
});
