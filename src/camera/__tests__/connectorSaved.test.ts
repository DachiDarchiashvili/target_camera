import { describe, expect, it } from 'vitest';

import { createConnector, type SavedCamera } from '@/camera/connector';
import type { StepUpdate } from '@/camera/types';
import type { Video } from '@/camera/videoLink';
import type { Link } from '@/camera/reconnect';
import * as fx from '@/onvif/__tests__/fixtures';

const MEDIA = 'http://192.168.1.64/onvif/media_service';
const saved: SavedCamera = {
  id: 'urn:uuid:8f1c-0001',
  name: 'IT7-PCS',
  serviceUrl: 'http://192.168.1.50:80/onvif/device_service',
  username: 'admin',
  password: 'secret',
};

function setup(options: { reachable: string[]; loginOk?: boolean; known?: SavedCamera | null; video?: Video }) {
  const remembered: SavedCamera[] = [];
  const posted: string[] = [];
  let forgotten = 0;
  const connector = createConnector({
    video: options.video,
    forget: () => forgotten++,
    probe: async () => [fx.defaultProbeMatches],
    saved: () => (options.known === undefined ? saved : options.known),
    remember: (c) => remembered.push(c),
    env: {
      now: () => 0,
      random: () => 0,
      post: async (url, body) => {
        posted.push(url);
        if (!options.reachable.some((host) => url.includes(host))) throw new Error('timeout');
        if (/GetSystemDateAndTime/.test(body)) return { status: 200, text: fx.dateTime };
        if (options.loginOk === false) return { status: 400, text: fx.fault('ter:NotAuthorized', 'no') };
        if (/GetCapabilities/.test(body)) return { status: 200, text: fx.capabilities(MEDIA) };
        if (/GetProfiles/.test(body)) return { status: 200, text: fx.profiles };
        return { status: 200, text: fx.streamUri('rtsp://192.168.1.64:554/live/main') };
      },
    },
  });
  return { connector, remembered, posted, forgotten: () => forgotten };
}

const play = (connector: ReturnType<typeof setup>['connector']) =>
  new Promise<StepUpdate[]>((done) => {
    const updates: StepUpdate[] = [];
    connector.run({ kind: 'auto', credentials: null }, (u) => {
      updates.push(u);
      if (u.id === 'video' && u.status === 'done') done(updates);
      if (u.id === 'login' && u.status === 'failed') done(updates);
      if (u.id === 'discover' && u.status === 'failed') done(updates);
    });
  });

const summary = (updates: StepUpdate[]) => updates.map((u) => `${u.id}:${u.status}`);

describe('saved camera', () => {
  it('uses the saved camera and skips the search when it answers', async () => {
    const { connector } = setup({ reachable: ['192.168.1.50', '192.168.1.64'] });
    const updates = await play(connector);
    expect(summary(updates)).not.toContain('discover:working');
    expect(updates.find((u) => u.id === 'saved' && u.status === 'done')).toBeTruthy();
    expect(updates.find((u) => u.id === 'login' && u.status === 'done')!.detail).toBe('Logged in as admin');
  });

  it('finds the saved camera at a new address but asks for the login before trusting it', async () => {
    const { connector, remembered, posted } = setup({ reachable: ['192.168.1.64'] });
    const updates = await play(connector);
    expect(summary(updates)).toContain('saved:failed');
    expect(summary(updates)).toContain('discover:done');
    expect(updates.at(-1)).toMatchObject({ id: 'login', status: 'failed', needsLogin: true });
    expect(updates.at(-1)!.detail).toContain('192.168.1.64');
    // Nothing, least of all the saved login, went to the new address, and nothing was saved.
    expect(posted.filter((u) => u.includes('192.168.1.64'))).toEqual([]);
    expect(remembered).toEqual([]);

    // Once the user logs in, the new address is used and remembered.
    await new Promise<void>((done) =>
      connector.run({ kind: 'auto', credentials: { username: 'admin', password: 'new' } }, (u) => {
        if (u.id === 'video' && u.status === 'done') done();
      }),
    );
    expect(remembered.at(-1)).toMatchObject({ id: saved.id, serviceUrl: 'http://192.168.1.64:80/onvif/device_service', password: 'new' });
  });

  it('asks for a new login when the saved one is refused', async () => {
    const { connector } = setup({ reachable: ['192.168.1.50'], loginOk: false });
    const updates = await play(connector);
    expect(updates.at(-1)).toMatchObject({ id: 'login', status: 'failed', needsLogin: true });
    expect(summary(updates)).not.toContain('discover:working');
  });

  it('remembers a camera that needs no login, with an empty login', async () => {
    const { connector, remembered } = setup({ reachable: ['192.168.1.64'], known: null });
    await play(connector);
    expect(remembered.at(-1)).toMatchObject({ id: saved.id, username: '' });
  });
});

describe('forgetting the camera', () => {
  const fakeVideo = () => {
    const video = {
      stops: 0,
      start: async () => ({ width: 1920, height: 1080 }),
      stop: () => {
        video.stops++;
      },
    };
    return video;
  };
  const reachable = ['192.168.1.50', '192.168.1.64'];

  it('forgets the camera and ends the video', async () => {
    const video = fakeVideo();
    const { connector, forgotten } = setup({ reachable, video });
    await play(connector);
    expect(connector.frameSize).not.toBeNull();
    connector.forget();
    expect(video.stops).toBe(1);
    expect(connector.stream).toBeNull();
    expect(connector.frameSize).toBeNull();
    expect(forgotten()).toBe(1);
  });

  it('is no longer stopped once a stopped video is forgotten', async () => {
    const { connector } = setup({ reachable, video: fakeVideo() });
    const links: Link['state'][] = [];
    connector.watch((link) => links.push(link.state));
    await play(connector);
    connector.stop();
    connector.forget();
    expect(links).toEqual(['stopped', 'live']);
  });

  it('does not remember the camera again from a login still under way', async () => {
    const { connector, remembered } = setup({ reachable });
    connector.run({ kind: 'auto', credentials: null }, () => {});
    connector.forget();
    await new Promise((done) => setTimeout(done, 0));
    expect(remembered).toEqual([]);
    expect(connector.stream).toBeNull();
  });

  it('does not reuse the camera found before', async () => {
    const { connector } = setup({ reachable, known: null });
    await play(connector);
    connector.forget();
    const updates: StepUpdate[] = [];
    await new Promise<void>((done) =>
      connector.run({ kind: 'auto', credentials: { username: 'admin', password: 'new' } }, (u) => {
        updates.push(u);
        if (u.id === 'video' && u.status === 'done') done();
      }),
    );
    expect(summary(updates)).toContain('discover:working');
  });
});
