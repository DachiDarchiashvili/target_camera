export type LivePopup = 'group' | 'effects' | 'language' | 'clear' | 'reset';

/** What is open over the live view. A popup lies over the menu it was opened from. */
export type LiveLayers = { menu: 'main' | 'options' | null; popup: LivePopup | null };

export const NO_LAYERS: LiveLayers = { menu: null, popup: null };

export const anyOpen = ({ menu, popup }: LiveLayers): boolean => menu !== null || popup !== null;

/** Closes the topmost layer: the popup, then Options, then the menu. Null when nothing is open. */
export function closeTop(layers: LiveLayers): LiveLayers | null {
  if (layers.popup) return { ...layers, popup: null };
  if (layers.menu === 'options') return { ...layers, menu: 'main' };
  return layers.menu ? NO_LAYERS : null;
}
