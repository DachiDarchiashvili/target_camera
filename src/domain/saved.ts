import { CALIBERS } from './calibers';
import type { Calibration, Shape } from './calibration';
import type { ClickValue } from './sight';
import { isLanguage } from '@/i18n/languages';
import type { AppState, HitEffect, Setup } from '@/store/reducer';

/** What is kept between runs: the last setup, the calibration and the shooter's choices. */
export type SavedSettings = Pick<
  AppState,
  'setup' | 'calibration' | 'perGroup' | 'click' | 'lastGroupOnly' | 'hitEffect' | 'streamAudio' | 'language'
>;

const VERSION = 1;
const SHAPES: Shape[] = ['square', 'rectangle', 'circle', 'silhouetteSquare', 'silhouetteRound'];

const HIT_EFFECTS: HitEffect[] = ['off', 'visual', 'audio'];

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const isPoint = (p: unknown): boolean =>
  typeof p === 'object' && p !== null &&
  Number.isFinite((p as { x: unknown }).x) && Number.isFinite((p as { y: unknown }).y);

export const serializeSettings = (state: SavedSettings): string =>
  JSON.stringify({
    version: VERSION,
    setup: state.setup,
    calibration: state.calibration,
    perGroup: state.perGroup,
    click: state.click,
    lastGroupOnly: state.lastGroupOnly,
    hitEffect: state.hitEffect,
    streamAudio: state.streamAudio,
    language: state.language,
  });

function parseSetup(value: unknown): Setup | null {
  const s = value as Partial<Setup> | null;
  if (!s || !positive(s.distanceM) || !CALIBERS.some((c) => c.id === s.caliberId)) return null;
  const customMm = positive(s.customMm) ? s.customMm : null;
  if (s.caliberId === 'custom' && customMm === null) return null;
  return { distanceM: s.distanceM, caliberId: s.caliberId!, customMm };
}

function parseCalibration(value: unknown): Calibration | null {
  const c = value as Partial<Calibration> | null;
  if (!c || !SHAPES.includes(c.shape as Shape)) return null;
  if (!Array.isArray(c.handles) || c.handles.length !== 4 || !c.handles.every(isPoint)) return null;
  if (!positive(c.widthCm) || !positive(c.heightCm)) return null;
  const calibration: Calibration = {
    shape: c.shape!,
    handles: c.handles as Calibration['handles'],
    widthCm: c.widthCm,
    heightCm: c.heightCm,
  };
  const { frame } = c;
  return frame && positive(frame.width) && positive(frame.height)
    ? { ...calibration, frame: { width: frame.width, height: frame.height } }
    : calibration;
}

function parseClick(value: unknown): ClickValue | null {
  const c = value as Partial<ClickValue> | null;
  return c && (c.unit === 'mrad' || c.unit === 'moa') && positive(c.value) ? { unit: c.unit, value: c.value } : null;
}

/** Settings from text written by `serializeSettings`. Anything unreadable or odd is left out. */
export function parseSettings(text: string | null): Partial<SavedSettings> {
  if (!text) return {};
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    return {};
  }
  if (!raw || typeof raw !== 'object' || raw.version !== VERSION) return {};
  const out: Partial<SavedSettings> = {};
  const setup = parseSetup(raw.setup);
  if (setup) out.setup = setup;
  const calibration = parseCalibration(raw.calibration);
  if (calibration) out.calibration = calibration;
  const click = parseClick(raw.click);
  if (click) out.click = click;
  if (typeof raw.perGroup === 'number' && Number.isInteger(raw.perGroup) && raw.perGroup >= 2 && raw.perGroup <= 20) {
    out.perGroup = raw.perGroup;
  }
  if (typeof raw.lastGroupOnly === 'boolean') out.lastGroupOnly = raw.lastGroupOnly;
  if (HIT_EFFECTS.includes(raw.hitEffect as HitEffect)) out.hitEffect = raw.hitEffect as HitEffect;
  if (typeof raw.streamAudio === 'boolean') out.streamAudio = raw.streamAudio;
  if (isLanguage(raw.language)) out.language = raw.language;
  return out;
}
