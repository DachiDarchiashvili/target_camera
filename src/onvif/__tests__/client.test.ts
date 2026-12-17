import { describe, expect, it } from 'vitest';

import { connectOnvif, OnvifError, safeRehost, type Env } from '@/onvif/client';
import { passwordDigest } from '@/onvif/security';
import * as fx from './fixtures';

const DEVICE = 'http://192.168.1.64:80/onvif/device_service';
const MEDIA = 'http://192.168.1.64/onvif/media_service';
const URI = 'rtsp://192.168.1.64:554/live/main';
const CAMERA_CLOCK = Date.UTC(2026, 11, 17, 10, 5, 30);

type Call = { url: string; body: string };

/** A camera that answers each ONVIF call from `replies`, recording what it was sent. */
function fakeCamera(replies: Partial<Record<string, string | { status: number; text: string } | Error>> = {}) {
  const calls: Call[] = [];
  const answer = (name: string, fallback: string) => replies[name] ?? fallback;
  const env: Env = {
    now: () => CAMERA_CLOCK + 3_600_000, // the phone is an hour ahead
    random: () => 0.5,
    post: async (url, body) => {
      calls.push({ url, body });
      const name =
        /GetSystemDateAndTime/.test(body) ? 'time'
        : /GetCapabilities/.test(body) ? 'capabilities'
        : /GetProfiles/.test(body) ? 'profiles'
        : 'stream';
      const reply = answer(name, {
        time: fx.dateTime,
        capabilities: fx.capabilities(MEDIA),
        profiles: fx.profiles,
        stream: fx.streamUri(URI),
      }[name]!);
      if (reply instanceof Error) throw reply;
      return typeof reply === 'string' ? { status: 200, text: reply } : reply;
    },
  };
  return { env, calls };
}

const login = { username: 'admin', password: 'secret' };

