import { describe, expect, it } from 'vitest';

import { createConnector } from '@/camera/connector';
import type { StepUpdate } from '@/camera/types';
import type { Env } from '@/onvif/client';
import * as fx from '@/onvif/__tests__/fixtures';

const MEDIA = 'http://192.168.1.64/onvif/media_service';

type Video = NonNullable<Parameters<typeof createConnector>[0]['video']>;

function setup(
  options: { probe?: () => Promise<string[]>; loginOk?: (body: string) => boolean; video?: Video; profiles?: string } = {},
) {
  const posted: string[] = [];
  const env: Env = {
    now: () => 0,
    random: () => 0,
    post: async (url, body) => {
      posted.push(url);
      if (/GetSystemDateAndTime/.test(body)) return { status: 200, text: fx.dateTime };
      const allowed = options.loginOk ? options.loginOk(body) : true;
      if (!allowed) return { status: 400, text: fx.fault('ter:NotAuthorized', 'Sender not authorized') };
      if (/GetCapabilities/.test(body)) return { status: 200, text: fx.capabilities(MEDIA) };
      if (/GetProfiles/.test(body)) return { status: 200, text: options.profiles ?? fx.profiles };
      return { status: 200, text: fx.streamUri('rtsp://192.168.1.64:554/live/main') };
    },
  };
  const connector = createConnector({
    probe: options.probe ?? (async () => [fx.defaultProbeMatches]),
    env,
    video: options.video,
  });
  return { connector, posted };
}

/** Runs one connection to its end and returns what the screen would have seen. */
async function run(
  connector: ReturnType<typeof createConnector>,
  input: Parameters<ReturnType<typeof createConnector>['run']>[0],
) {
  const updates: StepUpdate[] = [];
  await new Promise<void>((done) => {
    connector.run(input, (u) => {
      updates.push(u);
      if ((u.status === 'failed' && u.id !== 'saved') || (u.id === 'video' && u.status === 'done')) done();
    });
  });
  return updates;
}
const summary = (updates: StepUpdate[]) => updates.map((u) => `${u.id}:${u.status}`);
const lastOf = (updates: StepUpdate[]) => updates.at(-1)!;

describe('automatic connection', () => {
  it('finds the camera and its stream when no login is needed', async () => {
    const { connector } = setup();
    const updates = await run(connector, { kind: 'auto', credentials: null });
    expect(summary(updates)).toEqual([
      'saved:failed', 'discover:working', 'discover:done',
      'login:working', 'login:done', 'video:working', 'video:done',
    ]);
    expect(updates.find((u) => u.id === 'discover' && u.status === 'done')!.detail).toBe(
      'Found IT7-PCS at 192.168.1.64',
    );
    expect(lastOf(updates).detail).toContain('640×360 H.264');
    expect(connector.stream?.uri).toBe('rtsp://192.168.1.64:554/live/main');
  });

  it('says so when no camera answers', async () => {
    const { connector } = setup({ probe: async () => [] });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(last).toMatchObject({ id: 'discover', status: 'failed' });
    expect(last.detail).toMatch(/No camera answered/);
  });

  it('says so when the search itself fails', async () => {
    const { connector } = setup({ probe: async () => { throw new Error('Wi-Fi is off'); } });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(last).toMatchObject({ id: 'discover', status: 'failed', detail: 'Wi-Fi is off' });
  });

  it('asks for a login, and does not search again once given one', async () => {
    let probes = 0;
    const { connector, posted } = setup({
      probe: async () => { probes++; return [fx.defaultProbeMatches]; },
      loginOk: (body) => body.includes('Security'),
    });
    const first = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(first).toMatchObject({ id: 'login', status: 'failed', needsLogin: true });

    const second = await run(connector, { kind: 'auto', credentials: { username: 'admin', password: 'x' } });
    expect(probes).toBe(1);
    expect(summary(second)).not.toContain('discover:working');
    expect(lastOf(second)).toMatchObject({ id: 'video', status: 'done' });
    expect(second.find((u) => u.id === 'login' && u.status === 'done')!.detail).toBe('Logged in as admin');
    expect(posted.length).toBeGreaterThan(4);
  });

  it('shows which address wants the login, and keeps the first camera that answered', async () => {
    const spoof = fx.probeMatches('http://10.9.9.9/onvif/device_service', 'onvif://www.onvif.org/name/Other')
      .replace('urn:uuid:8f1c-0001', 'urn:uuid:8f1c-0001');
    const { connector } = setup({
      probe: async () => [fx.defaultProbeMatches, spoof],
      loginOk: (body) => body.includes('Security'),
    });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(last).toMatchObject({ id: 'login', needsLogin: true });
    expect(last.detail).toContain('192.168.1.64');
  });

  it('keeps the first answer for each camera when later ones claim the same id', async () => {
    const other = (host: string) => fx.probeMatches(`http://${host}/onvif/device_service`, '');
    const { connector, posted } = setup({
      probe: async () => [fx.defaultProbeMatches, other('10.9.9.9'), other('10.8.8.8')],
    });
    await run(connector, { kind: 'auto', credentials: null });
    expect(posted[0]).toBe('http://192.168.1.64:80/onvif/device_service');
  });

  it('asks again, with a different message, after a wrong password', async () => {
    const { connector } = setup({ loginOk: () => false });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: { username: 'admin', password: 'no' } }));
    expect(last).toMatchObject({ id: 'login', status: 'failed', needsLogin: true, detail: 'Wrong username or password' });
  });

  it('stops reporting once cancelled', async () => {
    const { connector } = setup();
    const seen: StepUpdate[] = [];
    const cancel = connector.run({ kind: 'auto', credentials: null }, (u) => seen.push(u));
    cancel();
    await new Promise((r) => setTimeout(r, 20));
    expect(seen.filter((u) => u.id === 'video')).toEqual([]);
  });
});

