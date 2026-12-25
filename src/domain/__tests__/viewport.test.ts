import { describe, expect, it } from 'vitest';

import {
  clampPose,
  contentPoint,
  HOME,
  isDoubleTap,
  isVisible,
  panBy,
  pinchBy,
  toggleZoom,
} from '../viewport';

const content = { width: 300, height: 300 };
const view = { width: 300, height: 400 };

describe('viewport', () => {
  it('maps a tap at 1x into the centred picture', () => {
    expect(contentPoint(HOME, { x: 150, y: 200 }, content, view)).toEqual({ x: 150, y: 150 });
  });

  it('maps a tap while zoomed and panned', () => {
    const pose = { zoom: 3, x: 90, y: -60 };
    expect(contentPoint(pose, { x: 150, y: 200 }, content, view)).toEqual({ x: 120, y: 170 });
  });

  it('keeps the point under the fingers while pinching', () => {
    const at = { x: 200, y: 250 };
    const next = pinchBy(HOME, 2, at, content, view);
    expect(contentPoint(next, at, content, view)).toEqual(contentPoint(HOME, at, content, view));
  });

  it('limits zoom to 6', () => {
    expect(pinchBy(HOME, 50, { x: 150, y: 200 }, content, view).zoom).toBe(6);
  });

  it('drags the picture only as far as its edges', () => {
    const near = { zoom: 2, x: 0, y: 0 };
    expect(panBy(near, 40, -30, content, view)).toEqual({ zoom: 2, x: 40, y: -30 });
    expect(panBy(near, 999, -999, content, view)).toEqual({ zoom: 2, x: 150, y: -100 });
  });

  it('pulls the picture back when the viewport shrinks', () => {
    const smaller = { width: 300, height: 250 };
    expect(clampPose({ zoom: 2, x: 500, y: 500 }, content, smaller)).toEqual({ zoom: 2, x: 150, y: 175 });
  });

  it('toggles between whole and 3x', () => {
    const near = toggleZoom(HOME, { x: 150, y: 200 }, content, view);
    expect(near.zoom).toBe(3);
    expect(toggleZoom(near, { x: 10, y: 10 }, content, view)).toEqual(HOME);
  });

  it('tells whether a point is on screen', () => {
    expect(isVisible(HOME, { x: 10, y: 10 }, content, view)).toBe(true);
    expect(isVisible({ zoom: 3, x: 0, y: 0 }, { x: 10, y: 10 }, content, view)).toBe(false);
  });

  it('counts two taps within 320 ms', () => {
    expect(isDoubleTap(1000, 1319)).toBe(true);
    expect(isDoubleTap(1000, 1320)).toBe(false);
    expect(isDoubleTap(null, 1000)).toBe(false);
  });
});
