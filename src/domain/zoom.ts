export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

export const clampZoom = (zoom: number): number => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

/**
 * Keeps a zoomed picture covering its window. `content` is the picture's size at zoom 1 and `view`
 * the window's size, both along one axis; returns the offset limited so no empty edge shows.
 */
export function clampOffset(offset: number, content: number, view: number, zoom: number): number {
  const spare = (content * zoom - view) / 2;
  if (spare <= 0) return 0;
  return Math.max(-spare, Math.min(spare, offset));
}

/**
 * The offset that keeps the point under the fingers where it was while zooming from `from` to `to`.
 * `focal` is measured from the window's centre.
 */
export const zoomAround = (offset: number, focal: number, from: number, to: number): number =>
  focal - ((focal - offset) * to) / from;
