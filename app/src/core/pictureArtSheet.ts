// The drawing board of the pictures in stone (pictureArt.ts). A picture is painted on a fine grid, each cell belonging to one piece, so pieces can never
// overlap or leave a gap whatever is painted over what. Then it is looked at as a cutter would: every part narrower than a piece may be goes to its
// neighbors, and the lines between the pieces are drawn smooth, once for the two pieces that share them.
//
// Inches, y down, 0, 0 in the middle, as in any inlay design.
import { areaOf, type P, type Piece } from './geoArt.ts';

/** A number from 0 to 1 that looks like chance and is the same each time. */
export const hash = (a: number, b = 0, c = 0): number => { let t = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177) | 0; t = Math.imul(t ^ t >>> 13, 1274126177); t = Math.imul(t ^ t >>> 15, 2246822519); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** The stone at a place in a row of stones that runs from dark to light or the like: 1.4 is mostly the second. */
export const tone = (stones: string[], at: number): string => stones[clamp(Math.round(at), 0, stones.length - 1)];

/** A soft curve through points. */
export function curve(through: P[], closed = false, per = 10): P[] {
  const n = through.length, at = (i: number) => closed ? through[(i + n) % n] : through[clamp(i, 0, n - 1)], out: P[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < per; k++) { const t = k / per, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([f(0), f(1)]); }
  }
  return closed ? out : [...out, through[n - 1]];
}
/** A band along a curve; `wide` gives its width from its start (0) to its end (1). */
export function ribbon(line: P[], wide: (t: number) => number): P[] {
  const left: P[] = [], right: P[] = [];
  line.forEach(([x, y], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = wide(i / (line.length - 1)) / 2, nx = -(b[1] - a[1]) / l * r, ny = (b[0] - a[0]) / l * r; left.push([x + nx, y + ny]); right.push([x - nx, y - ny]); });
  return [...left, ...right.reverse()];
}
/** A feather or a leaf from its root to its tip: broadest at `belly`, bent sideways by `bend` of its length. */
export function blade([x0, y0]: P, [x1, y1]: P, wide: number, bend = 0, belly = 0.6, blunt = 0.3): P[] {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend, my = (y0 + y1) / 2 + (x1 - x0) * bend, line = Array.from({ length: 15 }, (_, i): P => { const t = i / 14, u = 1 - t; return [u * u * x0 + 2 * u * t * mx + t * t * x1, u * u * y0 + 2 * u * t * my + t * t * y1]; });
  return ribbon(line, t => wide * (t < belly ? lerp(0.5, 1, Math.sin(t / belly * Math.PI / 2)) : Math.max(t > 0.99 ? blunt * 0.6 : blunt, Math.sqrt(1 - ((t - belly) / (1 - belly)) ** 2))));
}
/** How much bigger the pieces of a bigger picture are: it is seen from further off. They grow slower than it does, so that it gains detail too. */
export const unit = (w: number, h: number) => clamp((Math.sqrt(w * h) / 48) ** (w * h > 48 ** 2 ? 0.55 : 1), 0.8, 1.8);
/** Flow without friction past round stones: `row` tells the streamlines apart, and `along` crosses them at right angles everywhere. */
export type Post = { x: number; y: number; r: number };
export const past = (posts: Post[]) => (x: number, y: number) => { let a = x, b = y; for (const p of posts) { const X = x - p.x, Y = y - p.y, d = Math.max(X * X + Y * Y, p.r * p.r * 0.5); a += p.r * p.r * X / d; b -= p.r * p.r * Y / d; } return [a, b]; };

/** Makes even bands uneven: each swells and narrows on its way, a little out of step with the next. */
export const drift = (row: number, along: number) => row + 0.2 * Math.sin(row * 2.6 + along * 2.1) + 0.12 * Math.sin(row * 1.3 - along * 1.3 + 2);

