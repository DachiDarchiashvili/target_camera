import { applyHomography, type Point, type Quad } from '@/domain/geometry';

import { t } from '@/i18n';
import { createScene, type Scene } from './scene';
import type { CameraSource, StepUpdate } from './types';

/** The design draws the frame 350 wide; the camera's frame is 2560 wide. */
export const DESIGN_SCALE = 2560 / 350;

export const fromDesign = (points: [number, number][]): Quad =>
  points.map(([x, y]) => ({ x: x * DESIGN_SCALE, y: y * DESIGN_SCALE })) as Quad;

export type SimulatedCamera = CameraSource & { scene: Scene; fireTestShot: () => void };

// Made on each run, so that they are in the language chosen at that moment.
const videoSteps = (): StepUpdate[] => [
  { id: 'video', status: 'working', detail: t('connect.idle.video') },
  { id: 'video', status: 'done', detail: t('camera.framesComing') },
];

const automaticSteps = (): StepUpdate[] => {
  const host = '192.168.1.64';
  return [
    { id: 'saved', status: 'working', detail: t('camera.checkingSimulated', { host }) },
    { id: 'saved', status: 'failed', detail: t('camera.noResponse', { host }) },
    { id: 'discover', status: 'working', detail: t('camera.looking') },
    { id: 'discover', status: 'done', detail: t('camera.cameraFound') },
    { id: 'login', status: 'done', detail: t('camera.noLoginNeeded') },
    ...videoSteps(),
  ];
};

export function createSimulatedCamera({
  stepMs = 1200,
  random = Math.random,
}: { stepMs?: number; random?: () => number } = {}): SimulatedCamera {
  const scene = createScene(fromDesign([[82, 66], [276, 44], [294, 272], [62, 236]]));
  const listeners = new Set<(p: Point) => void>();

  // A "working" update shows at once; its outcome follows one step later.
  const play = (steps: StepUpdate[], on: (u: StepUpdate) => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = (i: number) => {
      const update = steps[i];
      if (!update) return;
      on(update);
      const next = () => run(i + 1);
      if (update.status === 'working') timer = setTimeout(next, stepMs);
      else next();
    };
    run(0);
    return () => clearTimeout(timer);
  };

  return {
    frame: { width: 2560, height: 2780 },
    scene,
    connect: (on) => play(automaticSteps(), on),
    connectManual: (_details, on) => play(videoSteps(), on),
    // Nothing is remembered.
    forget: () => {},
    dispose: () => listeners.clear(),
    onHit(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    fireTestShot() {
      const scatter = () => (random() - 0.5) * 0.1;
      const point = applyHomography(scene.toFrame, { x: 0.62 + scatter(), y: 0.66 + scatter() });
      listeners.forEach((l) => l(point));
    },
  };
}
