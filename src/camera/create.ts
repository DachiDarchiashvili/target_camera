import { buildProbe } from '@/onvif/discovery';
import { cameraNative } from '@/native/cameraNative';

import { createConnector } from './connector';
import { httpTransport } from './httpTransport';
import { createSimulatedCamera, type SimulatedCamera } from './simulated';

const PROBE_MS = 3000;

const randomId = () =>
  `uuid:${Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('')}`;

/**
 * Finds and logs in to a real camera where the native module is built in.
 * Frames and hits stay simulated until frame capture exists, and everywhere else
 * (Expo Go) so does the whole connection.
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
  });

  return {
    ...simulated,
    connect: (on, credentials) => connector.run({ kind: 'auto', credentials: credentials ?? null }, on),
    connectManual: ({ address, username, password }, on) =>
      connector.run(
        { kind: 'manual', address, credentials: username ? { username, password } : null },
        on,
      ),
  };
}
