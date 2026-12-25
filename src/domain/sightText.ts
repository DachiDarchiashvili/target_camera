import type { TFunction } from 'i18next';

import { t as current } from '@/i18n';

import { clickLabel, type ClickValue, type sightCorrection } from './sight';

type Correction = ReturnType<typeof sightCorrection>;

/**
 * The three lines shown for a group: where it landed, the angular error, and what to turn.
 * A component passes its own `t`, so that the React Compiler words the lines again on a language switch.
 */
export function describeCorrection(c: Correction, click: ClickValue, t: TFunction = current) {
  const cm = (mm: number) => `${(Math.abs(mm) / 10).toFixed(1)} ${t('units.cm')}`;
  const turns = [c.windage, c.elevation]
    .filter((turn) => turn.clicks > 0)
    .map((turn) => t('sight.clicks', { count: turn.clicks, direction: t(`sight.${turn.direction}`) }));
  const a = (n: number) => Math.abs(n).toFixed(2);
  return {
    miss: t('sight.miss', {
      across: t(c.right < 0 ? 'sight.missLeft' : 'sight.missRight', { size: cm(c.right) }),
      down: t(c.low < 0 ? 'sight.missHigh' : 'sight.missLow', { size: cm(c.low) }),
    }),
    angle: t('sight.offBy', {
      mrad: `${a(c.mrad.x)} / ${a(c.mrad.y)}`,
      moa: `${a(c.moa.x)} / ${a(c.moa.y)}`,
    }),
    adjust: turns.length
      ? t('sight.adjust', { turns: turns.join(', '), click: clickLabel(click) })
      : t('sight.onTarget'),
  };
}
