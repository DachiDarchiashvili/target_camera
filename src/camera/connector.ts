import { connectOnvif, OnvifError, type Env, type Stream } from '@/onvif/client';
import { parseProbeMatches, type DiscoveredDevice } from '@/onvif/discovery';
import type { Credentials } from '@/onvif/security';
import { withCredentials } from '@/onvif/stream';
import { hostOf } from '@/onvif/url';

import type { Link } from './reconnect';
import type { StepUpdate } from './types';
import { createVideoLink, type FrameSize, type Video } from './videoLink';

export type ConnectInput =
  | { kind: 'auto'; credentials: Credentials | null }
  | { kind: 'manual'; address: string; credentials: Credentials | null };

/** A camera remembered from an earlier connection. `id` is the ONVIF address the camera announces. */
export type SavedCamera = {
  id: string;
  name: string | null;
  serviceUrl: string;
  username: string;
  password: string;
};

export type Connector = {
  /** Starts over, ending any video that plays. Returns a cancel function. */
  run(input: ConnectInput, on: (update: StepUpdate) => void): () => void;
  /** The stream found by the latest successful run. */
  readonly stream: Stream | null;
  /** Size of the pictures the video delivers, once it plays. */
  readonly frameSize: FrameSize | null;
  /** Reports when a playing video is lost, stopped or back. Returns an unsubscribe function. */
  watch(listener: (link: Link) => void): () => void;
  /** Tries to bring a lost video back now. */
  retryNow(): void;
  /** Stops the video until `resume`. */
  stop(): void;
  resume(): void;
  /** Ends the video and any attempt under way, and forgets the camera and its stored login. */
  forget(): void;
  /** Ends everything; the connector is not used again. */
  dispose(): void;
};

type Deps = {
  /** Raw ONVIF probe replies from the local network. */
  probe: () => Promise<string[]>;
  env: Env;
  /** The camera used last time, if any. */
  saved?: () => SavedCamera | null;
  /** Called after a login to a camera works, so it can be remembered. */
  remember?: (camera: SavedCamera) => void;
  /** Deletes the remembered camera. */
  forget?: () => void;
  /** Without it the connection stops at finding the stream's address. */
  video?: Video;
};

/** One connection attempt, from `run` until it ends or is cancelled. */
type Run = {
  emit: (update: StepUpdate) => void;
  cancelled: boolean;
  /** True while waiting for the first picture. */
  startingVideo: boolean;
};

type SignIn = {
  serviceUrl: string;
  device: { id: string; name: string | null };
  credentials: Credentials | null;
  onLoggedIn?: () => void;
};

const NO_VIDEO_NOTE = 'Video is not available in this build.';

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
const encodingName = (encoding: string) => encoding.replace(/^H(\d+)$/, 'H.$1');
const nameOf = (device: { name: string | null }, fallback: string) => device.name ?? fallback;