describe('manual connection', () => {
  it('talks ONVIF to a typed address', async () => {
    const { connector, posted } = setup();
    const updates = await run(connector, { kind: 'manual', address: '192.168.1.64', credentials: null });
    expect(posted[0]).toBe('http://192.168.1.64/onvif/device_service');
    expect(summary(updates)).toEqual(['login:working', 'login:done', 'video:working', 'video:done']);
  });

  it('keeps a typed port', async () => {
    const { connector, posted } = setup();
    await run(connector, { kind: 'manual', address: ' http://192.168.1.64:8080 ', credentials: null });
    expect(posted[0]).toBe('http://192.168.1.64:8080/onvif/device_service');
  });

  it('uses a typed stream address as it is', async () => {
    const { connector, posted } = setup();
    const updates = await run(connector, {
      kind: 'manual',
      address: 'rtsp://192.168.1.64:554/live/main',
      credentials: null,
    });
    expect(posted).toEqual([]);
    expect(lastOf(updates)).toMatchObject({ id: 'video', status: 'done' });
    expect(connector.stream?.uri).toBe('rtsp://192.168.1.64:554/live/main');
  });

  it('rejects an empty address', async () => {
    const { connector } = setup();
    const last = lastOf(await run(connector, { kind: 'manual', address: '  ', credentials: null }));
    expect(last).toMatchObject({ id: 'login', status: 'failed' });
  });
});

describe('video', () => {
  const login = { username: 'admin', password: 'p@ss' };

  it('starts the stream with the login and the size the camera promised', async () => {
    const started: unknown[][] = [];
    const video: Video = {
      start: async (...args) => { started.push(args); return { width: 640, height: 360 }; },
      stop: () => {},
    };
    const { connector } = setup({ video });
    const updates = await run(connector, { kind: 'auto', credentials: login });
    expect(started).toEqual([['rtsp://admin:p%40ss@192.168.1.64:554/live/main', 640, 360]]);
    expect(summary(updates).slice(-2)).toEqual(['video:working', 'video:done']);
    expect(lastOf(updates).detail).toBe('Video is playing: 640×360 H.264');
  });

  it('does not try to play H.265, and says how to fix it', async () => {
    let started = 0;
    const video: Video = { start: async () => { started++; return { width: 1, height: 1 }; }, stop: () => {} };
    const { connector } = setup({
      video,
      profiles: fx.profiles.replace('<tt:Encoding>H264</tt:Encoding>', '<tt:Encoding>H265</tt:Encoding>'),
    });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(started).toBe(0);
    expect(last).toMatchObject({ id: 'video', status: 'failed' });
    expect(last.detail).toMatch(/H\.265.*H\.264/);
  });

  it('reports why the video did not start', async () => {
    const video: Video = { start: async () => { throw new Error('No video arrived'); }, stop: () => {} };
    const { connector } = setup({ video });
    const last = lastOf(await run(connector, { kind: 'auto', credentials: null }));
    expect(last).toMatchObject({ id: 'video', status: 'failed', detail: 'No video arrived' });
  });

  it('stops the stream when the run is cancelled before the video arrives', async () => {
    let stopped = 0;
    let finish: (size: { width: number; height: number }) => void = () => {};
    const video: Video = {
      start: () => new Promise((resolve) => { finish = resolve; }),
      stop: () => { stopped++; },
    };
    const { connector } = setup({ video });
    const seen: StepUpdate[] = [];
    const cancel = connector.run({ kind: 'auto', credentials: null }, (u) => seen.push(u));
    await new Promise((r) => setTimeout(r, 20));
    cancel();
    finish({ width: 1, height: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(stopped).toBe(1);
    expect(seen.some((u) => u.id === 'video' && u.status === 'done')).toBe(false);
  });

  it('plays a typed stream address, asking for no particular size', async () => {
    const started: unknown[][] = [];
    const video: Video = { start: async (...args) => { started.push(args); return { width: 640, height: 360 }; }, stop: () => {} };
    const { connector } = setup({ video });
    await run(connector, { kind: 'manual', address: 'rtsp://192.168.1.64/live', credentials: login });
    expect(started).toEqual([['rtsp://admin:p%40ss@192.168.1.64/live', 0, 0]]);
  });
});
