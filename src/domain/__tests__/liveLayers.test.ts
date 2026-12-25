import { describe, expect, it } from 'vitest';

import { anyOpen, closeTop, NO_LAYERS } from '../liveLayers';

describe('closeTop', () => {
  it('closes the popup, then Options, then the menu, then leaves back to the app', () => {
    const options = closeTop({ menu: 'options', popup: 'group' });
    expect(options).toEqual({ menu: 'options', popup: null });
    const main = closeTop(options!);
    expect(main).toEqual({ menu: 'main', popup: null });
    const none = closeTop(main!);
    expect(none).toEqual(NO_LAYERS);
    expect(closeTop(none!)).toBeNull();
  });

  it('goes back to Options from the language popup', () => {
    expect(closeTop({ menu: 'options', popup: 'language' })).toEqual({ menu: 'options', popup: null });
  });

  it('goes back to the main menu from a popup opened there', () => {
    expect(closeTop({ menu: 'main', popup: 'clear' })).toEqual({ menu: 'main', popup: null });
  });
});

describe('anyOpen', () => {
  it('is true for a menu or a popup', () => {
    expect(anyOpen(NO_LAYERS)).toBe(false);
    expect(anyOpen({ menu: 'main', popup: null })).toBe(true);
    expect(anyOpen({ menu: null, popup: 'reset' })).toBe(true);
  });
});
