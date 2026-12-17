export type CaliberId = '6.5cm' | '223' | '308' | '22lr' | 'custom';

export const CALIBERS: { id: CaliberId; name: string; bulletMm: number | null }[] = [
  { id: '6.5cm', name: '6.5 Creedmoor', bulletMm: 6.7 },
  { id: '223', name: '.223 Remington', bulletMm: 5.7 },
  { id: '308', name: '.308 Winchester', bulletMm: 7.8 },
  { id: '22lr', name: '.22 LR', bulletMm: 5.7 },
  { id: 'custom', name: 'Custom bullet diameter', bulletMm: null },
];

const find = (id: CaliberId) => CALIBERS.find((c) => c.id === id)!;

export const bulletMm = (id: CaliberId, customMm: number | null): number | null =>
  id === 'custom' ? customMm : find(id).bulletMm;

export const caliberName = (id: CaliberId, customMm: number | null): string =>
  id === 'custom' ? `${customMm} mm bullet` : find(id).name;
