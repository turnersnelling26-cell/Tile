// Draws a sheet of scrolling vine that repeats without a seam: the drawing lives on a square whose top is its bottom and whose right side is its left one moved
// down by half the side (a half drop, as in wallpaper), so whatever runs out on one side comes in on the other, and flowers never stand in rows. Every piece of it belongs to the sheet once, whole, wherever it lies: that gives the sheet an outline that
// follows vines, petals and ground seams, and makes neighbors lock together by themselves, without a gap, an overlap or a straight joint.
//
// This takes a while and is not for the app: `tools/lock-sheets.ts` draws the sheets once and keeps them in lockSheets.ts. Inches, y down. The drawings are ours.
import { areaOf, type P, type Piece } from './geoArt.ts';
import { clamp, hash, lerp, ribbon, Sheet } from './pictureArtSheet.ts';

const RAD = Math.PI / 180, TAU = 2 * Math.PI, far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export type LockLook = {
  /** Side of the square that repeats. */ side: number; seed: number; ground: string; flower: string; stem: string; leaf?: string;
  /** Middle and radius of each flower. */ flowers: [number, number, number][]; petals: number; shape: 'pointed' | 'round' | 'slender'; lean: number; inner: number; heart: number; middle: number;
  /** No part of a piece is narrower than this. */ least: number;
  /** Width of the vine, least ground between two things, how far a curl turns (degrees) and how tight its last turn is. */ vine: number; clear: number; turns: [number, number]; tight: [number, number]; leaves: number; leafLong: [number, number]; broad: number;
};
type Flower = { x: number; y: number; r: number; turn: number };
type Vine = { line: P[]; bulb: boolean; /** Where a branch leaves another vine. */ root?: P };
type Leaf = { from: P; to: P; bend: number };

/** How far the next column of sheets lies lower, as a part of the side. */
export const DROP = 0.5;
/** The way from one place to the nearest copy of another. */
const toward = (side: number, x: number, y: number): P => { let best: P = [x, y], d = Infinity; const c = Math.round(x / side); for (let i = c - 1; i <= c + 1; i++) { const a = x - i * side, v = y - i * side * DROP, b = v - side * Math.round(v / side), l = Math.hypot(a, b); if (l < d) { d = l; best = [a, b]; } } return best; };
/** A square grid that goes on where it ends, each next one to the right lower by the drop. Its number of cells is even. */
class Round {
  readonly n: number; readonly c: number; readonly side: number;
  constructor(side: number, cell: number) { this.side = side; this.n = 2 * Math.round(side / cell / 2); this.c = side / this.n; }
  /** The number of a cell, or of a corner of cells, by its column and row in the plane. */
  cell(i: number, j: number): number { const { n } = this, k = Math.floor(i / n), r = (j - k * n * DROP) % n; return (r < 0 ? r + n : r) * n + i - k * n; }
  at(x: number, y: number): number { return this.cell(Math.floor(x / this.c), Math.floor(y / this.c)); }
  /** Every cell in an outline, by the even and odd rule. */
  over(ring: P[], put: (i: number) => void): void {
    const { c } = this, ys = ring.map(p => p[1]);
    for (let j = Math.floor(Math.min(...ys) / c); j <= Math.ceil(Math.max(...ys) / c); j++) {
      const y = (j + 0.5) * c + 1e-7, cross: number[] = []; ring.forEach(([ax, ay], k) => { const [bx, by] = ring[(k + 1) % ring.length]; if (ay > y !== by > y) cross.push(ax + (bx - ax) * (y - ay) / (by - ay)); }); cross.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cross.length; k += 2) for (let i = Math.ceil(cross[k] / c - 0.5); (i + 0.5) * c < cross[k + 1]; i++) put(this.cell(i, j));
    }
  }
}
/** Distance to the nearest thing drawn so far, on such a grid. */
class Room extends Round {
  readonly d: Float32Array;
  constructor(side: number) { super(side, 0.1); this.d = new Float32Array(this.n * this.n).fill(4); }
  to = (x: number, y: number) => this.d[this.at(x, y)];
  add(line: P[], half: number): void {
    const { c, d } = this;
    for (const [x, y] of line) { const R = Math.ceil((half + 4) / c), I = Math.floor(x / c), J = Math.floor(y / c); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const v = Math.hypot((I + a + 0.5) * c - x, (J + b + 0.5) * c - y) - half, p = this.cell(I + a, J + b); if (v < d[p]) d[p] = v; } }
  }
}
const even = (line: P[], step: number): P[] => { const out: P[] = [line[0]]; let left = step; for (let i = 1; i < line.length; i++) { let a = line[i - 1]; const b = line[i]; let l = far(a, b); while (l >= left) { const t = left / l; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out.push(a); l = far(a, b); left = step; } left -= l; } return out; };
const grow = ([x, y]: P, a: number, long: number, step: number, bend: (t: number) => number): P[] => { const n = Math.max(6, Math.round(long / step)), out: P[] = [[x, y]], s = long / n; for (let i = 0; i < n; i++) { const k = bend((i + 0.5) / n) * s; a += k / 2; x += Math.cos(a) * s; y += Math.sin(a) * s; a += k / 2; out.push([x, y]); } return out; };
const leafLine = ({ from: a, to: b, bend }: Leaf, n = 24): P[] => { const m: P = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend]; return Array.from({ length: n + 1 }, (_, i): P => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]; }); };
const leafWide = (t: number, long: number, broad: number) => long * broad / 2 * Math.sin(Math.PI * t ** 0.86) ** 0.86;

/** How a vine bends at a point: the radius of its turn. */
const radius = (line: P[], i: number, s = 4): number => { const p = line[i - s], q = line[i], r = line[i + s], t = Math.abs(Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]))); return far(p, r) / 2 / (t + 1e-6); };

