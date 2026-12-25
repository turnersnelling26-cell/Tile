// Tile in straight rows: where one tile lies on the drawing, and how far it is to the next.
import type { Point } from './geometry.ts';
import type { FieldLayer, Job } from './job.ts';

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
