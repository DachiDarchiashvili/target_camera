import { securityHeader, type Credentials } from './security';
import {
  getCapabilities,
  getProfiles,
  getStreamUri,
  getSystemDateAndTime,
  parseCameraTime,
  parseFault,
  parseMediaUrl,
  parseProfiles,
  parseStreamUri,
  request,
  type Profile,
} from './messages';

export type Transport = (url: string, body: string) => Promise<{ status: number; text: string }>;
export type Env = {
  post: Transport;
  /** Phone clock, UTC milliseconds. */
  now: () => number;
  /** A number in [0, 1). */
  random: () => number;
};

export type Stream = { uri: string; profile: Profile; mediaUrl: string };

export class OnvifError extends Error {
  constructor(
    readonly kind: 'unreachable' | 'auth' | 'protocol',
    message: string,
  ) {
    super(message);
  }
}

const hostOf = (url: string) => /^\w+:\/\/(?:[^@/]*@)?([^/:]+)/.exec(url)?.[1] ?? '';

/**
 * The same address on `host`, or null when the address looks built to confuse a parser:
 * a login, a backslash, a space, or no clear scheme and host.
 */
export function safeRehost(url: string, host: string): string | null {
  const match = /^(\w+:\/\/)([^/?#]*)(.*)$/.exec(url);
  if (!match || /[@\\\s]/.test(match[2])) return null;
  const port = /:\d+$/.exec(match[2])?.[0] ?? '';
  return `${match[1]}${host}${port}${match[3]}`;
}

const isoSeconds = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');

/**
 * Logs in to an ONVIF camera and finds the address of its biggest video stream.
 * Without credentials it still works on cameras that do not ask for a login.
 */
export async function connectOnvif(
  env: Env,
  serviceUrl: string,
  credentials: Credentials | null,
): Promise<Stream> {
  const host = hostOf(serviceUrl);
  let clockOffset = 0;

  const call = async (url: string, body: string, signed = true): Promise<string> => {
    let header: string | undefined;
    if (signed && credentials) {
      const nonce = Uint8Array.from({ length: 16 }, () => Math.floor(env.random() * 256));
      header = securityHeader(credentials, nonce, isoSeconds(env.now() + clockOffset));
    }
    let reply: { status: number; text: string };
    try {
      reply = await env.post(url, request(body, header));
    } catch {
      throw new OnvifError('unreachable', `Could not reach ${host}`);
    }
    const fault = parseFault(reply.text);
    if (reply.status === 401 || fault?.notAuthorized) {
      throw new OnvifError('auth', fault?.reason ?? 'The camera wants a login');
    }
    if (fault || reply.status < 200 || reply.status >= 300) {
      throw new OnvifError('protocol', fault?.reason ?? `The camera answered with status ${reply.status}`);
    }
    return reply.text;
  };

  // Logins are valid only near the camera's own time, and cameras often keep it wrong.
  try {
    const cameraTime = parseCameraTime(await call(serviceUrl, getSystemDateAndTime, false));
    if (cameraTime !== null) clockOffset = cameraTime - env.now();
  } catch (error) {
    if (error instanceof OnvifError && error.kind === 'unreachable') throw error;
  }

  const advertised = parseMediaUrl(await call(serviceUrl, getCapabilities));
  // Only addresses with the same scheme are followed, and always on the host the camera was reached on.
  const scheme = /^(\w+):/.exec(serviceUrl)?.[1].toLowerCase();
  const media = advertised && new RegExp(`^${scheme}://`, 'i').test(advertised) ? safeRehost(advertised, host) : null;
  const mediaUrl = media ?? serviceUrl.replace(/\/[^/]*$/, '/media_service');

  const profiles = parseProfiles(await call(mediaUrl, getProfiles));
  // The largest picture the phone can play: H.264 first, since the player cannot read this camera's H.265.
  const playable = profiles.filter((p) => p.encoding.toUpperCase() === 'H264');
  const profile = (playable.length > 0 ? playable : profiles).sort(
    (a, b) => b.width * b.height - a.width * a.height,
  )[0];
  if (!profile) throw new OnvifError('protocol', 'The camera lists no video stream');

  const advertisedUri = parseStreamUri(await call(mediaUrl, getStreamUri(profile.token)));
  const uri = advertisedUri && /^rtsps?:\/\//i.test(advertisedUri) ? safeRehost(advertisedUri, host) : null;
  if (!uri) throw new OnvifError('protocol', 'The camera gave no usable stream address');

  return { uri, profile, mediaUrl };
}