describe('connectOnvif', () => {
  it('finds the biggest H.264 stream without a login when the camera allows it', async () => {
    const { env, calls } = fakeCamera();
    const stream = await connectOnvif(env, DEVICE, null);
    expect(stream).toEqual({
      uri: URI,
      mediaUrl: MEDIA,
      profile: { token: 'sub', name: 'SubStream', encoding: 'H264', width: 640, height: 360 },
    });
    expect(calls.map((c) => c.url)).toEqual([DEVICE, DEVICE, MEDIA, MEDIA]);
    expect(calls.some((c) => c.body.includes('Security'))).toBe(false);
    expect(calls[3].body).toContain('<trt:ProfileToken>sub</trt:ProfileToken>');
  });

  it('signs requests with the camera clock, not the phone clock', async () => {
    const { env, calls } = fakeCamera();
    await connectOnvif(env, DEVICE, login);
    expect(calls[0].body).not.toContain('Security'); // the clock is read before logging in
    const created = '2026-12-17T10:05:30Z';
    for (const call of calls.slice(1)) {
      expect(call.body).toContain(`<wsu:Created>${created}</wsu:Created>`);
      const nonce = Uint8Array.from({ length: 16 }, () => Math.floor(0.5 * 256));
      expect(call.body).toContain(passwordDigest(nonce, created, 'secret'));
    }
  });

  it('reports a login problem when asked for one without credentials', async () => {
    const { env } = fakeCamera({
      capabilities: { status: 400, text: fx.fault('ter:NotAuthorized', 'Sender not authorized') },
    });
    await expect(connectOnvif(env, DEVICE, null)).rejects.toMatchObject({ kind: 'auth' });
  });

  it('reports a login problem for wrong credentials', async () => {
    const { env } = fakeCamera({ profiles: { status: 401, text: '' } });
    await expect(connectOnvif(env, DEVICE, login)).rejects.toMatchObject({ kind: 'auth' });
  });

  it('reports an unreachable camera', async () => {
    const { env } = fakeCamera({ time: new Error('Network request failed') });
    await expect(connectOnvif(env, DEVICE, null)).rejects.toMatchObject({ kind: 'unreachable' });
  });

  it('carries on with the phone clock when the camera will not tell its time', async () => {
    const { env, calls } = fakeCamera({ time: { status: 500, text: 'oops' } });
    await connectOnvif(env, DEVICE, login);
    expect(calls[1].body).toContain('<wsu:Created>2026-12-17T11:05:30Z</wsu:Created>');
  });

  it('uses the address it reached the camera on when the camera names another', async () => {
    const { env, calls } = fakeCamera({
      capabilities: fx.capabilities('http://10.0.0.5:8080/onvif/media_service'),
      stream: fx.streamUri('rtsp://10.0.0.5:554/live/main'),
    });
    const stream = await connectOnvif(env, DEVICE, null);
    expect(calls[2].url).toBe('http://192.168.1.64:8080/onvif/media_service');
    expect(stream.uri).toBe('rtsp://192.168.1.64:554/live/main');
  });

  it('guesses the media service when the camera does not list one', async () => {
    const { env, calls } = fakeCamera({ capabilities: fx.capabilities('') });
    await connectOnvif(env, DEVICE, null);
    expect(calls[2].url).toBe('http://192.168.1.64:80/onvif/media_service');
  });

  it('ignores a media address that is not http, and refuses a stream address that is not rtsp', async () => {
    const odd = fakeCamera({ capabilities: fx.capabilities('file:///etc/passwd') });
    await connectOnvif(odd.env, DEVICE, null);
    expect(odd.calls[2].url).toBe('http://192.168.1.64:80/onvif/media_service');

    const { env } = fakeCamera({ stream: fx.streamUri('http://192.168.1.64/video.mjpg') });
    await expect(connectOnvif(env, DEVICE, null)).rejects.toMatchObject({ kind: 'protocol' });
  });

  it.each([
    'rtsp://evil.com\\@192.168.1.64/live',
    'rtsp://192.168.1.64@evil.com/live',
    'rtsp://a@b@evil.com/live',
    'rtsp://evil.com /live',
  ])('refuses a stream address with a tricky authority: %s', async (uri) => {
    const { env } = fakeCamera({ stream: fx.streamUri(uri) });
    await expect(connectOnvif(env, DEVICE, null)).rejects.toMatchObject({ kind: 'protocol' });
  });

  it('keeps an https camera on https for the media service', async () => {
    const SECURE = 'https://192.168.1.64/onvif/device_service';
    const { env, calls } = fakeCamera({ capabilities: fx.capabilities('http://192.168.1.64/onvif/media_service') });
    await connectOnvif(env, SECURE, null);
    expect(calls[2].url).toBe('https://192.168.1.64/onvif/media_service');
  });

  it('takes the biggest stream when none is H.264', async () => {
    const only265 = fx.profiles.replace('<tt:Encoding>H264</tt:Encoding>', '<tt:Encoding>H265</tt:Encoding>');
    const { env } = fakeCamera({ profiles: only265 });
    const stream = await connectOnvif(env, DEVICE, null);
    expect(stream.profile).toMatchObject({ token: 'main', encoding: 'H265' });
  });

  it('fails clearly when there is no video profile', async () => {
    const { env } = fakeCamera({ profiles: fx.profiles.replace(/<trt:Profiles[\s\S]*<\/trt:Profiles>/, '') });
    const error = await connectOnvif(env, DEVICE, null).catch((e) => e);
    expect(error).toBeInstanceOf(OnvifError);
    expect(error.kind).toBe('protocol');
  });
});

describe('safeRehost', () => {
  it.each([
    ['rtsp://10.0.0.5:554/a', 'rtsp://192.168.1.64:554/a'],
    ['http://10.0.0.5/a?x=@y', 'http://192.168.1.64/a?x=@y'],
  ])('%s', (input, want) => expect(safeRehost(input, '192.168.1.64')).toBe(want));

  it.each(['rtsp://a@b@evil.com/x', 'rtsp://evil.com\\@h/x', 'rtsp://h /x', 'rtsp://h@evil.com/x', 'nonsense'])(
    'refuses %s',
    (input) => expect(safeRehost(input, '192.168.1.64')).toBeNull(),
  );
});
