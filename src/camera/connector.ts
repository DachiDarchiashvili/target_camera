import { connectOnvif, OnvifError, type Env, type Stream } from '@/onvif/client';
import { parseProbeMatches, type DiscoveredDevice } from '@/onvif/discovery';
import type { Credentials } from '@/onvif/security';

import { withCredentials } from '@/onvif/stream';

import type { StepUpdate } from './types';

export type ConnectInput =
  | { kind: 'auto'; credentials: Credentials | null }
  | { kind: 'manual'; address: string; credentials: Credentials | null };

export type Connector = {
  run(input: ConnectInput, on: (update: StepUpdate) => void): () => void;
  /** The stream found by the latest successful run. */
  readonly stream: Stream | null;
  /** Size of the pictures the video delivers, once it plays. */
  readonly frameSize: { width: number; height: number } | null;
};

type Deps = {
  /** Raw ONVIF probe replies from the local network. */
  probe: () => Promise<string[]>;
  env: Env;
  /** Plays the stream. Without it the connection stops at finding the stream's address. */
  video?: {
    /** Resolves with the picture size once the first frame arrives. A size of 0 means unknown. */
    start: (url: string, expectedWidth: number, expectedHeight: number) => Promise<{ width: number; height: number }>;
    stop: () => void;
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

export function createConnector({ probe, env, video }: Deps): Connector {
  let found: DiscoveredDevice | null = null;
  let stream: Stream | null = null;
  let frameSize: { width: number; height: number } | null = null;

  const run = (input: ConnectInput, on: (update: StepUpdate) => void) => {
    let cancelled = false;
    const emit = (update: StepUpdate) => {
      if (!cancelled) on(update);
    };

    /** Plays the stream and reports the video step. */
    const playVideo = async (found: Stream) => {
      const { width, height, encoding } = found.profile;
      const known = encoding === 'unknown' ? '' : ` ${encodingName(encoding)}`;
      if (!video) {
        const what = [width ? `${width}×${height}` : '', known.trim()].filter(Boolean).join(' ');
        emit({ id: 'video', status: 'working', detail: 'Waiting for the first frames' });
        emit({ id: 'video', status: 'done', detail: `Stream found${what ? `: ${what}` : ''}. ${NO_VIDEO_NOTE}` });
        return;
      }
      if (encoding.toUpperCase() === 'H265') {
        // The player crashes on this camera's H.265 description, so do not start it.
        emit({
          id: 'video',
          status: 'failed',
          detail: `The camera sends H.265, which cannot be played yet. Set its stream to H.264 in the camera's own settings.`,
        });
        return;
      }
      emit({ id: 'video', status: 'working', detail: 'Waiting for the first frames…' });
      try {
        const size = await video.start(withCredentials(found.uri, input.credentials), width, height);
        if (cancelled) {
          video.stop();
          return;
        }
        frameSize = size;
        emit({ id: 'video', status: 'done', detail: `Video is playing: ${size.width}×${size.height}${known}` });
      } catch (error) {
        if (cancelled) return;
        emit({ id: 'video', status: 'failed', detail: error instanceof Error ? error.message : 'The video did not start' });
      }
    };

    /** Logs in and finds the stream; reports the login and video steps. */
    const signIn = async (serviceUrl: string) => {
      const { credentials } = input;
      emit({ id: 'login', status: 'working', detail: credentials ? 'Logging in…' : 'Checking whether a login is needed…' });
      try {
        const result = await connectOnvif(env, serviceUrl, credentials);
        stream = result;
        emit({
          id: 'login',
          status: 'done',
          detail: credentials ? `Logged in as ${credentials.username}` : 'No login needed',
        });
        await playVideo(result);
      } catch (error) {
        if (!(error instanceof OnvifError)) throw error;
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
          await playVideo(stream);
        } else {
          await signIn(serviceUrl);
        }
        return;
      }

      // Given a login after one was asked for, the camera is already known.
      if (!(found && input.credentials)) {
        found = null;
        emit({ id: 'saved', status: 'failed', detail: 'No saved camera yet' });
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
        found = devices[0];
        const more = devices.length > 1 ? ` (and ${devices.length - 1} more)` : '';
        emit({
          id: 'discover',
          status: 'done',
          detail: `Found ${found.name ?? 'a camera'} at ${hostOf(found.serviceUrl)}${more}`,
        });
      } else {
        emit({ id: 'discover', status: 'done', detail: `Found ${found.name ?? 'a camera'} at ${hostOf(found.serviceUrl)}` });
      }
      await signIn(found.serviceUrl);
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
  };
}
