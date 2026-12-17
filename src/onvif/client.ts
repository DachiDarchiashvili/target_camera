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

/** The same address on `host`, keeping scheme, port and path and dropping any login. */
export const rehost = (url: string, host: string): string =>
  url.replace(/^(\w+:\/\/)(?:[^@/]*@)?[^/:]+/, `$1${host}`);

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
  // Only http addresses are followed, and always on the host the camera was reached on.
  const mediaUrl = advertised && /^https?:\/\//i.test(advertised)
    ? rehost(advertised, host)
    : serviceUrl.replace(/\/[^/]*$/, '/media_service');

  const profiles = parseProfiles(await call(mediaUrl, getProfiles));
  // The main stream is the largest picture.
  const profile = profiles.sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!profile) throw new OnvifError('protocol', 'The camera lists no video stream');

  const uri = parseStreamUri(await call(mediaUrl, getStreamUri(profile.token)));
  if (!uri || !/^rtsps?:\/\//i.test(uri)) {
    throw new OnvifError('protocol', 'The camera gave no usable stream address');
  }

  return { uri: rehost(uri, host), profile, mediaUrl };
}