/** Whole numbers are joints in both. */
type Cell = { row: number; along: number };
/** No piece at the rim is less deep than this, in inches: a strip along an edge is the first to break. */
const RIM = 0.72;
export class Sheet {
  readonly w: number; readonly h: number; readonly nx: number; readonly ny: number; readonly cx: number; readonly cy: number;
  /** The piece each cell belongs to; -1 for none yet. */
  lab: Int32Array; stones: string[] = [];
  constructor(w: number, h: number) {
    const c = Math.max(0.1, 0.105 * unit(w, h));
    this.w = w; this.h = h; this.nx = Math.round(w / c); this.ny = Math.round(h / c); this.cx = w / this.nx; this.cy = h / this.ny; this.lab = new Int32Array(this.nx * this.ny).fill(-1);
  }
  x = (i: number) => -this.w / 2 + (i + 0.5) * this.cx;
  y = (j: number) => -this.h / 2 + (j + 0.5) * this.cy;
  add(stone: string): number { return this.stones.push(stone) - 1; }
  /** Every cell in a shape, by the even and odd rule. */
  over(ring: P[], put: (i: number, x: number, y: number) => void): void {
    const ys = ring.map(p => p[1]), j0 = Math.max(0, Math.floor((Math.min(...ys) + this.h / 2) / this.cy - 0.5)), j1 = Math.min(this.ny - 1, Math.ceil((Math.max(...ys) + this.h / 2) / this.cy));
    for (let j = j0; j <= j1; j++) {
      const y = this.y(j) + 1e-7, cross: number[] = [];
      ring.forEach(([ax, ay], k) => { const [bx, by] = ring[(k + 1) % ring.length]; if (ay > y !== by > y) cross.push(ax + (bx - ax) * (y - ay) / (by - ay)); });
      cross.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cross.length; k += 2) for (let i = Math.max(0, Math.ceil((cross[k] + this.w / 2) / this.cx - 0.5)); i < this.nx && this.x(i) < cross[k + 1]; i++) put(j * this.nx + i, this.x(i), y);
    }
  }
  /** One piece. */
  piece(stone: string, ring: P[]): void { const n = this.add(stone); this.over(ring, i => { this.lab[i] = n; }); }
  /** Pieces in rows. `cell` says which row a place is in and how far along it (null: not here), `stone` what stone a piece gets by where its middle is. */
  rows(cell: (x: number, y: number) => Cell | null, stone: (x: number, y: number, row: number, k: number) => string, ring?: P[], stagger = 1, /** How far the joints across a row lean, in parts of a piece: water has no square ends. */ slant = 0): void {
    const keys = new Map<string, { n: number; x: number; y: number; row: number; k: number; cells: number[] }>();
    const put = (i: number, x: number, y: number) => {
      const c = cell(x, y); if (!c) return;
      // Every row begins somewhere else, and no joint stands exactly where the rule puts it.
      const row = Math.floor(c.row), t = c.along + (row % 2 ? 0.5 : 0) * stagger + 0.16 * stagger * hash(row, 7) + slant * (c.row - row - 0.5), j = Math.floor(t), k = t - j < 0.36 * stagger * hash(row, j, 3) ? j - 1 : j, key = `${row},${k}`;
      let one = keys.get(key); if (!one) keys.set(key, one = { n: 0, x: 0, y: 0, row, k, cells: [] });
      one.n++; one.x += x; one.y += y; one.cells.push(i);
    };
    if (ring) this.over(ring, put); else for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) put(j * this.nx + i, this.x(i), this.y(j));
    for (const o of keys.values()) { const n = this.add(stone(o.x / o.n, o.y / o.n, o.row, o.k)); for (const i of o.cells) this.lab[i] = n; }
  }
  /** Rounded cells round given points, as pebbles laid close. Each point with its size, and the way and the amount it is stretched. */
  pebbles(at: { x: number; y: number; r: number; turn: number; long: number; s: string }[], inside: (x: number, y: number) => boolean): void {
    const ids = at.map(p => this.add(p.s)), reach = 3.2 * Math.max(...at.map(p => p.r)), G = reach, grid = new Map<string, number[]>();
    at.forEach((p, k) => { const key = `${Math.floor(p.x / G)},${Math.floor(p.y / G)}`; grid.set(key, [...grid.get(key) ?? [], k]); });
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.x(i), y = this.y(j); if (!inside(x, y)) continue;
      let best = -1, least = Infinity; const gx = Math.floor(x / G), gy = Math.floor(y / G);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get(`${gx + a},${gy + b}`) ?? []) { const p = at[k], c = Math.cos(p.turn), s = Math.sin(p.turn), u = ((x - p.x) * c + (y - p.y) * s) / p.long, v = (y - p.y) * c - (x - p.x) * s, d = Math.hypot(u, v) / p.r; if (d < least) { least = d; best = k; } }
      if (best >= 0) this.lab[j * this.nx + i] = ids[best];
    }
  }

  /** Numbers every connected part of its own; parts of one label that do not touch are different pieces. */
  private split(lab: Int32Array): { lab: Int32Array; of: number[]; size: number[] } {
    const { nx, ny } = this, out = new Int32Array(lab.length).fill(-1), of: number[] = [], size: number[] = [], stack = new Int32Array(lab.length);
    for (let s = 0; s < lab.length; s++) {
      if (lab[s] < 0 || out[s] >= 0) continue;
      const n = of.push(lab[s]) - 1, l = lab[s]; let top = 0, count = 0; stack[top++] = s; out[s] = n;
      while (top) {
        const p = stack[--top], i = p % nx, last = nx * (ny - 1); count++;
        if (i && lab[p - 1] === l && out[p - 1] < 0) { out[p - 1] = n; stack[top++] = p - 1; } if (i < nx - 1 && lab[p + 1] === l && out[p + 1] < 0) { out[p + 1] = n; stack[top++] = p + 1; }
        if (p >= nx && lab[p - nx] === l && out[p - nx] < 0) { out[p - nx] = n; stack[top++] = p - nx; } if (p < last && lab[p + nx] === l && out[p + nx] < 0) { out[p + nx] = n; stack[top++] = p + nx; }
      }
      size.push(count);
    }
    return { lab: out, of, size };
  }
  /** For every cell the nearest marked cell, as steps to it (8SSED: two sweeps, near enough to exact). */
  private nearest(marked: Uint8Array): { dx: Int16Array; dy: Int16Array } {
    const { nx, ny } = this, FAR = 8000, dx = new Int16Array(marked.length).fill(FAR), dy = new Int16Array(marked.length).fill(FAR);
    for (let i = 0; i < marked.length; i++) if (marked[i]) dx[i] = dy[i] = 0;
    // Written out, because this is asked of millions of cells a dozen times. Down the sheet (s = 1) and up again (-1): from the cell before in the row, the three of the row before, and back along the row.
    for (const s of [1, -1]) for (let j = s > 0 ? 0 : ny - 1; j >= 0 && j < ny; j += s) {
      const row = j * nx, over = j - s >= 0 && j - s < ny, before = row - s * nx, end = s > 0 ? nx : -1;
      for (let i = s > 0 ? 0 : nx - 1; i !== end; i += s) {
        const p = row + i; let X = dx[p], Y = dy[p], D = X * X + Y * Y; if (!D) continue; const back = i - s >= 0 && i - s < nx, on = i + s >= 0 && i + s < nx;
        if (back) { const q = p - s, x = dx[q] - s, y = dy[q], d = x * x + y * y; if (d < D) { X = x; Y = y; D = d; } }
        if (over) {
          { const q = before + i, x = dx[q], y = dy[q] - s, d = x * x + y * y; if (d < D) { X = x; Y = y; D = d; } }
          if (back) { const q = before + i - s, x = dx[q] - s, y = dy[q] - s, d = x * x + y * y; if (d < D) { X = x; Y = y; D = d; } }
          if (on) { const q = before + i + s, x = dx[q] + s, y = dy[q] - s, d = x * x + y * y; if (d < D) { X = x; Y = y; D = d; } }
        }
        dx[p] = X; dy[p] = Y;
      }
      for (let i = s > 0 ? nx - 2 : 1; i >= 0 && i < nx; i -= s) { const p = row + i, X = dx[p], Y = dy[p], D = X * X + Y * Y; if (!D) continue; const x = dx[p + s] + s, y = dy[p + s]; if (x * x + y * y < D) { dx[p] = x; dy[p] = y; } }
    }
    return { dx, dy };
  }
  /** Takes every part narrower than `width` or smaller than `least` sq in from its piece and gives it to what lies beside it. */
  private clean(width: number, least: number): void {
    const { nx, ny } = this, r = width / 2 / Math.sqrt(this.cx * this.cy), few = least / this.cx / this.cy, deep = Math.ceil(RIM / Math.min(this.cx, this.cy) - r);
    for (let round = 0; round < 5; round++) {
      const { lab } = this, edge = new Uint8Array(lab.length);
      // Cells beside another piece or the rim: how deep a cell lies in its piece is how far it is from these.
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * nx + i, l = lab[p]; if (l < 0 || !i || !j || i === nx - 1 || j === ny - 1 || lab[p - 1] !== l || lab[p + 1] !== l || lab[p - nx] !== l || lab[p + nx] !== l) edge[p] = 1; }
      const { dx, dy } = this.nearest(edge), core = new Int32Array(lab.length).fill(-1);
      for (let p = 0; p < lab.length; p++) { const i = p % nx, j = (p - i) / nx; if (lab[p] >= 0 && Math.min(i, j, nx - 1 - i, ny - 1 - j) >= deep && Math.hypot(dx[p], dy[p]) + 0.5 >= r) core[p] = lab[p]; }
      // What is left of a piece without its narrow parts may be two pieces.
      const parts = this.split(core), keep = new Uint8Array(lab.length);
      for (let p = 0; p < lab.length; p++) if (parts.lab[p] >= 0) keep[p] = 1;
      const near = this.nearest(keep), next = new Int32Array(lab.length); for (let p = 0; p < lab.length; p++) next[p] = parts.lab[p + near.dy[p] * nx + near.dx[p]];
      const whole = this.split(next), stones = whole.of.map(n => this.stones[parts.of[n]]), big = new Uint8Array(lab.length); let small = 0;
      for (let p = 0; p < lab.length; p++) if (whole.size[whole.lab[p]] >= few) big[p] = 1; else small++;
      if (small) { const to = this.nearest(big); for (let p = 0; p < lab.length; p++) next[p] = whole.lab[p + to.dy[p] * nx + to.dx[p]]; }
      let moved = 0; if (round) for (let p = 0; p < lab.length; p++) if (stones[small ? next[p] : whole.lab[p]] !== this.stones[lab[p]]) moved++;
      this.lab = small ? next : whole.lab; this.stones = stones;
      if (round && !moved && !small) break;
    }
  }
  /** Gives crumbs that later steps cut loose to what lies beside them, and mends spots where a piece touches itself only at a corner: its outline would cross there. */
  private mend(least: number): void {
    const { nx, ny } = this, whole = this.split(this.lab), keep = new Uint8Array(whole.lab.length), few = least / this.cx / this.cy, stones = whole.of.map(n => this.stones[n]);
    for (let p = 0; p < keep.length; p++) if (whole.size[whole.lab[p]] >= few) keep[p] = 1;
    const to = this.nearest(keep), lab = whole.lab.map((_, p) => whole.lab[p + to.dy[p] * nx + to.dx[p]]);
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) { const p = j * nx + i, a = lab[p], b = lab[p + 1], c = lab[p + nx], d = lab[p + nx + 1]; if (a === d && a !== b && a !== c) lab[p + 1] = a; else if (b === c && b !== a && b !== d) lab[p + nx + 1] = b; }
    this.lab = lab; this.stones = stones;
  }
  /** Every joint that comes to the rim runs straight into it for its last bit, so none stops a hair before it and leaves a hole there. */
  private square(): void {
    const { nx, ny, lab } = this, m = Math.round(0.3 / Math.min(this.cx, this.cy)), into = (k: number, n: number) => clamp(k, m, n - 1 - m);
    this.lab = lab.map((_, p) => { const i = p % nx, j = (p - i) / nx; return lab[into(j, ny) * nx + into(i, nx)]; });
  }
  /** The pieces with their outlines. `width` is the least a piece may be across. */
  cut(width = 0.6, least = 0.55): Piece[] {
    this.clean(width, least); this.square(); this.mend(least);
    const { nx, ny, cx, cy } = this, V = nx + 1, whole = this.split(this.lab), lab = whole.lab, stones = whole.of.map(n => this.stones[n]), at = (i: number, j: number) => i < 0 || j < 0 || i >= nx || j >= ny ? -1 : lab[j * nx + i];
    // The corners of the cells that a joint runs through, with their neighbors along joints.
    const side = (i: number, j: number, d: number): [number, number] => d === 0 ? [at(i, j - 1), at(i, j)] : d === 1 ? [at(i, j), at(i - 1, j)] : d === 2 ? [at(i - 1, j), at(i - 1, j - 1)] : [at(i - 1, j - 1), at(i, j - 1)]; // left and right of the step
    const ways = new Uint8Array(V * (ny + 1)), X = new Float64Array(ways.length), Y = new Float64Array(ways.length), active: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j * V + i, l = lab[j * nx + i]; X[v] = i * cx; Y[v] = j * cy; if (i && j && i < nx && j < ny && lab[j * nx + i - 1] === l && lab[(j - 1) * nx + i] === l && lab[(j - 1) * nx + i - 1] === l) continue; for (let d = 0; d < 4; d++) { const [a, b] = side(i, j, d); if (a !== b) ways[v] |= 1 << d; } if (ways[v]) active.push(v); }
    const to = [1, V, -1, -V], bits = (v: number) => [0, 1, 2, 3].filter(d => ways[v] >> d & 1), rim = (v: number) => { const i = v % V, j = (v - i) / V; return [i === 0 || i === nx, j === 0 || j === ny]; };
    // Lines from node to node, a node being where three pieces or a piece and the rim meet.
    const node = (v: number) => { const n = bits(v).length, [a, b] = rim(v); return n > 2 || a && b; }, lines: { v: number[]; left: number; right: number }[] = [], seen = new Set<number>();
    const walk = (v: number, d: number) => { const [left, right] = side(v % V, Math.floor(v / V), d), path = [v]; let p = v, e = d; for (;;) { seen.add(p * 4 + e); const q = p + to[e]; seen.add(q * 4 + (e + 2) % 4); path.push(q); p = q; if (node(p) || p === v) break; e = bits(p).find(x => x !== (e + 2) % 4)!; } lines.push({ v: path, left, right }); };
    for (const v of active) if (node(v)) for (const d of bits(v)) if (!seen.has(v * 4 + d)) walk(v, d);
    for (const v of active) for (const d of bits(v)) if (!seen.has(v * 4 + d)) walk(v, d);
    // What each corner is pulled towards: its two neighbors along the line. Where a line ends against another, only that other one goes on, and it stays straight.
    const pull = new Map<number, number[]>(), ends = new Map<number, { q: number; far: number }[]>();
    for (const { v } of lines) { for (let k = 1; k + 1 < v.length; k++) pull.set(v[k], [v[k - 1], v[k + 1]]); const far = Math.min(v.length - 1, 7); for (const [n, q, f] of [[v[0], v[1], v[far]], [v.at(-1)!, v.at(-2)!, v[v.length - 1 - far]]]) if (node(n)) ends.set(n, [...ends.get(n) ?? [], { q, far: f }]); else pull.set(n, [v[1], v.at(-2)!]); }
    for (const [n, e] of ends) {
      let best: number[] = [], least = Infinity;
      for (let a = 0; a < e.length; a++) for (let b = a + 1; b < e.length; b++) { const u = [X[e[a].far] - X[n], Y[e[a].far] - Y[n]], w = [X[e[b].far] - X[n], Y[e[b].far] - Y[n]], c = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) || 1); if (c < least) { least = c; best = [e[a].q, e[b].q]; } }
      pull.set(n, e.length === 3 && least < -0.75 ? best : e.map(x => x.q));
    }
    // Smoothed and then swelled by as much, again and again: the steps of the grid go and round things keep their size.
    const all = [...pull].map(([v, q]) => ({ v, q, r: rim(v) })).filter(o => !(o.r[0] && o.r[1])), NX = new Float64Array(all.length), NY = new Float64Array(all.length);
    const own = Int32Array.from(all, o => o.v), from = new Int32Array(all.length + 1), fixed = Uint8Array.from(all, o => (o.r[0] ? 1 : 0) + (o.r[1] ? 2 : 0)); all.forEach((o, n) => { from[n + 1] = from[n] + o.q.length; }); const next = Int32Array.from(all.flatMap(o => o.q));
    for (let k = 0; k < 28; k++) {
      const f = k % 2 ? -0.52 : 0.5;
      for (let n = 0; n < own.length; n++) { const v = own[n], a = from[n], b = from[n + 1]; let x = 0, y = 0; for (let o = a; o < b; o++) { x += X[next[o]]; y += Y[next[o]]; } NX[n] = fixed[n] & 1 ? X[v] : X[v] + f * (x / (b - a) - X[v]); NY[n] = fixed[n] & 2 ? Y[v] : Y[v] + f * (y / (b - a) - Y[v]); }
      for (let n = 0; n < own.length; n++) { X[own[n]] = NX[n]; Y[own[n]] = NY[n]; }
    }
    const point = (v: number): P => [X[v] - this.w / 2, Y[v] - this.h / 2], TOL = 0.012;
    const thin = (v: number[]): number[] => { // Douglas and Peucker: only the points a line needs
      const keep = new Uint8Array(v.length); keep[0] = keep[v.length - 1] = 1; const go: [number, number][] = [[0, v.length - 1]];
      if (v[0] === v.at(-1)) { const m = v.length >> 1; keep[m] = 1; go.splice(0, 1, [0, m], [m, v.length - 1]); }
      while (go.length) { const [a, b] = go.pop()!, [ax, ay] = point(v[a]), [bx, by] = point(v[b]), l = Math.hypot(bx - ax, by - ay) || 1; let far = TOL, m = -1; for (let k = a + 1; k < b; k++) { const [x, y] = point(v[k]), d = Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l; if (d > far) { far = d; m = k; } } if (m > 0) { keep[m] = 1; go.push([a, m], [m, b]); } }
      return v.filter((_, k) => keep[k]);
    };
    const starts = stones.map(() => new Map<number, number[][]>()), add = (l: number, v: number[]) => { if (l >= 0) starts[l].set(v[0], [...starts[l].get(v[0]) ?? [], v]); };
    for (const { v, left, right } of lines) { const t = thin(v); add(right, t); add(left, [...t].reverse()); }
    const out = stones.map((s, l): Piece & { a: number } => {
      let best: P[] = [];
      while (starts[l].size) { const first = starts[l].keys().next().value!, ring: P[] = []; let n = first; do { const list = starts[l].get(n)!, v = list.pop()!; if (!list.length) starts[l].delete(n); ring.push(...v.slice(0, -1).map(point)); n = v.at(-1)!; } while (n !== first && starts[l].has(n)); if (!best.length || areaOf(ring) > areaOf(best)) best = ring; }
      return { s, p: best, a: areaOf(best) };
    });
    // A piece that lies in another one, as an eye does, comes after it and so lies on top.
    return out.sort((a, b) => b.a - a.a).map(({ s, p }) => ({ s, p }));
  }
}
