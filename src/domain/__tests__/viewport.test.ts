import { describe, expect, it } from 'vitest';

import {
  clampPose,
  contentPoint,
  follow,
  HOME,
  isDoubleTap,
  isOnPicture,
  isVisible,
  panBy,
  pinchBy,
  settle,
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
    const at = { x: 50, y: 50 };
    expect(isDoubleTap({ at, time: 1000 }, { at, time: 1319 })).toBe(true);
    expect(isDoubleTap({ at, time: 1000 }, { at, time: 1320 })).toBe(false);
    expect(isDoubleTap(null, { at, time: 1000 })).toBe(false);
  });

  it('does not count two quick taps in different places as a double tap', () => {
    const first = { at: { x: 50, y: 50 }, time: 1000 };
    expect(isDoubleTap(first, { at: { x: 90, y: 50 }, time: 1100 })).toBe(true);
    expect(isDoubleTap(first, { at: { x: 90, y: 60 }, time: 1100 })).toBe(false);
  });

  it('settles on the whole picture after a pinch that ends close to it', () => {
    expect(settle({ zoom: 1.04, x: 3, y: 0 })).toEqual(HOME);
    const near = { zoom: 1.05, x: 3, y: 0 };
    expect(settle(near)).toBe(near);
  });

  it('tells the picture from the empty area beside it', () => {
    // The picture is 300 high in a viewport of 400, so there are 50 empty above it.
    expect(isOnPicture(contentPoint(HOME, { x: 150, y: 49 }, content, view), content)).toBe(false);
    expect(isOnPicture(contentPoint(HOME, { x: 150, y: 50 }, content, view), content)).toBe(true);
    expect(isOnPicture(contentPoint(HOME, { x: 150, y: 351 }, content, view), content)).toBe(false);
  });

  describe('following a new hit', () => {
    const near = { zoom: 3, x: 0, y: 0 };
    const corner = { id: 1, x: 10, y: 10 };
    const middle = { id: 1, x: 150, y: 150 };
    const none = { last: null, missed: false };

    it('reports one that arrives off screen until it has been seen', () => {
      const missed = follow(none, corner, near, content, view);
      expect(missed.missed).toBe(true);
      expect(follow(missed, { ...corner }, near, content, view)).toBe(missed);
      const seen = follow(missed, corner, HOME, content, view);
      expect(seen.missed).toBe(false);
      expect(follow(seen, corner, near, content, view)).toBe(seen);
    });

    it('does not report one that arrives on screen', () => {
      expect(follow(none, middle, near, content, view).missed).toBe(false);
      expect(follow(none, { id: 1, x: 300, y: 300 }, HOME, content, view).missed).toBe(false);
    });

    it('does not report a known one that is moved off screen, but does report the next', () => {
      const seen = follow(none, middle, near, content, view);
      expect(follow(seen, corner, near, content, view)).toBe(seen);
      expect(follow(seen, { ...corner, id: 2 }, near, content, view).missed).toBe(true);
    });

    it('forgets one that is taken away', () => {
      const missed = follow(none, corner, near, content, view);
      expect(follow(missed, null, near, content, view)).toEqual(none);
    });
  });
});
