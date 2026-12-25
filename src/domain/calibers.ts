import type { TFunction } from 'i18next';

import { t as current } from '@/i18n';

export type CaliberId = '6.5cm' | '223' | '308' | '22lr' | 'custom';

export const CALIBERS: { id: CaliberId; name: string; bulletMm: number | null }[] = [
  { id: '6.5cm', name: '6.5 Creedmoor', bulletMm: 6.7 },
  { id: '223', name: '.223 Remington', bulletMm: 5.7 },
  { id: '308', name: '.308 Winchester', bulletMm: 7.8 },
  { id: '22lr', name: '.22 LR', bulletMm: 5.7 },
  // Listed under a translated label; its name is the diameter.
  { id: 'custom', name: '', bulletMm: null },
];

const find = (id: CaliberId) => CALIBERS.find((c) => c.id === id)!;

export const bulletMm = (id: CaliberId, customMm: number | null): number | null =>
  id === 'custom' ? customMm : find(id).bulletMm;

const diameter = (mm: number | string | null, t: TFunction) => `${mm} ${t('units.mm')}`;

/** A component passes its own `t`, so that the React Compiler words the name again on a language switch. */
export const caliberName = (id: CaliberId, customMm: number | null, t: TFunction = current): string =>
  id === 'custom' ? diameter(customMm, t) : find(id).name;

/** A name as a session stored it, worded for the screen. Older sessions say "7 mm bullet". */
export const shownCaliber = (stored: string, t: TFunction = current): string => {
  const custom = /^([\d.]+) mm( bullet)?$/.exec(stored);
  return custom ? diameter(custom[1], t) : stored;
};
