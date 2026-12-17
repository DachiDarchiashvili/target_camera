import { connectOnvif, OnvifError, type Env, type Stream } from '@/onvif/client';
import { parseProbeMatches, type DiscoveredDevice } from '@/onvif/discovery';
import type { Credentials } from '@/onvif/security';

import { withCredentials } from '@/onvif/stream';

import { createReconnector, type Link } from './reconnect';
import type { StepUpdate } from './types';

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
  run(input: ConnectInput, on: (update: StepUpdate) => void): () => void;
  /** The stream found by the latest successful run. */
  readonly stream: Stream | null;
  /** Size of the pictures the video delivers, once it plays. */
  readonly frameSize: { width: number; height: number } | null;
  /** Reports when a playing video is lost and when it comes back by itself. Returns an unsubscribe function. */
  watch(listener: (link: Link) => void): () => void;
  /** Tries to bring a lost video back now. */
  retryNow(): void;
};

type Deps = {
  /** Raw ONVIF probe replies from the local network. */
  probe: () => Promise<string[]>;
  env: Env;
  /** The camera used last time, if any. */
  saved?: () => SavedCamera | null;
  /** Called after a login to a camera works, so it can be remembered. */
  remember?: (camera: SavedCamera) => void;
  /** Plays the stream. Without it the connection stops at finding the stream's address. */
  video?: {
    /** Resolves with the picture size once the first frame arrives. A size of 0 means unknown. */
    start: (url: string, expectedWidth: number, expectedHeight: number) => Promise<{ width: number; height: number }>;
    stop: () => void;
    /** Called when a playing video stops arriving or fails. Returns an unsubscribe function. */
    onLost?: (listener: (reason: string) => void) => () => void;
    /** Waits before each try to bring a lost video back, in milliseconds. */
    retryDelaysMs?: number[];
  };
};

const NO_VIDEO_NOTE = 'Video is not available in this build.';

const hostOf = (url: string) => /^\w+:\/\/(?:[^@/]*@)?([^/:]+)/.exec(url)?.[1] ?? url;
const encodingName = (encoding: string) => encoding.replace(/^H(\d+)$/, 'H.$1');

