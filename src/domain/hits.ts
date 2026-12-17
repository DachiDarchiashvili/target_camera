import { distance, type Point } from './geometry';

/** Position in millimetres from the target's top-left. */
export type Hit = Point & { id: number };
export type HitLog = { hits: Hit[]; past: Hit[][]; nextId: number };

export const emptyLog: HitLog = { hits: [], past: [], nextId: 1 };

const change = (log: HitLog, hits: Hit[]): HitLog => ({
  ...log,
  hits,
  past: [...log.past, log.hits],
});

export const addHit = (log: HitLog, p: Point): HitLog => ({
  ...change(log, [...log.hits, { id: log.nextId, x: p.x, y: p.y }]),
  nextId: log.nextId + 1,
});

export const deleteHit = (log: HitLog, id: number): HitLog =>
  change(log, log.hits.filter((h) => h.id !== id));

export const moveHit = (log: HitLog, id: number, p: Point): HitLog =>
  change(log, log.hits.map((h) => (h.id === id ? { id, x: p.x, y: p.y } : h)));

export function reorderHit(log: HitLog, id: number, step: -1 | 1): HitLog {
  const from = log.hits.findIndex((h) => h.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= log.hits.length) return log;
  const hits = log.hits.slice();
  [hits[from], hits[to]] = [hits[to], hits[from]];
  return change(log, hits);
}

export function undo(log: HitLog): HitLog {
  const hits = log.past.at(-1);
  return hits ? { ...log, hits, past: log.past.slice(0, -1) } : log;
}

/** The hit tapped at `at`; tapping a stack of holes again moves to the next one. */
export function pickHit(
  hits: Hit[],
  at: Point,
  radius: number,
  selectedId: number | null,
): number | null {
  const near = hits
    .filter((h) => distance(h, at) <= radius)
    .sort((a, b) => distance(a, at) - distance(b, at));
  if (near.length === 0) return null;
  const current = near.findIndex((h) => h.id === selectedId);
  return near[(current + 1) % near.length].id;
}
