import { describe, expect, it } from 'vitest';

import { localPoint, touchOrigin } from '@/domain/touch';

describe('touch tracking', () => {
  // Android reports locationX/Y against whatever is under the finger on each move.
  it('keeps surface coordinates after the finger leaves the surface', () => {
    const origin = touchOrigin({ pageX: 100, pageY: 200, locationX: 20, locationY: 30 });
    const outside = { pageX: 10, pageY: 500, locationX: 4, locationY: 7 };
    expect(localPoint(origin, outside)).toEqual({ x: -70, y: 330 });
  });
});