function plan(k: LockLook): { flowers: Flower[]; vines: Vine[]; leaves: Leaf[]; open: number } {
  let drawn = 0; const chance = (lo = 0, hi = 1) => lo + (hi - lo) * hash(k.seed, ++drawn, 91);
  const { side, clear } = k, half = k.vine / 2, step = 0.16, room = new Room(side), heads = new Room(side), vines: Vine[] = [], leaves: Leaf[] = [];
  const flowers = k.flowers.map(([x, y, r]): Flower => ({ x: x + chance(-0.5, 0.5), y: y + chance(-0.5, 0.5), r, turn: chance(0, 360) }));
  for (const f of flowers) heads.add([[f.x, f.y]], f.r * 1.03);
  /** How near a flower is, the copies of it on all sides counted. */
  const near = (f: Flower, [x, y]: P) => Math.hypot(...toward(side, x - f.x, y - f.y));
  const put = (v: Vine) => { vines.push(v); room.add(v.line, half); };
  // Vines from flower to flower and to the copies of the flowers beyond every side, the nearest first.
  type Pair = { a: number; b: number; to: P; d: number };
  const pairs: Pair[] = []; flowers.forEach((f, a) => flowers.forEach((g, b) => { for (let i = -1; i <= 1; i++) for (let j = -2; j <= 2; j++) { if (b < a || a === b && (i < 0 || i === 0 && j <= 0)) continue; const to: P = [g.x + i * side, g.y + (j + i * DROP) * side], d = far([f.x, f.y], to); if (d < side * 1.05) pairs.push({ a, b, to, d }); } })); pairs.sort((p, q) => p.d - q.d);
  const degree = flowers.map(() => 0);
  for (const { a, b, to } of pairs) {
    if (degree[a] > 2 || degree[b] > 2 || a === b && degree[a] > 1) continue;
    const A = flowers[a], B = flowers[b], dir = Math.atan2(to[1] - A.y, to[0] - A.x); let best: P[] | null = null, top = -Infinity;
    for (let c = 0; c < 500; c++) {
      // It comes out from under a petal, nearly straight away from the middle, and swings over in one long curve or in an S.
      const s = chance() < 0.5 ? 1 : -1, s1 = chance(12, 80) * RAD * s, s2 = chance(12, 80) * RAD * (chance() < 0.55 ? s : -s), u1 = dir + s1, u2 = dir + s2, v1 = u1 + chance(-10, 45) * RAD * Math.sign(s1), v2 = u2 + chance(-10, 45) * RAD * Math.sign(s2), p0: P = [A.x + Math.cos(u1) * A.r * 0.55, A.y + Math.sin(u1) * A.r * 0.55], p3: P = [to[0] - Math.cos(u2) * B.r * 0.55, to[1] - Math.sin(u2) * B.r * 0.55], m = far(p0, p3), m1 = chance(0.38, 0.95) * m, m2 = chance(0.38, 0.95) * m, p1: P = [p0[0] + Math.cos(v1) * m1, p0[1] + Math.sin(v1) * m1], p2: P = [p3[0] - Math.cos(v2) * m2, p3[1] - Math.sin(v2) * m2];
      const line = even(Array.from({ length: 121 }, (_, i): P => { const t = i / 120, u = 1 - t, f = (j: 0 | 1) => u ** 3 * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t ** 3 * p3[j]; return [f(0), f(1)]; }), step);
      let tight = Infinity, gap = Infinity, ok = true, run = 0, dull = 0, bent = 0, seen = 0;
      for (let i = 4; i + 4 < line.length; i++) { const r = radius(line, i); tight = Math.min(tight, r); if (far(line[i], [A.x, A.y]) < A.r || far(line[i], to) < B.r) continue; seen += step; bent += step / r; run = r > 9 ? run + step : 0; dull = Math.max(dull, run); }
      if (tight < 1.5) continue;
      for (const [i, p] of line.entries()) { const da = far(p, [A.x, A.y]), db = far(p, to); if (flowers.some((f, n) => (n !== a || da > A.r * 1.5 && i > 4) && (n !== b || db > B.r * 1.5) && near(f, p) < f.r + half + clear)) { ok = false; break; } if (da > A.r * 0.8 && db > B.r * 0.8) { const v = room.to(...p) - half; gap = Math.min(gap, v); if (v < clear) { ok = false; break; } } }
      if (!ok || seen > 13) continue;
      const score = Math.min(gap, 2) * 0.7 + Math.min(bent, 2.1) * 1.3 + (s1 * s2 < 0 ? 0 : 1) - Math.max(0, dull - 0.8) * 1.2 + Math.min(tight, 2.6) * 0.8 - Math.max(0, seen - 8) * 0.25; if (score > top) { top = score; best = line; }
    }
    if (best) { put({ line: best, bulb: false }); degree[a]++; degree[b]++; }
  }
  const sprung: P[] = [], open = (x: number, y: number) => Math.min(room.to(x, y), heads.to(x, y)), blocked = new Uint8Array(room.d.length); let left = 0;
  const curl = (x: number, y: number, wide: number): boolean => {
    const roots: { p: P; a: number }[] = [];
    // The copies of a vine beyond the sides count as well.
    for (const v of vines) for (let i = 6; i < v.line.length - (v.bulb ? 34 : 6); i += 3) { const p0 = v.line[i], w = toward(side, p0[0] - x, p0[1] - y), p: P = [x + w[0], y + w[1]], d = Math.hypot(...w); if (d > 6.5 || d < 0.8 || flowers.some(f => near(f, p) < f.r + 0.35) || sprung.some(q => Math.hypot(...toward(side, p[0] - q[0], p[1] - q[1])) < 1.5)) continue; const q = v.line[i + 1], a = Math.atan2(q[1] - p0[1], q[0] - p0[0]); roots.push({ p, a }, { p, a: a + Math.PI }); }
    if (!roots.length) return false; let best: Vine | null = null, top = -Infinity;
    for (let c = 0; c < 900; c++) {
      const o = roots[Math.floor(chance() * roots.length) % roots.length], to = Math.atan2(y - o.p[1], x - o.p[0]), off = Math.atan2(Math.sin(to - o.a), Math.cos(to - o.a)); if (Math.abs(off) > 2) continue;
      const s = off > 0 ? 1 : -1, end = 1 / chance(...k.tight), turn = chance(...k.turns) * RAD, first = 1 / chance(3, 8), p = chance(1.1, 2.6), flip = chance() < 0.45, mean = first + (end - first) / (p + 1), long = turn / mean, k0 = 1 / chance(1.9, 3.2), lead = chance(30, 62) * RAD / k0, all = long + lead;
      const line = flip ? grow(o.p, o.a, all, step, t => { const at = t * all; if (at < lead) return s * k0 * Math.min(1, (lead - at) / (0.4 * lead)) * 1.25; const z = (at - lead) / long; return -s * (first + (end - first) * z ** p) * Math.min(1, z / 0.12); }) : grow(o.p, o.a, long, step, t => s * (first + (end - first) * t ** p));
      const tip = line.at(-1)!, soon = Math.sqrt(2 * (clear + k.vine) / (flip ? k0 : first)) * 1.15 / step; let free = Infinity, ok = true;
      for (let i = 0; i < line.length && ok; i++) { const bulb = i > line.length - 4 ? k.vine * 0.3 : 0, h = heads.to(...line[i]) - half - bulb, v = room.to(...line[i]) - half - bulb; if (h < clear) ok = false; if (i > soon) { if (v < clear) ok = false; free = Math.min(free, v, h); } }
      if (!ok || line.some((q, i) => i < line.length - 3 * 1.1 / step && far(q, tip) < k.vine * 1.35 + clear * 0.9)) continue;
      const m = line.slice(Math.floor(line.length * 0.5)), cx = m.reduce((n, q) => n + q[0], 0) / m.length, cy = m.reduce((n, q) => n + q[1], 0) / m.length, d = far([cx, cy], [x, y]), score = -d + 0.6 * Math.min(free, 1.2) + 0.1 * Math.min(line.length * step, 11);
      if (score > top && d < Math.max(wide * 1.1, 1.5)) { top = score; best = { line, bulb: true }; }
    }
    if (!best) return false; best.root = best.line[0]; put(best); sprung.push(best.root); return true;
  };
  const leaf = (x: number, y: number): boolean => {
    let best: Leaf | null = null, top = clear * 1.05;
    for (let c = 0; c < 160; c++) { const long = chance(...k.leafLong), a = chance(0, TAU), cx = x + chance(-0.7, 0.7), cy = y + chance(-0.7, 0.7), dx = Math.cos(a) * long / 2, dy = Math.sin(a) * long / 2, l: Leaf = { from: [cx - dx, cy - dy], to: [cx + dx, cy + dy], bend: chance(-0.18, 0.18) }; let gap = Infinity; leafLine(l, 12).forEach((p, i) => { gap = Math.min(gap, open(...p) - leafWide(i / 12, long, k.broad)); }); if (gap > top) { top = gap; best = l; } }
    if (!best) return false; const l = best, long = far(l.from, l.to); leaves.push(l); leafLine(l, 16).forEach((p, i) => room.add([p], leafWide(i / 16, long, k.broad))); return true;
  };
  for (let n = 0; n < 200; n++) {
    let at = -1, most = 0.95; for (let i = 0; i < room.d.length; i++) if (!blocked[i]) { const v = Math.min(room.d[i], heads.d[i]); if (v > most) { most = v; at = i; } }
    if (at < 0) break; const x = (at % room.n + 0.5) * room.c, y = (Math.floor(at / room.n) + 0.5) * room.c, first = leaves.length < k.leaves && chance() < 0.4;
    if (first ? leaf(x, y) || curl(x, y, most) : curl(x, y, most) || leaves.length < k.leaves + 1 && leaf(x, y)) continue;
    left = Math.max(left, most); const r = Math.ceil(0.7 / room.c); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) blocked[room.cell(at % room.n + a, Math.floor(at / room.n) + b)] = 1;
  }
  return { flowers, vines, leaves, open: left };
}

