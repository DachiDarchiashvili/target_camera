import { describe, expect, it } from 'vitest';

import { createConnector } from '@/camera/connector';
import type { Link } from '@/camera/reconnect';
import type { StepUpdate } from '@/camera/types';
import * as fx from '@/onvif/__tests__/fixtures';

type Size = { width: number; height: number };
const SIZE: Size = { width: 2560, height: 1440 };
const settle = () => new Promise((r) => setTimeout(r, 25));

/** A connector whose video starts are answered by hand, and whose camera answers only on `reachable`. */
function setup({ reachable = '', known = false } = {}) {
  const events: string[] = [];
  const starts: { resolve: (s: Size) => void; reject: (e: Error) => void }[] = [];
  const links: Link['state'][] = [];
  let lose: (reason: string) => void = () => {};
  const connector = createConnector({
    probe: async () => [],
    saved: () =>
      known
        ? { id: 'a', name: null, serviceUrl: 'http://10.0.0.9/onvif/device_service', username: 'admin', password: 'pw' }
        : null,
    env: {
      now: () => 0,
      random: () => 0,
      post: async (url, body) => {
        if (!reachable || !url.includes(reachable)) throw new Error('timeout');
        if (/GetSystemDateAndTime/.test(body)) return { status: 200, text: fx.dateTime };
        if (/GetCapabilities/.test(body)) return { status: 200, text: fx.capabilities(`http://${reachable}/onvif/media_service`) };
        if (/GetProfiles/.test(body)) return { status: 200, text: fx.profiles };
        return { status: 200, text: fx.streamUri(`rtsp://${reachable}/live`) };
      },
    },
    video: {
      retryDelaysMs: [1],
      start: (url) => {
        events.push(`start ${url}`);
        return new Promise((resolve, reject) => starts.push({ resolve, reject }));
      },
      stop: () => events.push('stop'),
      onLost: (l) => {
        lose = l;
        return () => {
          lose = () => {};
        };
      },
    },
  });
  connector.watch((l) => links.push(l.state));
  const steps: Partial<Record<StepUpdate['id'], string>> = {};
  const run = (address: string, credentials: { username: string; password: string } | null = null) =>
    connector.run({ kind: 'manual', address, credentials }, (u) => (steps[u.id] = u.status));
  return { connector, events, starts, links, steps, run, lose: (r: string) => lose(r) };
}

describe('starting over', () => {
  it('stops the old video even when the new camera cannot be reached', async () => {
    const t = setup();
    t.run('rtsp://1.1.1.1/one');
    t.starts[0].resolve(SIZE);
    await settle();
    t.run('9.9.9.9');
    await settle();
    expect(t.events).toEqual(['start rtsp://1.1.1.1/one', 'stop']);
    expect(t.steps.login).toBe('failed');
  });

  it('does not let a cancelled run stop the video of the next one', async () => {
    const t = setup();
    const cancel = t.run('rtsp://1.1.1.1/one');
    await settle();
    cancel();
    t.run('rtsp://1.1.1.1/two');
    await settle();
    t.starts[0].resolve(SIZE);
    await settle();
    expect(t.events.lastIndexOf('stop')).toBeLessThan(t.events.indexOf('start rtsp://1.1.1.1/two'));
  });
});

describe('a loss at an awkward moment', () => {
  it('reconnects when the video is lost while its start is still being reported', async () => {
    const t = setup();
    t.run('rtsp://1.1.1.1/one');
    await settle();
    t.lose('gone');
    t.starts[0].resolve(SIZE);
    await settle();
    expect(t.starts).toHaveLength(2);
    t.starts[1].resolve(SIZE);
    await settle();
    expect(t.links.at(-1)).toBe('live');
  });
});

describe('a login inside a typed stream address', () => {
  it('is kept when no password was typed', async () => {
    const t = setup();
    t.run('rtsp://bob:pw@10.0.0.5/s', { username: 'admin', password: '' });
    await settle();
    expect(t.events).toEqual(['start rtsp://bob:pw@10.0.0.5/s']);
  });

  it('gives way to a typed password', async () => {
    const t = setup();
    t.run('rtsp://bob:pw@10.0.0.5/s', { username: 'admin', password: 'x' });
    await settle();
    expect(t.events).toEqual(['start rtsp://admin:x@10.0.0.5/s']);
  });
});

describe('the login step', () => {
  it('does not stay busy when the saved camera is away and none is found', async () => {
    const t = setup({ known: true });
    t.connector.run({ kind: 'auto', credentials: null }, (u) => (t.steps[u.id] = u.status));
    await settle();
    expect(t.steps).toMatchObject({ saved: 'failed', discover: 'failed', login: 'waiting' });
  });
});

describe('stopping and resuming', () => {
  it('stops the video until asked to resume it', async () => {
    const t = setup();
    t.run('rtsp://1.1.1.1/one');
    t.starts[0].resolve(SIZE);
    await settle();
    t.connector.stop();
    t.lose('late news');
    await settle();
    expect(t.events).toEqual(['start rtsp://1.1.1.1/one', 'stop']);
    expect(t.links).toEqual(['stopped']);

    t.connector.resume();
    await settle();
    expect(t.events.at(-1)).toBe('start rtsp://1.1.1.1/one');
    t.starts[1].resolve(SIZE);
    await settle();
    expect(t.links.at(-1)).toBe('live');
  });

  it('stops while it is reconnecting', async () => {
    const t = setup();
    t.run('rtsp://1.1.1.1/one');
    t.starts[0].resolve(SIZE);
    await settle();
    t.lose('gone');
    await settle();
    t.connector.stop();
    t.starts[1].reject(new Error('stopped'));
    await settle();
    expect(t.starts).toHaveLength(2);
    expect(t.links.at(-1)).toBe('stopped');
  });

  it('ignores the camera after it is disposed of', async () => {
    const t = setup();
    t.run('rtsp://1.1.1.1/one');
    t.starts[0].resolve(SIZE);
    await settle();
    t.connector.dispose();
    t.lose('gone');
    await settle();
    expect(t.starts).toHaveLength(1);
    expect(t.events.at(-1)).toBe('stop');
  });
});