/** The device service address for what the user typed, or null for a direct stream address. */
function serviceUrlFor(address: string): string | null {
  const typed = address.trim();
  if (/^rtsp:\/\//i.test(typed)) return null;
  const withScheme = /^https?:\/\//i.test(typed) ? typed : `http://${typed}`;
  return /^https?:\/\/[^/]+\/?$/i.test(withScheme)
    ? `${withScheme.replace(/\/$/, '')}/onvif/device_service`
    : withScheme;
}

export function createConnector({ probe, env, video, saved, remember }: Deps): Connector {
  let found: DiscoveredDevice | null = null;
  let stream: Stream | null = null;
  let frameSize: { width: number; height: number } | null = null;
  /** What is playing, so it can be started again. */
  let playing: { url: string; width: number; height: number } | null = null;
  const listeners = new Set<(link: Link) => void>();

  const reconnector = createReconnector({
    delaysMs: video?.retryDelaysMs,
    onChange: (link) => listeners.forEach((l) => l(link)),
    attempt: async () => {
      if (!video || !playing) throw new Error('There is no video to bring back');
      const size = await video.start(playing.url, playing.width, playing.height);
      frameSize = size;
    },
  });
  video?.onLost?.((reason) => {
    if (playing) reconnector.lost(reason);
  });

  const run = (input: ConnectInput, on: (update: StepUpdate) => void) => {
    let cancelled = false;
    // Starting over replaces whatever was playing.
    reconnector.stop();
    playing = null;
    const emit = (update: StepUpdate) => {
      if (!cancelled) on(update);
    };

    /** Plays the stream and reports the video step. */
    const playVideo = async (found: Stream, credentials: Credentials | null) => {
      const { width, height, encoding } = found.profile;
      const known = encoding === 'unknown' ? '' : ` ${encodingName(encoding)}`;
      if (!video) {
        const what = [width ? `${width}×${height}` : '', known.trim()].filter(Boolean).join(' ');
        emit({ id: 'video', status: 'working', detail: 'Waiting for the first frames' });
        emit({ id: 'video', status: 'done', detail: `Stream found${what ? `: ${what}` : ''}. ${NO_VIDEO_NOTE}` });
        return;
      }
      emit({ id: 'video', status: 'working', detail: 'Waiting for the first frames…' });
      try {
        const url = withCredentials(found.uri, credentials);
        const size = await video.start(url, width, height);
        if (cancelled) {
          video.stop();
          return;
        }
        frameSize = size;
        playing = { url, width, height };
        emit({ id: 'video', status: 'done', detail: `Video is playing: ${size.width}×${size.height}${known}` });
      } catch (error) {
        if (cancelled) return;
        emit({ id: 'video', status: 'failed', detail: error instanceof Error ? error.message : 'The video did not start' });
      }
    };

    /** Logs in and finds the stream; reports the login and video steps. */
    const signIn = async (
      serviceUrl: string,
      device: { id: string; name: string | null },
      credentials: Credentials | null,
      /** `quiet`: say nothing when the camera cannot be reached, so another way of finding it can follow. */
      { quiet = false, onLoggedIn }: { quiet?: boolean; onLoggedIn?: () => void } = {},
    ): Promise<'playing' | 'unreachable' | 'failed'> => {
      emit({ id: 'login', status: 'working', detail: credentials ? 'Logging in…' : 'Checking whether a login is needed…' });
      try {
        const result = await connectOnvif(env, serviceUrl, credentials);
        stream = result;
        remember?.({ ...device, serviceUrl, username: credentials?.username ?? '', password: credentials?.password ?? '' });
        emit({
          id: 'login',
          status: 'done',
          detail: credentials ? `Logged in as ${credentials.username}` : 'No login needed',
        });
        onLoggedIn?.();
        await playVideo(result, credentials);
        return 'playing';
      } catch (error) {
        if (!(error instanceof OnvifError)) throw error;
        if (quiet && error.kind !== 'auth') return 'unreachable';
        if (error.kind === 'auth') {
          emit({
            id: 'login',
            status: 'failed',
            needsLogin: true,
            detail: credentials ? 'Wrong username or password' : `${hostOf(serviceUrl)} needs a login`,
          });
        } else {
          emit({ id: 'login', status: 'failed', detail: error.message });
        }
        return 'failed';
      }
    };

    const start = async () => {
      if (input.kind === 'manual') {
        const serviceUrl = serviceUrlFor(input.address);
        if (!input.address.trim()) {
          emit({ id: 'login', status: 'failed', detail: 'Enter the camera address' });
        } else if (serviceUrl === null) {
          stream = {
            uri: input.address.trim(),
            mediaUrl: '',
            profile: { token: '', name: 'Typed address', encoding: 'unknown', width: 0, height: 0 },
          };
          emit({ id: 'login', status: 'done', detail: 'Not needed for a stream address' });
          await playVideo(stream, input.credentials);
        } else {
          await signIn(serviceUrl, { id: serviceUrl, name: null }, input.credentials);
        }
        return;
      }

      const toCredentials = (c: SavedCamera): Credentials | null =>
        c.username ? { username: c.username, password: c.password } : null;

      // Given a login after one was asked for, the camera is already known.
      if (found && input.credentials) {
        emit({ id: 'discover', status: 'done', detail: `Found ${found.name ?? 'a camera'} at ${hostOf(found.serviceUrl)}` });
        await signIn(found.serviceUrl, found, input.credentials);
        return;
      }
      found = null;

      // The camera used last time, tried at its old address first.
      const known = saved?.() ?? null;
      if (known) {
        emit({ id: 'saved', status: 'working', detail: `Checking ${hostOf(known.serviceUrl)}…` });
        const credentials = input.credentials ?? toCredentials(known);
        const outcome = await signIn(known.serviceUrl, known, credentials, {
          quiet: true,
          onLoggedIn: () => {
            emit({ id: 'saved', status: 'done', detail: `${known.name ?? 'Camera'} at ${hostOf(known.serviceUrl)}` });
            emit({ id: 'discover', status: 'done', detail: 'Not needed' });
          },
        });
        if (outcome !== 'unreachable') {
          // A login that no longer works is asked for again, on this same camera.
          if (outcome === 'failed') {
            found = known;
            emit({ id: 'saved', status: 'failed', detail: `${hostOf(known.serviceUrl)} did not accept the saved login` });
            emit({ id: 'discover', status: 'failed', detail: 'Skipped' });
          }
          return;
        }
        emit({ id: 'saved', status: 'failed', detail: `${hostOf(known.serviceUrl)} did not respond` });
      } else {
        emit({ id: 'saved', status: 'failed', detail: 'No saved camera yet' });
      }

      emit({ id: 'discover', status: 'working', detail: 'Looking for ONVIF cameras…' });
      let replies: string[];
      try {
        replies = await probe();
      } catch (error) {
        emit({ id: 'discover', status: 'failed', detail: error instanceof Error ? error.message : 'The search failed' });
        return;
      }
      // The first answer for a camera wins, so a later look-alike cannot take its place.
      const byId = new Map<string, DiscoveredDevice>();
      for (const device of replies.flatMap(parseProbeMatches)) {
        if (!byId.has(device.id)) byId.set(device.id, device);
      }
      const devices = [...byId.values()];
      if (devices.length === 0) {
        emit({
          id: 'discover',
          status: 'failed',
          detail: 'No camera answered. Check that it is powered and on the same Wi-Fi.',
        });
        return;
      }
      // The saved camera may have a new address; look for it by its identity.
      const same = known ? devices.find((d) => d.id === known.id) : undefined;
      found = same ?? devices[0];
      const more = devices.length > 1 ? ` (and ${devices.length - 1} more)` : '';
      emit({
        id: 'discover',
        status: 'done',
        detail: `Found ${found.name ?? 'a camera'} at ${hostOf(found.serviceUrl)}${more}`,
      });
      // The saved login is never sent to an address found only by asking the network: any device can
      // claim a camera's identity. The user confirms the new address by logging in again.
      if (same && !input.credentials) {
        emit({
          id: 'login',
          status: 'failed',
          needsLogin: true,
          detail: `${same.name ?? 'The saved camera'} is now at ${hostOf(same.serviceUrl)}. Log in to confirm it`,
        });
        return;
      }
      await signIn(found.serviceUrl, found, input.credentials);
    };

    start().catch((error) => {
      emit({ id: 'login', status: 'failed', detail: error instanceof Error ? error.message : 'Something went wrong' });
    });
    return () => {
      cancelled = true;
    };
  };

  return {
    run,
    get stream() {
      return stream;
    },
    get frameSize() {
      return frameSize;
    },
    watch(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    retryNow: () => reconnector.retryNow(),
  };
}
