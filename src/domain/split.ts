import { groupHits, type SizeEntry, type Split } from './grouping';
import type { Hit } from './hits';
import { aimBreaks, aimPlan, type AimMark } from './sight';

/**
 * A group size as it is kept: groups from the shot numbered `fromId` (`Hit.id`) on hold `perGroup`.
 * Empty means every group has the current size.
 */
export type SizeMark = { fromId: number; perGroup: number };

const shotsBefore = (hits: Hit[], fromId: number) => hits.filter((h) => h.id < fromId).length;

/** The sizes by position among `hits`, which is what grouping works from. */
export const sizePlan = (marks: SizeMark[], hits: Hit[]): SizeEntry[] =>
  marks.map(({ fromId, perGroup }) => ({ fromShot: shotsBefore(hits, fromId), perGroup }));

/** Where the groups of the shots on the target differ from plain runs of one size. */
export const splitFor = (hits: Hit[], aims: AimMark[], sizes: SizeMark[]): Split => ({
  breaks: aimBreaks(aimPlan(aims, hits)),
  sizes: sizePlan(sizes, hits),
});

type Change = {
  marks: SizeMark[];
  aims: AimMark[];
  hits: Hit[];
  /** The number the next shot will get. */
  nextId: number;
  from: number;
  to: number;
};

/**
 * The marks after the group size changes from `from` to `to`. Finished groups stay as they are. The
 * newest one also stays if it already has `to` shots or more, and otherwise fills up to `to`.
 */
export function changeGroupSize({ marks, aims, hits, nextId, from, to }: Change): SizeMark[] {
  if (hits.length === 0) return [];
  // A mark no shot was taken with is from an earlier press, and is replaced.
  const used = marks.filter((m) => shotsBefore(hits, m.fromId) < hits.length);
  const kept = used.length ? used : [{ fromId: 0, perGroup: from }];
  const newest = groupHits(hits, from, 1, splitFor(hits, aims, kept)).at(-1)!;
  if (newest.hits.length >= to || newest.hits.length === newest.size) return [...kept, { fromId: nextId, perGroup: to }];
  // Found by shot number, as reordering can put a later number first.
  const fromId = newest.start === 0 ? 0 : hits.map((h) => h.id).sort((a, b) => a - b)[newest.start];
  return [...kept.filter((m) => shotsBefore(hits, m.fromId) < newest.start), { fromId, perGroup: to }];
}
