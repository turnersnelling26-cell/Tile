// Forms with rounded edges for what stands in a room, in metres from plans in mm (across, and out from the wall): each is one smooth skin, so that porcelain has a soft light along
// its edges and no stripes in its hollow, and cloth that falls in folds.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Point, Ring } from '../core/geometry.ts';

/** An outline with rounded corners. As many points for every size, so that one can be joined to the next. */
export const soft = (x: number, y: number, w: number, h: number, r: number, steps = 10): Ring => ([[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]] as const).flatMap(([cx, cy, from]) =>
  Array.from({ length: steps + 1 }, (_, i): Point => { const a = (from + i * 90 / steps) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
/** The same, drawn in by `d` on every side. */
const drawnIn = (x: number, y: number, w: number, h: number, r: number, d: number, steps: number) => soft(x + d, y + d, w - 2 * d, h - 2 * d, Math.max(1, Math.min(r - d, w / 2 - d, h / 2 - d)), steps);

const mesh = (at: number[], index: number[]): BufferGeometry => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(new BufferAttribute(new Uint32Array(index), 1)); g.computeVertexNormals(); return g; };
/** A skin over rings that lie above one another, closed in the middle of the last; `under` also closes the first, for what is seen from below. */
function loft(rings: [Ring, number][], under = false): BufferGeometry {
  const at: number[] = [], index: number[] = [], n = rings[0][0].length;
  const ring = ([r, z]: [Ring, number]) => { const first = at.length / 3; for (const [x, out] of r) at.push(x / 1000, z / 1000, out / 1000); return first; };
  const middle = ([r, z]: [Ring, number]) => { const s = r.reduce(([a, b], p) => [a + p[0] / n, b + p[1] / n], [0, 0]); at.push(s[0] / 1000, z / 1000, s[1] / 1000); return at.length / 3 - 1; };
  const all = rings.map(ring), top = middle(rings.at(-1)!), last = all.at(-1)!;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 1; k < all.length; k++) { const [a, b, c, d] = [all[k - 1] + i, all[k - 1] + j, all[k] + j, all[k] + i]; index.push(a, c, b, a, d, c); }
    index.push(last + i, top, last + j);
  }
  // With points of its own, or the slope of the foot would lean over the whole side.
  if (under) { const foot = ring(rings[0]), m = middle(rings[0]); for (let i = 0; i < n; i++) index.push(m, foot + i, foot + (i + 1) % n); }
  return mesh(at, index);
}
const TURN = [0, 1, 2, 3, 4, 5].map(i => i * Math.PI / 10);

/** What stands on a floor is drawn in by this much up to here (mm): a body never quite meets the tile, and the dark line there is what makes it stand and not float. Tile hides the lowest 10 mm or so. */
const FOOT = { in: 6, up: 15, full: 21 };
/** A block with rounded corners and a rounded upper edge. `lean` scales its plan at a height, about a point: a bowl that widens as it rises. */
export function block([x, y, w, d]: [number, number, number, number], corner: number, low: number, high: number, edge: number, { steps = 10, lean, under = false, stands = false }: { stands?: boolean; steps?: number; lean?: { about: Point; at: (z: number) => number }; under?: boolean } = {}): BufferGeometry {
  const e = Math.min(edge, (high - low) / 2), levels = [low, ...lean ? [1, 2, 3, 4, 5, 6, 7].map(i => low + (high - e - low) * i / 8) : []], put = (r: Ring, z: number): [Ring, number] => { const k = lean?.at(z) ?? 1, [cx, cy] = lean?.about ?? [0, 0]; return [lean ? r.map(([a, b]) => [cx + (a - cx) * k, cy + (b - cy) * k] as Point) : r, z]; };
  return loft([...stands ? [low, FOOT.up].map(z => put(drawnIn(x, y, w, d, corner, FOOT.in, steps), z)) : [], ...levels.map((z, i) => put(drawnIn(x, y, w, d, corner, 0, steps), stands && !i ? FOOT.full : z)), ...TURN.map(a => put(drawnIn(x, y, w, d, corner, e * (1 - Math.cos(a)), steps), high - e + e * Math.sin(a)))], under);
}
/** Points near both ends of the straight sides as well: without them light is bent across a whole side, and a lamp draws a line down its middle like a crack. */
const straight = (r: Ring, steps: number): Ring => r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; return (i + 1) % (steps + 1) ? [p] : [p, ...[0.06, 0.94].map((t): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])]; });
/** A tub, a basin or a sink: up its side, over a rounded rim, down a wall that leans in, and round into its floor. */
export function hollow(w: number, d: number, h: number, rim: number, floor: number, round: number, corner: number, edge: number, stands = false, steps = 14): BufferGeometry {
  const e = Math.min(edge, rim / 3, h / 6), lip = e * 0.8, deep = h - lip - floor, cove = Math.min(deep * 0.45, round * 0.6), top = h - lip;
  const inner = (by: number, z: number): [Ring, number] => { const k = 0.86 + 0.14 * Math.max(0, Math.min(1, (z - floor) / (top - floor))); return [drawnIn(rim, rim, w - 2 * rim, d - 2 * rim, round, by, steps).map(([x, y]): Point => [w / 2 + (x - w / 2) * k, d / 2 + (y - d / 2) * k]), z]; };
  const rings: [Ring, number][] = [...stands ? [0, FOOT.up].map((z): [Ring, number] => [drawnIn(0, 0, w, d, corner, FOOT.in, steps), z]) : [], [drawnIn(0, 0, w, d, corner, 0, steps), stands ? FOOT.full : 0], ...TURN.map((a): [Ring, number] => [drawnIn(0, 0, w, d, corner, e * (1 - Math.cos(a)), steps), h - e + e * Math.sin(a)]),
    ...TURN.toReversed().map((a): [Ring, number] => [drawnIn(rim, rim, w - 2 * rim, d - 2 * rim, round, -lip * (1 - Math.cos(a)), steps), top + lip * Math.sin(a)]),
    ...TURN.map(a => inner(cove * (1 - Math.cos(a)), floor + cove * (1 - Math.sin(a)))), inner(cove + Math.min(w, d) * 0.08, floor)];
  return loft(rings.map(([r, z]) => [straight(r, steps), z]));
}

