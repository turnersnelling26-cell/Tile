// Tile in straight rows: where one tile lies on the drawing, and how far it is to the next.
import type { Point } from './geometry.ts';
import type { FieldLayer, Job } from './job.ts';
import { basketSide, evenOffset } from './patterns.ts';

const mod = (n: number, by: number) => ((n % by) + by) % by;
/** Tile in straight rows, seen on the drawing. */
export type Repeat = { /** The lower left corner of the tile at the starting point. */ low: Point; tile: Point; step: Point; /** False along rows of uneven length, where one row says nothing of the next. */ even: [boolean, boolean] };
/** Null for patterns without straight rows, or turned at an angle: their edges have cuts of every size. */
export function repeatOf(job: Job, l: FieldLayer): Repeat | null {
  const { type } = l.pattern, m = job.materials.find(x => x.id === l.material);
  if (!m || l.rotationDeg % 90 || type !== 'grid' && type !== 'running-bond' && type !== 'random-bond') return null;
  const turn = mod(l.rotationDeg / 90, 4), [w, h] = m.size, tile: Point = turn % 2 ? [h, w] : [w, h], [x, y] = l.origin;
  return { low: [x - (turn === 1 ? h : turn === 2 ? w : 0), y - (turn === 2 ? h : turn === 3 ? w : 0)], tile, step: [tile[0] + l.joint, tile[1] + l.joint], even: type !== 'random-bond' ? [true, true] : turn % 2 ? [true, false] : [false, true] };
}
/** The blocks of a basketweave as if each were one tile, for a start that is even at both ends. Null for every other pattern. */
export function blocksOf(job: Job, l: FieldLayer): Repeat | null {
  const m = job.materials.find(x => x.id === l.material); if (!m || l.pattern.type !== 'basketweave' || l.rotationDeg % 90) return null;
  const side = basketSide(m.size, l.joint), turn = mod(l.rotationDeg / 90, 4), whole = side - l.joint, [x, y] = l.origin;
  return { low: [x - (turn === 1 || turn === 2 ? whole : 0), y - (turn >= 2 ? whole : 0)], tile: [whole, whole], step: [side, side], even: [true, true] };
}
/** Where the tile of each row that lies beside a stretch begins along `axis`, one for each way the rows are moved. In a grid, and from row to row, there is one; in an offset pattern a niche that is
 *  as high as one row has one, and beside a higher one whole tile and cuts take turns. */
export function lowsOf(l: FieldLayer, r: Repeat, axis: 0 | 1, from: number, to: number): number[] {
  const along = mod(Math.round(l.rotationDeg / 90), 2), c = (1 - axis) as 0 | 1, low = r.low[axis], step = r.step[axis]; if (l.pattern.type !== 'running-bond' || axis !== along) return [low];
  const off = evenOffset(l.pattern.offset) % 1 * (along ? -1 : 1), found: number[] = [];
  // A row counts from 1 mm of its tile on. Turned by a quarter, the rows are moved the other way.
  for (let k = Math.floor((from + 1 - r.low[c] - r.tile[c]) / r.step[c]) + 1; r.low[c] + k * r.step[c] < to - 1; k++) { const at = mod(k * off, 1) * step; if (!found.some(f => Math.min(mod(f - at, step), mod(at - f, step)) < 0.3)) found.push(at); }
  return found.length ? found.map(at => low + at) : [low];
}
