import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ringPoints } from '@/camera/scene';
import { createSimulatedCamera } from '@/camera/simulated';
import type { StepUpdate } from '@/camera/types';
import { applyHomography, type Point } from '@/domain/geometry';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const record = (seen: string[]) => (u: StepUpdate) => seen.push(`${u.id}:${u.status}`);
const manual = { address: '192.168.1.64', username: 'admin', password: '' };

describe('simulated camera', () => {
  it('fails the saved camera, finds one, then gets video', () => {
    const seen: string[] = [];
    createSimulatedCamera({ stepMs: 10 }).connect(record(seen));
    vi.runAllTimers();
    expect(seen).toEqual([
      'saved:working', 'saved:failed', 'discover:working', 'discover:done',
      'login:done', 'video:working', 'video:done',
    ]);
  });

  it('goes straight to video after manual entry', () => {
    const seen: string[] = [];
    createSimulatedCamera({ stepMs: 10 }).connectManual(manual, record(seen));
    vi.runAllTimers();
    expect(seen).toEqual(['video:working', 'video:done']);
  });

  it('stops reporting once cancelled', () => {
    const seen: string[] = [];
    const cancel = createSimulatedCamera({ stepMs: 10 }).connect(record(seen));
    cancel();
    const before = seen.length;
    vi.runAllTimers();
    expect(seen).toHaveLength(before);
  });

  it('sends test shots in frame pixels until unsubscribed', () => {
    const cam = createSimulatedCamera({ random: () => 0.5 });
    const got: Point[] = [];
    const off = cam.onHit((p) => got.push(p));
    cam.fireTestShot();
    off();
    cam.fireTestShot();
    expect(got).toEqual([applyHomography(cam.scene.toFrame, { x: 0.62, y: 0.66 })]);
  });

  it('draws the paper where the design puts it', () => {
    const { scene, frame } = createSimulatedCamera();
    const topLeft = applyHomography(scene.toFrame, { x: 0, y: 0 });
    expect(topLeft.x).toBeCloseTo((82 * 2560) / 350, 6);
    expect(topLeft.y).toBeCloseTo((66 * 2560) / 350, 6);
    expect(frame).toEqual({ width: 2560, height: 2780 });
  });

  it('samples rings as closed outlines', () => {
    const points = ringPoints({ x: 0.5, y: 0.5 }, 0.25, 4);
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual({ x: 0.75, y: 0.5 });
  });
});
