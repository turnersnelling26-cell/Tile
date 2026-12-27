// The outline round many tiles that lie side by side, without joining them in Clipper, which hangs on shapes that share edges: every edge that two cells share is struck out, and what is left is walked round.
import { offset, signedArea, type Point, type Poly, type Ring } from './geometry.ts';

/** mm: points closer than this are the same corner. mm: the side of a square of the index. */
const SAME = 0.05, SQUARE = 25;

/** Of the cells of a pattern (each tile with half a joint round it, so that neighbors touch). Holes are listed with the first outline; every use of it here goes by the way they run. */
export function outlineOf(cells: Ring[]): Poly[] {
  const points: Point[] = [], near = new Map<string, number[]>(), at = (x: number, y: number) => `${Math.floor(x / SQUARE)},${Math.floor(y / SQUARE)}`;
  const idOf = (p: Point): number => {
    for (const dx of [0, -SAME, SAME]) for (const dy of [0, -SAME, SAME]) for (const i of near.get(at(p[0] + dx, p[1] + dy)) ?? []) if (Math.hypot(points[i][0] - p[0], points[i][1] - p[1]) < SAME) return i;
    points.push(p); const k = at(...p), list = near.get(k); if (list) list.push(points.length - 1); else near.set(k, [points.length - 1]); return points.length - 1;
  };
  const rings = cells.map(r => (signedArea(r) < 0 ? [...r].reverse() : r).map(idOf)), left = new Map<number, number[]>();
  const strike = (a: number, b: number) => { const back = left.get(b), i = back ? back.indexOf(a) : -1; if (i >= 0) { back!.splice(i, 1); return; } const own = left.get(a); if (own) own.push(b); else left.set(a, [b]); };
  for (const r of rings) r.forEach((a, i) => {
    const b = r[(i + 1) % r.length]; if (a === b) return;
    // Corners of others along this edge, as where rows are offset, part it.
    const [p, q] = [points[a], points[b]], dx = q[0] - p[0], dy = q[1] - p[1], long = Math.hypot(dx, dy), on: [number, number][] = [];
    for (let x = Math.floor((Math.min(p[0], q[0]) - SAME) / SQUARE); x <= Math.floor((Math.max(p[0], q[0]) + SAME) / SQUARE); x++) for (let y = Math.floor((Math.min(p[1], q[1]) - SAME) / SQUARE); y <= Math.floor((Math.max(p[1], q[1]) + SAME) / SQUARE); y++) for (const k of near.get(`${x},${y}`) ?? []) {
      if (k === a || k === b) continue; const u = ((points[k][0] - p[0]) * dx + (points[k][1] - p[1]) * dy) / long, v = Math.abs((points[k][0] - p[0]) * dy - (points[k][1] - p[1]) * dx) / long; if (u > 0 && u < long && v < SAME) on.push([u, k]);
    }
    let from = a; for (const [, k] of on.sort((s, t) => s[0] - t[0])) { strike(from, k); from = k; } strike(from, b);
  });
  const outer: Ring[] = [], holes: Ring[] = [];
  for (const first of left.keys()) while (left.get(first)!.length) {
    const loop = [first]; let last = first, now = left.get(first)!.pop()!;
    while (now !== first) {
      const next = left.get(now); if (!next?.length) break; // cells that do not quite meet: what was walked is closed as it is
      // Where two parts touch at a corner, round the same cell: the sharpest turn to the left.
      const way = Math.atan2(points[now][1] - points[last][1], points[now][0] - points[last][0]), turn = (k: number) => { const d = Math.atan2(points[k][1] - points[now][1], points[k][0] - points[now][0]) - way; return Math.atan2(Math.sin(d), Math.cos(d)); };
      const k = next.reduce((best, x) => turn(x) > turn(best) ? x : best); next.splice(next.indexOf(k), 1); loop.push(now); last = now; now = k;
    }
    const ring = loop.map(i => points[i]), a = signedArea(ring); if (a > 1) outer.push(ring); else if (a < -1) holes.push(ring);
  }
  return outer.map((r, i) => ({ outer: r, holes: i ? [] : holes }));
}
/** The same, drawn in to the edges of the tiles themselves. */
export const tileOutline = (cells: Ring[], joint: number): Poly[] => offset(outlineOf(cells), -Math.max(joint / 2, 0.01));