/** A towel over a bar at height `y`, `out` from the wall: folds that open as they fall, sides that are not quite straight, and a flat woven band before each hem. */
export function towel(from: number, to: number, y: number, out: number, front: number, back: number): BufferGeometry {
  const R = 13, THICK = 8, COLS = 56, half = Math.PI * R, long = y - front + half + y - back, at: number[] = [], index: number[] = [], rows: number[] = [];
  for (let s = 0; s < y - front; s += s < 90 ? 8 : 26) rows.push(s);
  for (let i = 0; i <= 8; i++) rows.push(y - front + half * i / 8);
  for (let s = 26; s < y - back - 90; s += 26) rows.push(y - front + half + s);
  for (let s = 88; s >= 0; s -= 8) rows.push(long - s);
  const mid = (from + to) / 2, wide = (to - from) / 2;
  const spot = (s: number, t: number): { p: Vector3; n: Vector3; fat: number } => {
    const up = y - front, over = s - up, inFront = over < 0, behind = over > half, hangs = inFront ? -over : behind ? over - half : 0, k = 1 - Math.exp(-hangs / 190), a = Math.max(0, Math.min(half, over)) / R;
    // Folds of three widths. What hangs behind has fewer, for the wall is near.
    const fold = k * ((inFront ? 7 : 3) * Math.sin(t * 15 + 0.6 + 0.0012 * hangs) + (inFront ? 3.6 : 1.4) * Math.sin(t * 27 + 2.1 - 0.0016 * hangs) + 1.2 * Math.sin(t * 49 + 4));
    const u = t * 2 - 1, x = mid + u * wide * (1 - 0.035 * k - 0.012 * Math.sin(hangs / 75 + u)) + 4 * k * Math.sin(hangs / 210), drop = (inFront || behind ? 5 * k * Math.sin(t * 5.2 + (behind ? 2 : 0.4)) : 0);
    const hem = Math.min(s, long - s), band = hem > 44 && hem < 78;
    return { p: new Vector3(x, inFront ? front - drop * (1 - s / up) + s : behind ? y - (over - half) : y + R * Math.sin(a), out + (inFront ? R + fold : behind ? -R + Math.max(fold, 6 - out + R) : R * Math.cos(a))), n: new Vector3(0, Math.sin(a), Math.cos(a)), fat: (hem < 1 ? 0.45 : band ? 0.5 : 1) * THICK / 2 };
  };
  for (const side of [1, -1]) for (const s of rows) for (let j = 0; j <= COLS; j++) { const { p, n, fat } = spot(s, j / COLS), edge = j % COLS ? 1 : 0.45; p.addScaledVector(n, side * fat * edge); at.push(p.x / 1000, p.y / 1000, p.z / 1000); }
  const N = COLS + 1, all = rows.length * N, quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, a, c, d);
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j < COLS; j++) { const a = i * N + j; quad(a, a + 1, a + N + 1, a + N); quad(all + a, all + a + N, all + a + N + 1, all + a + 1); }
    const l = i * N, r = l + COLS; quad(all + l, l, l + N, all + l + N); quad(r, all + r, all + r + N, r + N);
  }
  for (let j = 0; j < COLS; j++) { quad(all + j, all + j + 1, j + 1, j); const e = (rows.length - 1) * N + j; quad(e, e + 1, all + e + 1, all + e); }
  return mesh(at, index);
}
