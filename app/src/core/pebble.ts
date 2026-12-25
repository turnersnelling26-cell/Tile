// River pebbles on a mesh, drawn by a rule of our own: no two are alike, and the same place in the pattern always has the same one. Each stone lies in the
// part of the plane that is nearest to its own middle, and those middles are the ones of a honeycomb, each moved a little at random.
import type { Point, Ring } from './geometry.ts';

/** How far a middle may be moved, in parts of the distance between two. More would make splinters. Our own choice. */
const MOVED = 0.2;
const even = (r: number, c: number, n: number): number => { let h = Math.imul(r + 0x5bd1, 0x9e3779b1) ^ Math.imul(c + 0x1b87, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 2 ** 32; };
const middle = (r: number, c: number, W: number): Point => {
  const turn = 2 * Math.PI * even(r, c, 0), far = MOVED * W * Math.sqrt(even(r, c, 1));
  return [c * W + (r % 2 ? W / 2 : 0) + far * Math.cos(turn), r * W * Math.sqrt(3) / 2 + far * Math.sin(turn)];
};
/** What is left of an outline on the side of a line where n · p is at most d. */
const keep = (ring: Ring, [nx, ny]: Point, d: number): Ring => ring.flatMap((p, i): Point[] => {
  const q = ring[(i + 1) % ring.length], a = nx * p[0] + ny * p[1] - d, b = nx * q[0] + ny * q[1] - d, own: Point[] = a <= 0 ? [p] : [];
  return a < 0 !== b < 0 && a !== 0 && b !== 0 ? [...own, [p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]] : own;
});
/** Corners cut off twice, each time by a quarter of both sides: what stays is round and inside. */
const rounded = (r: Ring): Ring => r.flatMap((p, i): Point[] => { const q = r[(i + 1) % r.length]; return [[p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]]; });

/** The stone in row `r` and column `c`, where stones are `size` across on average, and its cell: the stone and its share of the gaps. */
export function pebbleAt(r: number, c: number, size: number, joint: number): { ring: Ring; cell: Ring } {
  const W = size + joint, [x, y] = middle(r, c, W), far = 2 * W;
  let cell: Ring = [[x - far, y - far], [x + far, y - far], [x + far, y + far], [x - far, y + far]], ring = cell;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i || j) {
    const [u, v] = middle(r + i, c + j, W), long = Math.hypot(u - x, v - y), n: Point = [(u - x) / long, (v - y) / long], half = (n[0] * (u + x) + n[1] * (v + y)) / 2;
    cell = keep(cell, n, half); ring = keep(ring, n, half - joint / 2);
  }
  return { cell, ring: rounded(rounded(ring)) };
}