/** Half of a petal's outline each way: how far out and how far to the side, as parts of its length. */
const PETALS: Record<LockLook['shape'] | 'almond', P[]> = {
  pointed: [[0, -0.05], [0.25, -0.17], [0.42, -0.28], [0.56, -0.345], [0.68, -0.335], [0.82, -0.235], [0.95, -0.09], [1.07, 0.06], [0.93, 0.15], [0.78, 0.235], [0.64, 0.28], [0.5, 0.27], [0.36, 0.21], [0.2, 0.13], [0, 0.05]],
  round: [[0, -0.05], [0.25, -0.17], [0.42, -0.27], [0.56, -0.345], [0.7, -0.365], [0.84, -0.3], [0.94, -0.17], [1.02, 0.02], [0.96, 0.17], [0.85, 0.28], [0.72, 0.325], [0.56, 0.3], [0.38, 0.22], [0.2, 0.13], [0, 0.05]],
  slender: [[0, -0.05], [0.22, -0.15], [0.42, -0.24], [0.55, -0.265], [0.7, -0.22], [0.86, -0.11], [1.02, 0.03], [0.86, 0.12], [0.7, 0.2], [0.55, 0.23], [0.42, 0.21], [0.22, 0.13], [0, 0.05]],
  almond: [[0, -0.05], [0.18, -0.16], [0.36, -0.26], [0.54, -0.31], [0.72, -0.27], [0.88, -0.15], [1, 0.02], [0.88, 0.18], [0.72, 0.265], [0.54, 0.295], [0.36, 0.25], [0.18, 0.15], [0, 0.05]],
};
const petal = (f: Flower, long: number, turn: number, shape: P[], wide: number, lean: number): P[] => {
  const tip = shape.reduce((b, p, i) => p[0] > shape[b][0] ? i : b, 0), soft = (part: P[]): P[] => part.flatMap((_, i): P[] => { if (i === part.length - 1) return [part[i]]; const [p, a, n, q] = [part[Math.max(0, i - 1)], part[i], part[i + 1], part[Math.min(part.length - 1, i + 2)]]; return [0, 0.25, 0.5, 0.75].map((t): P => { const g = (j: 0 | 1) => 0.5 * (2 * a[j] + (n[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * n[j] - q[j]) * t * t + (3 * a[j] - p[j] - 3 * n[j] + q[j]) * t ** 3); return [g(0), g(1)]; }); });
  return [...soft(shape.slice(0, tip + 1)), ...soft(shape.slice(tip)).slice(1)].map(([a, b]): P => { const t = (turn + lean * a * a) * RAD, x = a * long, y = b * wide * long; return [f.x + x * Math.cos(t) - y * Math.sin(t), f.y + x * Math.sin(t) + y * Math.cos(t)]; });
};

/** The pieces of one sheet, each once, laid out so that the sheet hangs together about 0, 0. Null when this number gives a drawing that cannot be cut or has a hole in its composition. */
export function drawSheet(k: LockLook): { pieces: Piece[]; open: number; curls: number; worst: number } | null {
  const { flowers, vines, leaves, open } = plan(k), g = new Round(k.side, 0.05), { n, c, side } = g, N = n * n, lab = new Int32Array(N).fill(-1), stones: string[] = [], add = (s: string) => stones.push(s) - 1;
  if (vines.filter(v => !v.bulb).length < k.flowers.length) return null;
  /** The true lines of each piece, which the outlines are drawn back onto in the end. */ const lines: P[][][] = [], own = (id: number, ring: P[]) => { (lines[id] ??= []).push([...ring, ring[0]]); };
  const paint = (s: string, ring: P[]) => { const id = add(s); own(id, ring); g.over(ring, i => { lab[i] = id; }); return id; };
  const anchors: { p: P; a: number; dear: number }[] = [], turnOf = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (const l of leaves) { const line = leafLine(l), long = far(l.from, l.to); paint(k.leaf ?? k.flower, ribbon(line, t => Math.max(0.02, 2 * leafWide(t, long, k.broad)))); anchors.push({ p: line[0], a: turnOf(line[1], line[0]), dear: 1 }, { p: line.at(-1)!, a: turnOf(line.at(-2)!, line.at(-1)!), dear: 1 }); }
  const clearOf = ([x, y]: P) => flowers.every(f => { return Math.hypot(...toward(side, x - f.x, y - f.y)) > f.r + 1; });
  // Later vines spring from earlier ones and so lie under them.
  for (const v of [...vines].reverse()) {
    const m = v.line.length - 1, out = ribbon(v.line, () => k.vine), left = out.slice(0, m + 1), right = out.slice(m + 1).reverse(), joints = [0], covered = v.line.map(p => !clearOf(p));
    // A joint across the vine stands where a branch leaves it; only a long stretch without one gets another, in its middle.
    const forks = vines.flatMap(b => b.root ? v.line.flatMap((p, i) => i > 9 && i < m - 14 && b !== v && Math.hypot(...toward(side, p[0] - b.root![0], p[1] - b.root![1])) < 0.09 ? [i] : []) : []).sort((a, b) => a - b), reach = Math.round(9 / 0.16);
    for (const i of forks) if (!covered[i] && i - joints.at(-1)! > 12) joints.push(i);
    for (let i = 0; i < joints.length; i++) { const a = joints[i], b = joints[i + 1] ?? m, sees = [a, b].map((e, n) => { let q = e; while (covered[q] && q > a - 1 && q < b + 1) q += n ? -1 : 1; return clamp(q, a, b); }); if (sees[1] - sees[0] > reach) { joints.splice(i + 1, 0, (sees[0] + sees[1]) >> 1); i--; } }
    joints.push(m);
    for (let i = 0; i + 1 < joints.length; i++) { const a = joints[i], b = joints[i + 1], id = paint(k.stem, [...left.slice(a, b + 1), ...right.slice(a, b + 1).reverse()]); if (v.bulb && i === joints.length - 2) { const [x, y] = v.line[m], r = k.vine * 0.82, dot = Array.from({ length: 40 }, (_, j): P => [x + r * Math.cos(j * TAU / 40), y + r * Math.sin(j * TAU / 40)]); own(id, dot); g.over(dot, q => { lab[q] = id; }); } }
    for (let i = 3; i < m - 2; i += 5) { const a = turnOf(v.line[i - 1], v.line[i + 1]); for (const s of [1, -1]) anchors.push({ p: [v.line[i][0] - Math.sin(a) * k.vine * 0.45 * s, v.line[i][1] + Math.cos(a) * k.vine * 0.45 * s], a: a + s * Math.PI / 2, dear: v.bulb && i > m * 0.5 ? 0.6 : 0.2 }); }
  }
  /** Petals of a ring lie each over the one before, all the way round. */
  const ring = (s: string, of: P[][]) => { const ids = of.map(o => { const id = add(s); own(id, o); return id; }), hit = new Map<number, number[]>(); of.forEach((o, i) => g.over(o, q => { const h = hit.get(q); if (h) h.push(i); else hit.set(q, [i]); })); for (const [q, h] of hit) lab[q] = ids[h.find(i => !h.includes((i + 1) % of.length)) ?? h[0]]; };
  for (const f of flowers) {
    const m = k.petals, s = 360 / m, wide = Math.tan(Math.PI / m) / Math.tan(Math.PI / 6), any = (i: number, j: number) => hash(Math.round(f.x * 97), Math.round(f.y * 97), i * 7 + j) - 0.5;
    ring(k.flower, Array.from({ length: m }, (_, i) => petal(f, f.r * (0.97 + 0.08 * any(i, 1)), f.turn + i * s + 6 * any(i, 2), PETALS[k.shape], wide * 1.08, k.lean)));
    ring(k.flower, Array.from({ length: m }, (_, i) => petal(f, f.r * k.inner * (0.98 + 0.06 * any(i, 3)), f.turn + (i + 0.5) * s - k.lean * 0.3 + 4 * any(i, 4), PETALS.almond, wide * 1.03, k.lean * 1.4)));
    // The heart: a few pieces that turn into one another, their lines all bending one way.
    const R = Math.max(0.56, f.r * k.middle), h = R < 0.62 ? k.heart - 1 : k.heart, arm = (i: number, u: number, grown = 1): P => { const t = (f.turn + 13 + i * 360 / h + 75 * u) * RAD; return [f.x + Math.cos(t) * R * u * grown, f.y + Math.sin(t) * R * u * grown]; };
    for (let i = 0; i < h; i++) paint(k.flower, [...Array.from({ length: 13 }, (_, j) => arm(i, j / 12)), ...Array.from({ length: 13 }, (_, j) => arm(i + (j + 0.5) / 14, 1, 1 + 0.17 * Math.sin(Math.PI * ((j + 0.5) / 14) ** 1.5))), ...Array.from({ length: 13 }, (_, j) => arm(i + 1, 1 - j / 12))]);
    for (let i = 0; i < m; i++) { const t = (f.turn + i * s + k.lean) * RAD; anchors.push({ p: [f.x + Math.cos(t) * f.r * 0.92, f.y + Math.sin(t) * f.r * 0.92], a: t, dear: 0.9 }); }
  }

  // Seams of the ground. Every field of ground has to be one plain piece that a saw can follow round: no hole in it, and not running round the sheet into itself.
  const wall = new Uint8Array(N), taken = (i: number) => lab[i] >= 0 || wall[i] === 1, wrap = (i: number, a: number, b: number) => g.cell(i % n + a, Math.floor(i / n) + b), rightOf = new Int32Array(N).map((_, i) => wrap(i, 1, 0)), leftOf = new Int32Array(N).map((_, i) => wrap(i, -1, 0));
  const seams: P[][] = [];
  type Ray = { line: P[]; cost: number };
  const shoot = (p: P, a: number, reach: number): { end: P; long: number } | null => { let out = false; for (let d = c; d < reach; d += c * 0.8) { const q: P = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d], i = g.at(...q); if (taken(i)) { if (out) return wall[i] ? null : { end: q, long: d }; if (d > 0.4) return null; } else out = true; } return null; };
  const bent = (p: P, q: P, by: number): P[] => { const l = far(p, q), m = Math.max(6, Math.ceil(l / c / 0.5)), o: P = [(p[0] + q[0]) / 2 - (q[1] - p[1]) * by * 2, (p[1] + q[1]) / 2 + (q[0] - p[0]) * by * 2]; return Array.from({ length: m + 1 }, (_, i): P => { const t = i / m, v = 1 - t; return [v * v * p[0] + 2 * v * t * o[0] + t * t * q[0], v * v * p[1] + 2 * v * t * o[1] + t * t * q[1]]; }); };
  const free = (line: P[], off: number): boolean => { const m = line.length - 1, long = far(line[0], line[m]); for (let i = 1; i < m; i++) { const d = Math.min(i, m - i) / m * long; if (d < 0.3) continue; const r = Math.min(off, d * 0.55), [x, y] = line[i], [a, b] = line[i - 1], l = Math.hypot(x - a, y - b) || 1; for (const s of [-1, 0, 1]) if (taken(g.at(x - (y - b) / l * r * s, y + (x - a) / l * r * s))) return false; } return true; };
  const rays = (o: typeof anchors[number], reach: number, off: number): Ray[] => { const out: Ray[] = []; for (let d = -72; d <= 72; d += 9) { const hit = shoot(o.p, o.a + d * RAD, reach); if (!hit || hit.long < 0.45) continue; for (const by of d >= 0 ? [-0.14, 0.14, 0] : [0.14, -0.14, 0]) { const line = bent(o.p, hit.end, by); if (free(line, off)) { out.push({ line, cost: hit.long * (1 + Math.abs(d) / 110) + (1 - o.dear) * 1.4 }); break; } } } return out; };
  /** Two places beside the middle of each seam. A seam with the same piece on both sides is none: that piece still runs round something, and has to be parted on its other side too. */
  const beside: [number, number][] = [];
  const lay = ({ line }: Ray) => { seams.push(line); const h = line.length >> 1, [hx, hy] = line[h], [hu, hv] = line[h - 1], hl = Math.hypot(hx - hu, hy - hv) || 1, e = 3.2 * c; beside.push([g.at(hx - (hy - hv) / hl * e, hy + (hx - hu) / hl * e), g.at(hx + (hy - hv) / hl * e, hy - (hx - hu) / hl * e)]); const m = line.length - 1, on = ([x, y]: P, [a, b]: P): P[] => { const l = Math.hypot(x - a, y - b) || 1; return [1, 2, 3, 4, 5].map((j): P => [x + (x - a) / l * j * 0.6 * c, y + (y - b) / l * j * 0.6 * c]); }; for (const p of [...line, ...on(line[0], line[2]), ...on(line[m], line[m - 2])]) { const i = g.at(...p); if (lab[i] < 0) wall[i] = 1; } };
  /** The fields of ground, with their size and whether each is one plain piece (1), or has holes or runs round into itself (less). */
  const fields = (extra?: Set<number>): { who: Int32Array; size: number[]; plain: number[] } => {
    const who = new Int32Array(N).fill(-1), size: number[] = [], stack = new Int32Array(N); for (let i = 0; i < N; i++) if (taken(i)) who[i] = -2; if (extra) for (const i of extra) who[i] = -2;
    for (let s = 0; s < N; s++) if (who[s] === -1) { const id = size.push(0) - 1; let top = 1; stack[0] = s; who[s] = id; const go = (q: number) => { if (who[q] === -1) { who[q] = id; stack[top++] = q; } }; while (top) { const p = stack[--top]; size[id]++; go(rightOf[p]); go(leftOf[p]); go(p + n < N ? p + n : p + n - N); go(p >= n ? p - n : p - n + N); } }
    // Euler's number, counted from every four cells that meet at a corner.
    const e = size.map(() => 0); for (let p = 0; p < N; p++) { const a = rightOf[p], d = p + n < N ? p + n : p + n - N, f = a + n < N ? a + n : a + n - N; if (who[p] === who[a] && who[p] === who[d] && who[p] === who[f]) continue; const q = [who[p], who[a], who[d], who[f]]; for (const f of new Set(q)) if (f >= 0) { const m = q.filter(x => x === f).length; e[f] += m === 1 ? 1 : m === 3 ? -1 : m === 2 && (q[0] === f && q[3] === f || q[1] === f && q[2] === f) ? 2 : 0; } }
    return { who, size, plain: e.map(x => x / 4) };
  };
  const most = 34 / c / c;
  for (let round = 0, hard = false; round < 90; round++) {
    const { who, size, plain } = fields(), same = beside.filter(([a, b]) => who[a] >= 0 && who[a] === who[b]), bad = size.map((s, i) => ({ i, s, p: plain[i], same: same.filter(([a]) => who[a] === i) })).filter(f => f.p < 1 || f.same.length || f.s > most).sort((a, b) => a.p - b.p || b.same.length - a.same.length || b.s - a.s); if (!bad.length) break;
    let best: Ray | null = null, top = -Infinity;
    for (const f of bad) {
      const tries: Ray[] = []; for (const o of anchors) for (const r of rays(o, hard ? 11 : f.same.length ? 7 : 5, hard ? 0.28 : 0.42)) if (who[g.at(...r.line[r.line.length >> 1])] === f.i) tries.push(r);
      tries.sort((a, b) => a.cost - b.cost);
      for (const r of tries.slice(0, hard ? 60 : 24)) {
        const extra = new Set<number>(); for (const p of r.line) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) extra.add(g.at(p[0] + a * c * 0.7, p[1] + b * c * 0.7));
        const now = fields(extra), own = now.size.map(() => -1); for (let i = 0; i < N; i++) if (now.who[i] >= 0) own[now.who[i]] = who[i];
        const parted = f.same.filter(([a, b]) => now.who[a] !== now.who[b]).length, parts = now.size.map((s, i) => ({ s, i })).filter(q => own[q.i] === f.i && (q.s > 2 || size[f.i] < 9)), little = Math.min(...parts.map(q => q.s)) / f.s;
        // One that does not part the field takes a hole or a ring out of it; one that does must leave two good pieces.
        const score = parts.length === 1 ? f.p < now.plain[parts[0].i] ? 20 - r.cost : -Infinity : little * f.s * c * c > (parted ? 1.4 : 3) ? parted * 12 + Math.min(little, 0.42) * 26 - r.cost : -Infinity;
        if (score > top) { top = score; best = r; }
      }
      if (best) break;
    }
    if (best) { lay(best); hard = false; } else if (hard) { if (bad.some(f => f.p < 1 || f.same.length)) return null; break; } else hard = true;
  }
  const done = fields(); if (done.size.some(m => m > 1.2 * most) || done.plain.some((p, i) => p < 1 && done.size[i] > 12)) return null;
  const from = stones.length; done.size.forEach(() => add(k.ground)); for (let i = 0; i < N; i++) if (done.who[i] >= 0) lab[i] = from + done.who[i];
  for (let left = true; left;) { left = false; const next = lab.slice(); for (let i = 0; i < N; i++) if (lab[i] < 0) { const near = [wrap(i, 1, 0), wrap(i, -1, 0), wrap(i, 0, 1), wrap(i, 0, -1)].filter(q => lab[q] >= 0), q = near.find(q => lab[q] >= from) ?? near[0]; if (q === undefined) left = true; else next[i] = lab[q]; } lab.set(next); }
  // Whatever is too narrow to cut goes to its neighbors. That is done with the same drawing all round, of which the middle is kept.
  const s = new Sheet(3 * side, 3 * side), W = 3 * n; Object.assign(s, { nx: W, ny: W, cx: c, cy: c, lab: new Int32Array(9 * N).map((_, p) => lab[g.cell(p % W, Math.floor(p / W))]) }); s.stones = stones;
  const was = s.lab; s['clean'](k.least, 0.16); const most2 = new Map<number, Map<number, number>>(); s.lab.forEach((q, p) => { const m = most2.get(q) ?? new Map<number, number>(); if (!m.size) most2.set(q, m); m.set(was[p], (m.get(was[p]) ?? 0) + 1); });
  const from0 = new Map([...most2].map(([q, m]) => [q, [...m].sort((a, b) => b[1] - a[1])[0][0]])); const next = new Int32Array(N); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) next[g.cell(i + n, j + n)] = from0.get(s.lab[(j + n) * W + i + n])!;
  // A line that only moved by a cell or two goes back to where it was.
  for (let k = 0; k < 2; k++) { const now = next.slice(); for (let i = 0; i < N; i++) if (now[i] !== lab[i] && [wrap(i, 1, 0), wrap(i, -1, 0), wrap(i, 0, 1), wrap(i, 0, -1)].some(q => now[q] === lab[i])) next[i] = lab[i]; }
  lab.set(next);
  const pieces = outlines(g, lab, stones, lines, seams); if (!pieces) return null;
  return { pieces, open, curls: vines.filter(v => v.bulb).length, worst: Math.max(...done.size) * c * c };
}

