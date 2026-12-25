import type { Point, Size } from './geometry';
import { clampOffset, clampZoom, zoomAround } from './zoom';

/** How the picture sits in its viewport: `x` and `y` are its centre's offset from the viewport's. */
export type Pose = { zoom: number; x: number; y: number };

export const HOME: Pose = { zoom: 1, x: 0, y: 0 };
export const DOUBLE_TAP_ZOOM = 3;
export const DOUBLE_TAP_MS = 320;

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

export const isDoubleTap = (previous: number | null, now: number): boolean =>
  previous !== null && now - previous < DOUBLE_TAP_MS;
