import type { Warp } from '@/domain/calibration';
import { t } from '@/i18n';
import { buildProbe } from '@/onvif/discovery';
import { cameraNative } from '@/native/cameraNative';
import { nativeMessage, worded } from '@/native/nativeErrors';

import { createConnector, type SavedCamera } from './connector';
import { httpTransport } from './httpTransport';
import { createSimulatedCamera } from './simulated';
import type { CameraSource } from './types';

const PROBE_MS = 3000;

const randomId = () =>
  `uuid:${Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('')}`;

/**
 * Finds, logs in to and plays a real camera where the native module is built in.
 * Without the native module (Expo Go) everything is simulated.
 */
export function createCamera(
  saved: { get: () => SavedCamera | null; remember: (camera: SavedCamera) => void; forget: () => void },
): CameraSource {
  const simulated = createSimulatedCamera();
  const native = cameraNative;
  if (!native) return simulated;

  const connector = createConnector({
    saved: saved.get,
    remember: saved.remember,
    forget: saved.forget,
    probe: () =>
      native.probeOnvif(buildProbe(randomId()), PROBE_MS).catch(() => {
        throw new Error(t('camera.searchNetwork'));
      }),
    env: { post: httpTransport, now: Date.now, random: Math.random },
    video: {
      start: (url, width, height) => worded(native.startStream(url, width, height)),
      stop: () => {
        native.stopStream().catch(() => {});
      },
      onLost: (listener) => {
        const subscription = native.addListener('onStreamLost', (event) => listener(nativeMessage(event)));
        return () => subscription.remove();
      },
    },
  });

  return {
    scene: null,
    // Holes in real pictures are found by the detection loop.
    onHit: () => () => {},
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
    onLink: connector.watch,
    retryNow: connector.retryNow,
    stop: connector.stop,
    resume: connector.resume,
    forget: connector.forget,
    dispose: connector.dispose,
    captureGray: async (warp: Warp) => {
      const bytes = await worded(native.captureGray(warp.src, warp.dst, warp.outWidth, warp.outHeight));
      const data = new Uint8Array(bytes);
      if (data.length !== warp.outWidth * warp.outHeight) {
        throw new Error(t('camera.greySize'));
      }
      return { width: warp.outWidth, height: warp.outHeight, data };
    },
    capture: (warp?: Warp) =>
      worded(native.captureFrame(warp?.src ?? [], warp?.dst ?? [], warp?.outWidth ?? 0, warp?.outHeight ?? 0)),
  };
}