/** The outlines of the pieces on a round grid. A joint is found once for the two pieces that share it, drawn back onto the true line it was painted by, and made smooth where there is none. */
function outlines(g: Round, lab: Int32Array, stones: string[], lines: P[][][], seams: P[][]): Piece[] | null {
  const { n, c, side } = g, N = n * n, STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]], cell = (i: number, j: number) => lab[g.cell(i, j)];
  // Two pieces never touch at a corner only: an outline would cross itself there.
  for (let again = true, k = 0; again && k < 9; k++) { again = false; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [p, q, r, t] = [cell(i, j), cell(i + 1, j), cell(i, j + 1), cell(i + 1, j + 1)]; if (p === t && p !== q && p !== r) { lab[g.cell(i + 1, j)] = p; again = true; } else if (q === r && q !== p && q !== t) { lab[g.cell(i + 1, j + 1)] = q; again = true; } } }
  // Each part that hangs together is a piece.
  const who = new Int32Array(N).fill(-1), of: number[] = [], size: number[] = []; for (let s = 0; s < N; s++) if (who[s] < 0) { const id = of.push(lab[s]) - 1, go = [s]; size.push(0); who[s] = id; while (go.length) { const p = go.pop()!; size[id]++; for (const [a, b] of STEP) { const q = g.cell(p % n + a, Math.floor(p / n) + b); if (who[q] < 0 && lab[q] === lab[p]) { who[q] = id; go.push(q); } } } }
  if (size.some(m => m * c * c < 0.12)) return null;
  const at = (i: number, j: number) => who[g.cell(i, j)], sides = (i: number, j: number, d: number) => d === 0 ? [at(i, j - 1), at(i, j)] : d === 1 ? [at(i, j), at(i - 1, j)] : d === 2 ? [at(i - 1, j), at(i - 1, j - 1)] : [at(i - 1, j - 1), at(i, j - 1)];
  // Corner i, j is the lower left one of its cell. All that is kept of one is how far it moves, which is the same for all its copies.
  const ways = new Uint8Array(N), DX = new Float64Array(N), DY = new Float64Array(N); for (let v = 0; v < N; v++) for (let d = 0; d < 4; d++) { const [a, b] = sides(v % n, Math.floor(v / n), d); if (a !== b) ways[v] |= 1 << d; }
  const go = (v: number, d: number) => g.cell(v % n + STEP[d][0], Math.floor(v / n) + STEP[d][1]), dirs = (v: number) => [0, 1, 2, 3].filter(d => ways[v] >> d & 1), node = (v: number) => dirs(v).length > 2;
  // The true lines as close points, by the cell they lie in.
  type On = { x: number; y: number; a: number; b: number; id: number }; const near = new Map<number, On[]>();
  const strew = (line: P[], id: number) => { for (let i = 1; i < line.length; i++) { const [x0, y0] = line[i - 1], [x1, y1] = line[i], l = Math.hypot(x1 - x0, y1 - y0); if (l < 1e-9) continue; const m = Math.ceil(l / 0.03); for (let k = 0; k < m; k++) { const x = lerp(x0, x1, k / m), y = lerp(y0, y1, k / m), key = g.at(x, y), o = { x: x / c - Math.floor(x / c), y: y / c - Math.floor(y / c), a: (x1 - x0) / l, b: (y1 - y0) / l, id }, q = near.get(key); if (q) q.push(o); else near.set(key, [o]); } } };
  lines.forEach((l, id) => l.forEach(q => strew(q, id))); seams.forEach(q => strew(q, -1));
  const held = new Uint8Array(N), all: number[] = [];
  for (let v = 0; v < N; v++) if (ways[v]) {
    all.push(v); const i = v % n, j = Math.floor(v / n), mine = new Set([of[at(i, j)], of[at(i - 1, j)], of[at(i, j - 1)], of[at(i - 1, j - 1)]]), ground = [...mine].every(q => !lines[q]); let best = 1.15, to: P | null = null;
    for (let b = -2; b < 2; b++) for (let a = -2; a < 2; a++) for (const o of near.get(g.cell(i + a, j + b)) ?? []) { if (o.id < 0 ? !ground : !mine.has(o.id)) continue; const x = a + o.x, y = b + o.y, t = -(x * o.a + y * o.b), e: P = Math.abs(t) < 1 ? [x + t * o.a, y + t * o.b] : [x, y], d = Math.hypot(...e); if (d < best) { best = d; to = e; } }
    if (to) { DX[v] = to[0] * c; DY[v] = to[1] * c; held[v] = 1; }
  }
  // What pulls at a corner: its neighbors along the joint. Where one joint ends against another, only that other goes on.
  const pull = new Map<number, number[]>(); for (const v of all) { const d = dirs(v); if (d.length !== 3) { pull.set(v, d); continue; }
    const far6 = d.map(e => { let p = v, f = e, x = 0, y = 0; for (let k = 0; k < 7; k++) { x += STEP[f][0]; y += STEP[f][1]; p = go(p, f); if (node(p)) break; f = dirs(p).find(q => q !== (f + 2) % 4)!; } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }); let least = -0.7, two = d; for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { const m = far6[a][0] * far6[b][0] + far6[a][1] * far6[b][1]; if (m < least) { least = m; two = [d[a], d[b]]; } } pull.set(v, two); }
  const NX = new Float64Array(N), NY = new Float64Array(N);
  for (let k = 0; k < 44; k++) { const soft = k >= 32, f = k % 2 ? -0.52 : 0.5; for (const v of all) { let x = 0, y = 0; const d = pull.get(v)!; for (const e of d) { const q = go(v, e); x += STEP[e][0] * c + DX[q]; y += STEP[e][1] * c + DY[q]; } const by = held[v] && !soft ? 0 : f; NX[v] = DX[v] + by * (x / d.length - DX[v]); NY[v] = DY[v] + by * (y / d.length - DY[v]); } for (const v of all) { DX[v] = NX[v]; DY[v] = NY[v]; } }
  // Only the corners a joint needs are kept (Douglas and Peucker), the same ones for both pieces.
  const keep = new Uint8Array(N), seen = new Uint8Array(N * 4), slim = (v: number, d: number) => {
    const path: { v: number; p: P }[] = []; let q = v, e = d, x = 0, y = 0; path.push({ v, p: [DX[v], DY[v]] });
    for (;;) { seen[q * 4 + e] = 1; q = go(q, e); x += STEP[e][0] * c; y += STEP[e][1] * c; seen[q * 4 + (e + 2) % 4] = 1; path.push({ v: q, p: [x + DX[q], y + DY[q]] }); if (node(q) || q === v) break; e = dirs(q).find(f => f !== (e + 2) % 4)!; }
    const last = path.length - 1, half = last >> 1, todo: [number, number][] = path[0].v === path[last].v ? [[0, half], [half, last]] : [[0, last]]; for (const [a, b] of todo) keep[path[a].v] = keep[path[b].v] = 1;
    while (todo.length) { const [a, b] = todo.pop()!, [ax, ay] = path[a].p, [bx, by] = path[b].p, l = Math.hypot(bx - ax, by - ay) || 1; let most = 0.007, m = -1; for (let k = a + 1; k < b; k++) { const [x, y] = path[k].p, o = Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l; if (o > most) { most = o; m = k; } } if (m > 0) { keep[path[m].v] = 1; todo.push([a, m], [m, b]); } }
  };
  for (const v of all) if (node(v)) for (const d of dirs(v)) if (!seen[v * 4 + d]) slim(v, d);
  for (const v of all) for (const d of dirs(v)) if (!seen[v * 4 + d]) slim(v, d);
  // Round each piece, with the piece on the right of every step.
  const r3 = (x: number) => Math.round(x * 1000) / 1000, out: Piece[] = [], done = new Uint8Array(N * 4), H = side / 2;
  for (const v of all) for (const d0 of dirs(v)) { if (done[v * 4 + d0]) continue; let i = v % n, j = Math.floor(v / n), d = d0; const id = sides(i, j, d)[1], i0 = i, j0 = j, p: P[] = [];
    for (;;) { const q = g.cell(i, j); if (done[q * 4 + d]) return null; done[q * 4 + d] = 1; if (keep[q]) { const qi = q % n, qj = Math.floor(q / n); p.push([r3(r3(qi * c + DX[q]) + (i - qi) * c), r3(r3(qj * c + DY[q]) + (j - qj) * c)]); } i += STEP[d][0]; j += STEP[d][1]; if (g.cell(i, j) === v) break; const w = g.cell(i, j); d = [(d + 1) % 4, d, (d + 3) % 4].find(e => ways[w] >> e & 1 && sides(i, j, e)[1] === id)!; }
    if (i !== i0 || j !== j0) return null; const xs = p.map(q => q[0]), ys = p.map(q => q[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, a = Math.floor((mx + H) / side), b = Math.floor((my - a * side * DROP + H) / side); out.push({ s: stones[of[id]], p: p.map(([x, y]): P => [r3(x - a * side), r3(y - (b + a * DROP) * side)]) }); }
  if (out.length !== of.length) return null; out.sort((a, b) => areaOf(b.p) - areaOf(a.p));
  // Each piece goes with that copy of its neighbors with which it shares the longest line, so that no leaf lies loose and no stem sticks out by itself.
  const moves: P[] = [[0, 0]]; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) moves.push([i * side, (j + i * DROP) * side]);
  for (let turn = 0; turn < 4; turn++) for (const one of [...out].reverse()) {
    const ends = new Set(out.flatMap(q => q === one ? [] : q.p.map(p => `${r3(p[0])},${r3(p[1])}`))), held = ([dx, dy]: P) => one.p.reduce((n, p, i) => { const q = one.p[(i + 1) % one.p.length], on = ([x, y]: P) => ends.has(`${r3(x + dx)},${r3(y + dy)}`); return on(p) && on(q) ? n + far(p, q) : n; }, 0);
    let best = moves[0], most = held(best) + 0.2; for (const m of moves.slice(1)) { const h = held(m); if (h > most) { most = h; best = m; } } if (best !== moves[0]) one.p = one.p.map(([x, y]): P => [r3(x + best[0]), r3(y + best[1])]);
  }
  return out;
}
