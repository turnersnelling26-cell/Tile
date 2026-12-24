// How flat the bare surface was found to be, and how level the finished tile, against the user's own limits. The limits start from trade articles
// (`FLAT_RULES` and `LEVEL_RULES` in job.ts), not from the standard.
import { cutFrom, type Job, type Site } from './job.ts';
import { formatLength } from './units.ts';

export type Reading = Site['level'][number];
const FAR = 3048, FOOT = 304.8;
/** Tile with a side this long asks for a flatter surface. Pieces cut from larger stone, and chips, do not count as long. */
export const longOn = (job: Job, surface: string): boolean => job.layers.some(l => l.surface === surface && (l.type === 'field' || (l.type === 'border' && l.fill.type === 'tile'))
  && cutFrom(l).some(id => Math.max(...job.materials.find(m => m.id === id)!.size) >= job.rules.longTile - 0.01));

/** The widest gap allowed under a straightedge of this length (mm). The limits are quoted for 10 ft, and for 12 or 24 in; between those two it is
 *  taken in proportion, which is our own estimate. */
export function flatLimit(job: Job, surface: string, length: number): number {
  const long = longOn(job, surface), { flatNear, flatGap, flatGapLong } = job.rules, far = long ? flatGapLong : flatGap, near = long ? 2 * FOOT : FOOT;
  return flatNear + (far - flatNear) * Math.min(1, Math.max(0, (length - near) / (FAR - near)));
}
/** The most one tile edge may stand above the next: the user's limit, and the bow of the tile itself where it is known. */
export const stepLimit = (job: Job, surface: string): number =>
  job.rules.maxStep + Math.max(0, ...job.layers.filter(l => l.surface === surface).flatMap(cutFrom).map(id => job.materials.find(m => m.id === id)!.spread.bow ?? 0));

/** Which way a wall leans, from the top of the level. */
export const leanWords = (lean: number, len: (n: number) => string): string => Math.abs(lean) < 0.05 ? 'Plumb' : `Top leans ${len(Math.abs(lean))} ${lean > 0 ? 'into the room' : 'away from the room'}`;

/** A reading in words, with what it is held against. There is no limit for a wall out of plumb: the user decides whether to true it up or to cut to it. */
export function judge(job: Job, r: Reading): { what: string; limit: number | null; over: boolean } {
  const len = (n: number) => formatLength(n, job.units);
  if (r.type === 'plumb') return { what: `${leanWords(r.lean, len)} over ${len(r.length)}`, limit: null, over: false };
  const limit = r.type === 'flat' ? flatLimit(job, r.surface, r.length) : stepLimit(job, r.surface);
  return { what: r.type === 'flat' ? `Gap of ${len(r.gap)} under a straightedge ${len(r.length)} long` : `Step of ${len(r.step)} between two tiles`, limit, over: (r.type === 'flat' ? r.gap : r.step) > limit + 0.01 };
}
