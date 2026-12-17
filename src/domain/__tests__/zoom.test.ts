import { describe, expect, it } from 'vitest';

import { clampOffset, clampZoom, MAX_ZOOM, zoomAround } from '../zoom';

describe('zoom', () => {
  it('limits the zoom', () => {
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(99)).toBe(MAX_ZOOM);
    expect(clampZoom(2.5)).toBe(2.5);
  });

  it('centres a picture smaller than the window', () => {
    expect(clampOffset(40, 300, 400, 1)).toBe(0);
  });

  it('stops the edge of a zoomed picture at the edge of the window', () => {
    // 300 wide at 2x is 600; in a 400 window it can slide 100 either way.
    expect(clampOffset(500, 300, 400, 2)).toBe(100);
    expect(clampOffset(-500, 300, 400, 2)).toBe(-100);
    expect(clampOffset(30, 300, 400, 2)).toBe(30);
  });

  it('keeps the point under the fingers still while zooming', () => {
    const [offset, focal, from, to] = [10, 50, 1, 2];
    const next = zoomAround(offset, focal, from, to);
    // A point at p (from the centre, unzoomed) sits at offset + p*from; it must stay at the same place.
    const p = (focal - offset) / from;
    expect(next + p * to).toBeCloseTo(focal, 9);
  });
});
