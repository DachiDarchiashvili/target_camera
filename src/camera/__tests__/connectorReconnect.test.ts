import { describe, expect, it } from 'vitest';

import { createConnector } from '@/camera/connector';
import type { Link } from '@/camera/reconnect';
import * as fx from '@/onvif/__tests__/fixtures';

const MEDIA = 'http://192.168.1.64/onvif/media_service';

function setup(startResults: ('ok' | string)[]) {
  const started: string[] = [];
  let lose: (reason: string) => void = () => {};
  let calls = 0;
  const connector = createConnector({
    probe: async () => [fx.defaultProbeMatches],
    env: {
      now: () => 0,
      random: () => 0,
      post: async (_url, body) => {
        if (/GetSystemDateAndTime/.test(body)) return { status: 200, text: fx.dateTime };
        if (/GetCapabilities/.test(body)) return { status: 200, text: fx.capabilities(MEDIA) };
        if (/GetProfiles/.test(body)) return { status: 200, text: fx.profiles };
        return { status: 200, text: fx.streamUri('rtsp://192.168.1.64:554/live/main') };
      },
    },
    video: {
      retryDelaysMs: [5],
      start: async (url) => {
        started.push(url);
        const result = startResults[Math.min(calls++, startResults.length - 1)];
        if (result !== 'ok') throw new Error(result);
        return { width: 2560, height: 1440 };
      },
      stop: () => {},
      onLost: (listener) => {
        lose = listener;
        return () => {};
      },
    },
  });
  const links: Link[] = [];
  connector.watch((l) => links.push(l));
  const play = () =>
    new Promise<void>((done) => {
      connector.run({ kind: 'auto', credentials: { username: 'admin', password: 'pw' } }, (u) => {
        if (u.id === 'video' && u.status === 'done') done();
      });
    });
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 5));
  };
  return { connector, links, started, play, lose: (r: string) => lose(r), until };
}

describe('lost video', () => {
  it('starts the same stream again, with the same login, and reports live', async () => {
    const t = setup(['ok']);
    await t.play();
    t.lose('stalled');
    await t.until(() => t.links.at(-1)?.state === 'live');
    expect(t.links[0]).toMatchObject({ state: 'reconnecting', attempt: 1, detail: 'stalled' });
    expect(t.links.at(-1)).toEqual({ state: 'live' });
    expect(t.started).toHaveLength(2);
    expect(t.started[1]).toBe(t.started[0]);
    expect(t.started[0]).toContain('admin:pw@');
  });

  it('keeps trying while the camera is away', async () => {
    const t = setup(['ok', 'no route', 'no route', 'ok']);
    await t.play();
    t.lose('stalled');
    await t.until(() => t.links.at(-1)?.state === 'live');
    expect(t.started).toHaveLength(4);
    expect(t.links.some((l) => l.state === 'reconnecting' && l.detail === 'no route')).toBe(true);
  });

  it('ignores a loss when nothing was playing', async () => {
    const t = setup(['ok']);
    t.lose('stalled');
    await new Promise((r) => setTimeout(r, 20));
    expect(t.links).toEqual([]);
  });
});
