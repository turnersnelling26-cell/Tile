// How many large tiles a setter needs who cuts a second piece out of what is left of one. The buying list counts a whole tile for every cut, which is
// safe and right for small tile; with large tile the difference is worth knowing, so it is said beside the count and never taken off it.
import { bounds, type Point } from './geometry.ts';
import type { Piece } from './layout.ts';
import type { Material } from './job.ts';

/** Our own: what the saw takes, with a little to square up (mm), and the least tile worth it (mm²), 3 x 3 in: in rows of 3 x 6 or 3 x 12 in the rest of one row starts the next. */
export const SAW = 5, LARGE = 5800;
/** What is used of a tile, as a block in the tile's own directions, and at which corners of a tile it can lie so that its uncut sides are the tile's own: 0 for the
 *  low side, 1 for the high one. Turned half round it takes the opposite corner. */
type Block = { w: number; h: number; at: [number, number][] };

function blockOf(whole: Point[], used: Point[]): Block & { full: boolean } {
  const [a, b] = whole, long = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / long, n = (b[1] - a[1]) / long, turn = (p: Point): Point => [p[0] * c + p[1] * n, p[1] * c - p[0] * n];
  const t = bounds([whole.map(turn)]), u = bounds([used.map(turn)]), low = [u.x0 - t.x0 < 1, u.y0 - t.y0 < 1], high = [t.x1 - u.x1 < 1, t.y1 - u.y1 < 1];
  const ways = (k: number) => low[k] && !high[k] ? [0] : high[k] && !low[k] ? [1] : [0, 1], at = ways(0).flatMap(x => ways(1).map((y): [number, number] => [x, y]));
  return { w: u.x1 - u.x0, h: u.y1 - u.y0, at: [...new Map([...at, ...at.map(([x, y]): [number, number] => [1 - x, 1 - y])].map(p => [p.join(), p])).values()], full: low.every(x => x) && high.every(x => x) };
}

/** Tiles of one size it takes when offcuts are used, or null where that is not looked at: small tile, tile that is no rectangle, sheets. The largest piece goes first,
 *  into the first tile that has room at a corner. An installer may find a better way or a worse one, so this is about, not at least. */
export function withOffcuts(m: Material, pieces: Piece[]): number | null {
  if (m.sheet || m.motif /* what is left has another part of the pattern */ || m.size[0] * m.size[1] < LARGE) return null;
  const tiles = [...Map.groupBy(pieces, p => p.tile).values()]; if (tiles.some(t => t[0].whole.length !== 4)) return null;
  let whole = 0; const cut: Block[] = [];
  for (const t of tiles) { const b = blockOf(t[0].whole, t.flatMap(p => p.shape.outer)); if (b.full) whole++; else cut.push(b); }
  const [W, H] = (([a, b, c]) => [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1])])(tiles[0]?.[0].whole ?? [[0, 0], [0, 0], [0, 0]]);
  const open: { x0: number; y0: number; x1: number; y1: number }[][] = [];
  for (const b of cut.sort((p, q) => q.w * q.h - p.w * p.h)) {
    const boxes = b.at.map(([x, y]) => ({ x0: x ? W - b.w : 0, y0: y ? H - b.h : 0, x1: x ? W : b.w, y1: y ? H : b.h }));
    const free = (tile: typeof boxes) => boxes.find(o => tile.every(t => o.x0 >= t.x1 + SAW || o.x1 <= t.x0 - SAW || o.y0 >= t.y1 + SAW || o.y1 <= t.y0 - SAW)), into = open.find(free);
    if (into) into.push(free(into)!); else open.push([boxes[0]]);
  }
  return whole + open.length;
}
