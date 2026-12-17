import type { Warp } from '@/domain/calibration';
import { buildProbe } from '@/onvif/discovery';
import { cameraNative } from '@/native/cameraNative';

import { createConnector } from './connector';
import { httpTransport } from './httpTransport';
import { createSimulatedCamera, type SimulatedCamera } from './simulated';

const PROBE_MS = 3000;

const randomId = () =>
  `uuid:${Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('')}`;

/**
 * Finds, logs in to and plays a real camera where the native module is built in.
 * Hits stay simulated until detection exists, and everywhere else (Expo Go) so does everything.
 */
export function createCamera(): SimulatedCamera {
  const simulated = createSimulatedCamera();
  const native = cameraNative;
  if (!native) return simulated;

  const connector = createConnector({
    probe: () =>
      native.probeOnvif(buildProbe(randomId()), PROBE_MS).catch(() => {
        throw new Error('Could not search the network. Is Wi-Fi on?');
      }),
    env: { post: httpTransport, now: Date.now, random: Math.random },
    video: {
      start: (url, width, height) => native.startStream(url, width, height),
      stop: () => {
        native.stopStream().catch(() => {});
      },
    },
  });

  return {
    ...simulated,
    // The real frame size once video plays; until then the simulated one keeps the screens laid out.
    get frame() {
      return connector.frameSize ?? simulated.frame;
    },
    connect: (on, credentials) => connector.run({ kind: 'auto', credentials: credentials ?? null }, on),
    connectManual: ({ address, username, password }, on) =>
      connector.run(
        { kind: 'manual', address, credentials: username ? { username, password } : null },
        on,
      ),
    capture: (warp?: Warp) =>
      native.captureFrame(warp?.src ?? [], warp?.dst ?? [], warp?.outWidth ?? 0, warp?.outHeight ?? 0),
  };
}