/** The device service address for what the user typed, or null for a direct stream address. */
function serviceUrlFor(typed: string): string | null {
  if (/^rtsp:\/\//i.test(typed)) return null;
  const withScheme = /^https?:\/\//i.test(typed) ? typed : `http://${typed}`;
  return /^https?:\/\/[^/]+\/?$/i.test(withScheme)
    ? `${withScheme.replace(/\/$/, '')}/onvif/device_service`
    : withScheme;
}

/** The typed login, unless the address carries its own and no password was typed to replace it. */
const streamLogin = (address: string, typed: Credentials | null): Credentials | null =>
  /^\w+:\/\/[^/?#]*@/.test(address) && !typed?.password ? null : typed;

/** Cameras in the probe replies. The first answer for a camera wins, so a later look-alike cannot take its place. */
function distinctDevices(replies: string[]): DiscoveredDevice[] {
  const byId = new Map<string, DiscoveredDevice>();
  for (const device of replies.flatMap(parseProbeMatches)) {
    if (!byId.has(device.id)) byId.set(device.id, device);
  }
  return [...byId.values()];
}

export function createConnector({ probe, env, video, saved, remember, forget }: Deps): Connector {
  /** The camera a login was asked for, so it need not be searched for again. */
  let found: DiscoveredDevice | null = null;
  let stream: Stream | null = null;
  /** The latest attempt. */
  let current: Run | null = null;
  const listeners = new Set<(link: Link) => void>();
  const link = video && createVideoLink(video, (state) => listeners.forEach((l) => l(state)));

  /** Plays the stream and reports the video step. */
  const playVideo = async (run: Run, { uri, profile }: Stream, credentials: Credentials | null) => {
    if (run.cancelled) return;
    const { width, height } = profile;
    const encoding = profile.encoding === 'unknown' ? '' : encodingName(profile.encoding);
    run.emit({ id: 'video', status: 'working', detail: 'Waiting for the first frames…' });
    if (!link) {
      const what = [width ? `${width}×${height}` : '', encoding].filter(Boolean).join(' ');
      run.emit({ id: 'video', status: 'done', detail: `Stream found${what ? `: ${what}` : ''}. ${NO_VIDEO_NOTE}` });
      return;
    }
    run.startingVideo = true;
    try {
      const size = await link.play({ url: withCredentials(uri, credentials), width, height });
      if (!size) return;
      const detail = `Video is playing: ${size.width}×${size.height}${encoding && ` ${encoding}`}`;
      run.emit({ id: 'video', status: 'done', detail });
    } catch (error) {
      run.emit({ id: 'video', status: 'failed', detail: messageOf(error, 'The video did not start') });
    } finally {
      run.startingVideo = false;
    }
  };

  /** Logs in, finds the stream and plays it; throws an OnvifError when the login does not get through. */
  const signIn = async (run: Run, { serviceUrl, device, credentials, onLoggedIn }: SignIn) => {
    run.emit({ id: 'login', status: 'working', detail: credentials ? 'Logging in…' : 'Checking whether a login is needed…' });
    const result = await connectOnvif(env, serviceUrl, credentials);
    if (run.cancelled) return;
    stream = result;
    remember?.({
      id: device.id,
      name: device.name,
      serviceUrl,
      username: credentials?.username ?? '',
      password: credentials?.password ?? '',
    });
    run.emit({ id: 'login', status: 'done', detail: credentials ? `Logged in as ${credentials.username}` : 'No login needed' });
    onLoggedIn?.();
    await playVideo(run, result, credentials);
  };

  const reportLoginFailure = (run: Run, error: OnvifError, { serviceUrl, credentials }: SignIn) => {
    if (error.kind !== 'auth') {
      run.emit({ id: 'login', status: 'failed', detail: error.message });
      return;
    }
    const detail = credentials ? 'Wrong username or password' : `${hostOf(serviceUrl) || serviceUrl} needs a login`;
    run.emit({ id: 'login', status: 'failed', needsLogin: true, detail });
  };

  const signInOrReport = async (run: Run, request: SignIn) => {
    try {
      await signIn(run, request);
    } catch (error) {
      if (!(error instanceof OnvifError)) throw error;
      reportLoginFailure(run, error, request);
    }
  };

  const connectTyped = async (run: Run, typed: string, credentials: Credentials | null) => {
    if (!typed) {
      run.emit({ id: 'login', status: 'failed', detail: 'Enter the camera address' });
      return;
    }
    const serviceUrl = serviceUrlFor(typed);
    if (serviceUrl !== null) {
      await signInOrReport(run, { serviceUrl, device: { id: serviceUrl, name: null }, credentials });
      return;
    }
    stream = {
      uri: typed,
      mediaUrl: '',
      profile: { token: '', name: 'Typed address', encoding: 'unknown', width: 0, height: 0 },
    };
    run.emit({ id: 'login', status: 'done', detail: 'Not needed for a stream address' });
    await playVideo(run, stream, streamLogin(typed, credentials));
  };

  /** Tries the camera used last time at its old address. False when it is not there, so it can be searched for. */
  const connectSaved = async (run: Run, known: SavedCamera, typed: Credentials | null): Promise<boolean> => {
    const host = hostOf(known.serviceUrl);
    run.emit({ id: 'saved', status: 'working', detail: `Checking ${host}…` });
    const request: SignIn = {
      serviceUrl: known.serviceUrl,
      device: known,
      credentials: typed ?? (known.username ? { username: known.username, password: known.password } : null),
      onLoggedIn: () => {
        run.emit({ id: 'saved', status: 'done', detail: `${nameOf(known, 'Camera')} at ${host}` });
        run.emit({ id: 'discover', status: 'done', detail: 'Not needed' });
      },
    };
    try {
      await signIn(run, request);
      return true;
    } catch (error) {
      if (!(error instanceof OnvifError)) throw error;
      if (run.cancelled) return true;
      if (error.kind !== 'auth') {
        run.emit({ id: 'login', status: 'waiting', detail: 'Only if the camera asks for one' });
        run.emit({ id: 'saved', status: 'failed', detail: `${host} did not respond` });
        return false;
      }
      // A login that no longer works is asked for again, on this same camera.
      found = known;
      run.emit({ id: 'saved', status: 'failed', detail: `${host} did not accept the saved login` });
      run.emit({ id: 'discover', status: 'failed', detail: 'Skipped' });
      reportLoginFailure(run, error, request);
      return true;
    }
  };

  /** Searches the network. Null, with the reason reported, when no camera answers. */
  const search = async (run: Run): Promise<DiscoveredDevice[] | null> => {
    run.emit({ id: 'discover', status: 'working', detail: 'Looking for ONVIF cameras…' });
    try {
      const devices = distinctDevices(await probe());
      if (devices.length > 0) return devices;
      run.emit({
        id: 'discover',
        status: 'failed',
        detail: 'No camera answered. Check that it is powered and on the same Wi-Fi.',
      });
    } catch (error) {
      run.emit({ id: 'discover', status: 'failed', detail: messageOf(error, 'The search failed') });
    }
    return null;
  };

  const connectAutomatically = async (run: Run, credentials: Credentials | null) => {
    // Given a login after one was asked for, the camera is already known.
    if (found && credentials) {
      const device = found;
      const detail = `Found ${nameOf(device, 'a camera')} at ${hostOf(device.serviceUrl)}`;
      run.emit({ id: 'discover', status: 'done', detail });
      await signInOrReport(run, { serviceUrl: device.serviceUrl, device, credentials });
      return;
    }
    found = null;

    const known = saved?.() ?? null;
    if (!known) run.emit({ id: 'saved', status: 'failed', detail: 'No saved camera yet' });
    else if (await connectSaved(run, known, credentials)) return;
    if (run.cancelled) return;

    const devices = await search(run);
    if (!devices || run.cancelled) return;
    // The saved camera may have a new address; look for it by its identity.
    const same = known ? devices.find((d) => d.id === known.id) : undefined;
    const device = same ?? devices[0];
    found = device;
    const more = devices.length > 1 ? ` (and ${devices.length - 1} more)` : '';
    const host = hostOf(device.serviceUrl);
    run.emit({ id: 'discover', status: 'done', detail: `Found ${nameOf(device, 'a camera')} at ${host}${more}` });
    // The saved login is never sent to an address found only by asking the network: any device can
    // claim a camera's identity. The user confirms the new address by logging in again.
    if (same && !credentials) {
      const detail = `${nameOf(same, 'The saved camera')} is now at ${host}. Log in to confirm it`;
      run.emit({ id: 'login', status: 'failed', needsLogin: true, detail });
      return;
    }
    await signInOrReport(run, { serviceUrl: device.serviceUrl, device, credentials });
  };

  return {
    run(input, on) {
      link?.halt();
      const run: Run = {
        cancelled: false,
        startingVideo: false,
        emit: (update) => {
          if (!run.cancelled) on(update);
        },
      };
      current = run;
      const work =
        input.kind === 'manual'
          ? connectTyped(run, input.address.trim(), input.credentials)
          : connectAutomatically(run, input.credentials);
      work.catch((error) => {
        run.emit({ id: 'login', status: 'failed', detail: messageOf(error, 'Something went wrong') });
      });
      return () => {
        run.cancelled = true;
        if (run.startingVideo) link?.halt();
      };
    },
    get stream() {
      return stream;
    },
    get frameSize() {
      return link?.frameSize ?? null;
    },
    watch(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    retryNow: () => link?.retryNow(),
    stop: () => link?.stop(),
    resume: () => link?.resume(),
    forget() {
      if (current) current.cancelled = true;
      found = null;
      stream = null;
      link?.forget();
      forget?.();
    },
    dispose: () => {
      listeners.clear();
      link?.dispose();
    },
  };
}
