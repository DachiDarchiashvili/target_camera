import type { Point, Size } from './geometry';
import { clampOffset, clampZoom, zoomAround } from './zoom';

/** Long side, in pixels, of the pictures taken while zoomed in. */
export const ZOOM_PIXELS = 1600;

/** How the picture sits in its viewport: `x` and `y` are its centre's offset from the viewport's. */
export type Pose = { zoom: number; x: number; y: number };

export const HOME: Pose = { zoom: 1, x: 0, y: 0 };
export const DOUBLE_TAP_ZOOM = 3;
export const DOUBLE_TAP_MS = 320;
/** Two taps further apart than this, in dp, are two single taps. */
export const DOUBLE_TAP_DISTANCE = 40;
/** Below this the picture counts as whole, so a pinch need not end at exactly 1. */
export const NEAR_WHOLE = 1.05;

/** A finished tap: where in the viewport, and when in milliseconds. */
export type Tap = { at: Point; time: number };

// Below, `content` is the picture's size at zoom 1, centred in the viewport of size `view`.
// Points `at` and `focal` are in viewport coordinates; content points are in the picture at zoom 1.

export const clampPose = (pose: Pose, content: Size, view: Size): Pose => ({
  zoom: pose.zoom,
  x: clampOffset(pose.x, content.width, view.width, pose.zoom),
  y: clampOffset(pose.y, content.height, view.height, pose.zoom),
});

export const panBy = (pose: Pose, dx: number, dy: number, content: Size, view: Size): Pose =>
  clampPose({ zoom: pose.zoom, x: pose.x + dx, y: pose.y + dy }, content, view);

export function pinchBy(pose: Pose, factor: number, focal: Point, content: Size, view: Size): Pose {
  const zoom = clampZoom(pose.zoom * factor);
  const x = zoomAround(pose.x, focal.x - view.width / 2, pose.zoom, zoom);
  const y = zoomAround(pose.y, focal.y - view.height / 2, pose.zoom, zoom);
  return clampPose({ zoom, x, y }, content, view);
}

/** A double tap: from the whole picture to close up around `at`, or back to the whole picture. */
export const toggleZoom = (pose: Pose, at: Point, content: Size, view: Size): Pose =>
  pose.zoom > 1 ? HOME : pinchBy(pose, DOUBLE_TAP_ZOOM / pose.zoom, at, content, view);

export const contentPoint = (pose: Pose, at: Point, content: Size, view: Size): Point => ({
  x: content.width / 2 + (at.x - view.width / 2 - pose.x) / pose.zoom,
  y: content.height / 2 + (at.y - view.height / 2 - pose.y) / pose.zoom,
});

/** Whether the content point `p` is inside the viewport. */
export function isVisible(pose: Pose, p: Point, content: Size, view: Size): boolean {
  const x = view.width / 2 + pose.x + (p.x - content.width / 2) * pose.zoom;
  const y = view.height / 2 + pose.y + (p.y - content.height / 2) * pose.zoom;
  return x >= 0 && x <= view.width && y >= 0 && y <= view.height;
}

export const isDoubleTap = (previous: Tap | null, tap: Tap): boolean =>
  previous !== null &&
  tap.time - previous.time < DOUBLE_TAP_MS &&
  Math.hypot(tap.at.x - previous.at.x, tap.at.y - previous.at.y) <= DOUBLE_TAP_DISTANCE;

export const isZoomed = (pose: Pose): boolean => pose.zoom >= NEAR_WHOLE;

/** The pose to rest in once the fingers lift: almost the whole picture becomes the whole picture. */
export const settle = (pose: Pose): Pose => (isZoomed(pose) ? pose : HOME);

/** Whether the content point `p` is on the picture, not in the empty area beside it. */
export const isOnPicture = (p: Point, content: Size): boolean =>
  p.x >= 0 && p.x <= content.width && p.y >= 0 && p.y <= content.height;

/** Something on the picture to call attention to, in content coordinates. A new id is a new arrival. */
export type Watched = Point & { id: number };
/** The id last seen, and whether it still waits to be on screen. */
export type Watch = { last: number | null; missed: boolean };

/**
 * Follows a watched point. One that arrives outside the viewport is missed until it has been on
 * screen; one that is moved, or whose picture is moved, is not a new arrival. Returns the same
 * object when nothing changed.
 */
export function follow(watch: Watch, point: Watched | null, pose: Pose, content: Size, view: Size): Watch {
  const hidden = point !== null && isZoomed(pose) && !isVisible(pose, point, content, view);
  const id = point?.id ?? null;
  if (id !== watch.last) return { last: id, missed: hidden };
  return watch.missed && !hidden ? { last: id, missed: false } : watch;
}
