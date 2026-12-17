import type { Point } from './geometry';

export type Touch = { pageX: number; pageY: number; locationX: number; locationY: number };

/** Where the surface's top-left is on the page. Only valid for the touch that starts on it. */
export const touchOrigin = (start: Touch): Point => ({
  x: start.pageX - start.locationX,
  y: start.pageY - start.locationY,
});

export const localPoint = (origin: Point, touch: Touch): Point => ({
  x: touch.pageX - origin.x,
  y: touch.pageY - origin.y,
});
