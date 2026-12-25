import type { Size } from './geometry';

/** Space beside the target, in dp. */
export const LIVE_MARGIN = 16;
/** Taller than this many times its width, the window only shows more empty space. */
const TALLEST = 1.2;
const MIN_HEIGHT = 200;
/** Height of the header, the hint row and one group card with their gaps, in dp. */
const HEADER = 64;
const HINT = 60;
const GROUP_CARD = 124;

/**
 * The window the target is looked at through: the full width, as tall as leaves room for a group
 * card. It depends on the screen alone, so a banner or hint that comes and goes never moves a
 * zoomed picture.
 */
export function targetWindow(screen: Size, insets: { top: number; bottom: number }): Size {
  const width = screen.width - 2 * LIVE_MARGIN;
  const free = screen.height - insets.top - insets.bottom - HEADER - HINT - GROUP_CARD;
  return { width, height: Math.max(MIN_HEIGHT, Math.min(width * TALLEST, free)) };
}

/** The longest side of the largest picture shaped like `shape` that fits in `view`. */
export const longestSide = (shape: Size, view: Size): number =>
  Math.min(view.width / shape.width, view.height / shape.height) * Math.max(shape.width, shape.height);
