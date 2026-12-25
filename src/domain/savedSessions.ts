import type { SizeEntry } from './grouping';
import type { Hit } from './hits';
import type { SessionRecord, ShotString } from './session';
import type { AimMark } from './sight';
import type { SizeMark } from './split';
import type { AppState } from '@/store/reducer';

/** The shots and notes kept between runs, so a restart or a crash loses nothing. */
export type SavedRun = Pick<AppState, 'strings' | 'aims' | 'sizeMarks' | 'notes' | 'history'> & {
  hits: Hit[];
  nextId: number;
};

const VERSION = 1;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown): v is number => num(v) && v > 0;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export const serializeRun = (state: SavedRun): string => JSON.stringify({ version: VERSION, ...state });

function parseHits(value: unknown): Hit[] | null {
  if (!Array.isArray(value)) return null;
  const hits: Hit[] = [];
  for (const h of value) {
    if (!isObject(h) || !num(h.id) || !num(h.x) || !num(h.y)) return null;
    hits.push({ id: h.id, x: h.x, y: h.y });
  }
  return hits;
}

/** A list of group sizes, each from the shot that `key` names. Unreadable entries are left out. */
function parseSizes(value: unknown, key: 'fromShot' | 'fromId') {
  const sizes = (Array.isArray(value) ? value : []).flatMap((e) =>
    isObject(e) && num(e[key]) && num(e.perGroup) && e.perGroup >= 2 ? [{ [key]: e[key], perGroup: e.perGroup }] : [],
  );
  return sizes.length ? { sizes } : {};
}

function parseStrings(value: unknown): ShotString[] | null {
  if (!Array.isArray(value)) return null;
  const strings: ShotString[] = [];
  for (const s of value) {
    if (!isObject(s) || !isObject(s.target) || !positive(s.target.width) || !positive(s.target.height)) return null;
    const hits = parseHits(s.hits);
    if (!hits) return null;
    const breaks = Array.isArray(s.breaks) ? s.breaks.filter(num) : [];
    strings.push({
      target: { width: s.target.width, height: s.target.height },
      hits,
      ...(breaks.length && { breaks }),
      ...(parseSizes(s.sizes, 'fromShot') as { sizes?: SizeEntry[] }),
    });
  }
  return strings;
}

/** `hits` and `nextId` place the aims of older runs, which were kept by position (`fromShot`). */
function parseAims(value: unknown, hits: Hit[], nextId: number): AimMark[] | null {
  if (!Array.isArray(value)) return null;
  const aims: AimMark[] = [];
  for (const a of value) {
    if (!isObject(a) || !isObject(a.point) || !num(a.point.x) || !num(a.point.y)) return null;
    const fromId = num(a.fromId)
      ? a.fromId
      : num(a.fromShot)
        ? a.fromShot === 0
          ? 0
          : (hits[a.fromShot]?.id ?? nextId)
        : null;
    if (fromId === null) return null;
    aims.push({ fromId, point: { x: a.point.x, y: a.point.y } });
  }
  return aims;
}

function parseSession(value: unknown): SessionRecord | null {
  if (!isObject(value)) return null;
  const strings = parseStrings(value.strings);
  const { id, label, caliber, notes, imageUri, perGroup, distanceM } = value;
  if (!strings || typeof id !== 'string' || typeof label !== 'string' || typeof caliber !== 'string') return null;
  if (!positive(distanceM) || !num(perGroup) || perGroup < 2) return null;
  return {
    id,
    label,
    caliber,
    distanceM,
    perGroup,
    strings,
    notes: typeof notes === 'string' ? notes : '',
    imageUri: typeof imageUri === 'string' ? imageUri : null,
  };
}

/** The run from text written by `serializeRun`. Parts that are unreadable are left out. */
export function parseRun(text: string | null): Partial<SavedRun> {
  if (!text) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {};
  }
  if (!isObject(raw) || raw.version !== VERSION) return {};
  const out: Partial<SavedRun> = {};
  const strings = parseStrings(raw.strings);
  if (strings) out.strings = strings;
  const hits = parseHits(raw.hits);
  const aims = parseAims(raw.aims, hits ?? [], num(raw.nextId) ? raw.nextId : 1);
  if (aims) out.aims = aims;
  if (Array.isArray(raw.sizeMarks)) {
    out.sizeMarks = (parseSizes(raw.sizeMarks, 'fromId') as { sizes?: SizeMark[] }).sizes ?? [];
  }
  if (hits && num(raw.nextId) && raw.nextId > Math.max(0, ...hits.map((h) => h.id))) {
    out.hits = hits;
    out.nextId = raw.nextId;
  }
  if (typeof raw.notes === 'string') out.notes = raw.notes;
  if (Array.isArray(raw.history)) {
    out.history = raw.history.flatMap((s) => parseSession(s) ?? []);
  }
  return out;
}
