// Opus sectile in the manner of a scrolling vine on a stone ground: open flowers of one ring of broad petals (vineFlowers.ts), a vine of steady width that ends in buds or
// curls, leaves that stand on it, and the pinwheel flower of the borders, and a ground of large pieces. Its seams are few and curved and run from a tip or a curl to what lies nearest, so that they hardly
// show. Drawn by rule for any size; every number gives another drawing. The drawings are ours. Where things go is worked out in vineArtBoard.ts.
import { design, type P, type Piece } from './geoArt.ts';
import { ENGINE_SLACK, narrowParts } from './inlay.ts';
import { cutEach } from './tight.ts';
import { area, bounds, offset, subtract, type Poly } from './geometry.ts';
import { art, type PictureArt } from './pictureArt.ts';
import { hash, lerp, ribbon, Sheet, unit } from './pictureArtSheet.ts';
import { fair } from './vineFair.ts';
import { leafLine, leafWide, plan, type Flower, type Style, type Vine } from './vineArtBoard.ts';
import { wildFlower, type Wild } from './vineFlowers.ts';

const RAD = Math.PI / 180;
/** Nothing at the rim is less deep than this, in inches. */
const RIM = 0.6;
/** Least width of a piece (in): the shop's 1/4 in and a hair, and more where everything is drawn larger. */
const least = (u: number) => 0.26 * Math.min(1.35, Math.max(1, u));
/** Steps to the cells round one, the nearest first. */
const ROUND = Int8Array.from(Array.from({ length: 625 }, (_, k): P => [k % 25 - 12, Math.floor(k / 25) - 12]).filter(([a, b]) => a * a + b * b <= 144 && (a || b)).sort(([a, b], [c, d]) => a * a + b * b - c * c - d * d || b - d || a - c).flat());
/** The same painting board with finer cells, so that petals keep their points. */
class Fine extends Sheet {
  constructor(w: number, h: number, cell: number) {
    super(w, h);
    const nx = Math.round(w / cell), ny = Math.round(h / cell);
    Object.assign(this, { nx, ny, cx: w / nx, cy: h / ny, lab: new Int32Array(nx * ny).fill(-1), clean: (width: number, least: number) => this.sweep(width, least), square: () => this.meet(), nearest: (m: Uint8Array) => this.close(m) });
  }
  /** For every cell the nearest marked one, as steps to it. Most are marked, and the others have one close by, so each looks round itself; only a sheet where one finds none within twelve cells is swept as a whole. */
  private close(marked: Uint8Array): { dx: Int16Array; dy: Int16Array } {
    const { nx, ny } = this, dx = new Int16Array(marked.length), dy = new Int16Array(marked.length), n = ROUND.length;
    for (let p = 0, j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) {
      if (marked[p]) continue; let k = 0;
      for (; k < n; k += 2) { const a = i + ROUND[k], b = j + ROUND[k + 1]; if (a >= 0 && b >= 0 && a < nx && b < ny && marked[b * nx + a]) { dx[p] = ROUND[k]; dy[p] = ROUND[k + 1]; break; } }
      if (k >= n) return (Sheet.prototype as unknown as { nearest(m: Uint8Array): { dx: Int16Array; dy: Int16Array } }).nearest.call(this, marked);
    }
    return { dx, dy };
  }
  /** As `clean` of the board, but a vine that comes to the rim at a slant keeps its slant: only what is less than half an inch deep there goes to its neighbors. */
  private sweep(width: number, least: number): void {
    const { nx, ny } = this, tools = this as unknown as { nearest(m: Uint8Array): { dx: Int16Array; dy: Int16Array }; split(l: Int32Array): { lab: Int32Array; of: number[]; size: number[] } }, r = width / 2 / Math.sqrt(this.cx * this.cy), few = least / this.cx / this.cy, deep = Math.ceil(RIM / Math.min(this.cx, this.cy));
    for (let round = 0; round < 4; round++) {
      const { lab } = this, edge = new Uint8Array(lab.length);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * nx + i, l = lab[p]; if (i && lab[p - 1] !== l || i < nx - 1 && lab[p + 1] !== l || j && lab[p - nx] !== l || j < ny - 1 && lab[p + nx] !== l) edge[p] = 1; }
      // What is left of each piece once so much is taken off all round.
      const core = lab.slice(), lim = Math.max(0, r - 0.5) ** 2 - 1e-6, off: P[] = []; for (let b = -8; b < 9; b++) for (let a = -8; a < 9; a++) if (a * a + b * b < lim || !a && !b) off.push([a, b]);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (edge[j * nx + i]) for (const [a, b] of off) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < nx && J < ny) core[J * nx + I] = -1; }
      const parts = tools.split(core), depth = new Int32Array(parts.of.length), keep = new Uint8Array(lab.length);
      for (let p = 0; p < lab.length; p++) if (parts.lab[p] >= 0) { const i = p % nx, j = (p - i) / nx; depth[parts.lab[p]] = Math.max(depth[parts.lab[p]], Math.min(i, j, nx - 1 - i, ny - 1 - j)); }
      for (let p = 0; p < lab.length; p++) if (parts.lab[p] >= 0 && depth[parts.lab[p]] >= deep) keep[p] = 1;
      const near = tools.nearest(keep), next = new Int32Array(lab.length); for (let p = 0; p < lab.length; p++) next[p] = parts.lab[p + near.dy[p] * nx + near.dx[p]];
      const whole = tools.split(next), stones = whole.of.map(n => this.stones[parts.of[n]]), big = new Uint8Array(lab.length); let small = 0;
      for (let p = 0; p < lab.length; p++) if (whole.size[whole.lab[p]] >= few) big[p] = 1; else small++;
      if (small) { const to = tools.nearest(big); for (let p = 0; p < lab.length; p++) next[p] = whole.lab[p + to.dy[p] * nx + to.dx[p]]; }
      this.lab = small ? next : whole.lab; this.stones = stones; if ((round || this.healed) && !small) break;
    }
  }
  /** Gives each of these places to one piece, the one that has most of what lies round it (or the next, and more of the place, at a further `turn`), and draws the outlines again. Vine counts for more, being narrow: it must not be broken. */
  heal(at: Crumb[], u: number, vine: string, turn = 0): Piece[] {
    const size = new Map<number, number>(); if (at.some(o => o.whole)) for (const l of this.lab) size.set(l, (size.get(l) ?? 0) + 1);
    for (const { x, y, whole } of at) {
      const near = new Map<number, number>(), look = (r: number, put: (i: number) => void) => { for (let b = -r; b <= r; b += this.cy) for (let a = -r; a <= r; a += this.cx) if (a * a + b * b <= r * r) { const i = this.cell(x + a, y + b); if (i >= 0) put(i); } }; let own = this.lab[Math.max(0, this.cell(x, y))];
      // Its middle may lie outside a bent crumb: the smallest piece there is meant.
      if (whole) look(0.35, i => { if (size.get(this.lab[i])! < size.get(own)!) own = this.lab[i]; });
      // A crumb goes to a piece that touches it, of its own stone where there is one: ground shut in between a petal and a vine is taken by one of them.
      if (whole) { const { nx } = this, touch = new Set<number>(); look(1.6, i => { if (this.lab[i] === own) for (const o of [i - 2, i + 2, i - 2 * nx, i + 2 * nx]) if (o >= 0 && o < this.lab.length) touch.add(this.lab[o]); }); touch.delete(own); look(0.9, i => { const l = this.lab[i]; if (touch.has(l)) near.set(l, (near.get(l) ?? 0) + (this.stones[l] === this.stones[own] ? 20 : 1)); }); }
      else look(0.6 * u, i => { const l = this.lab[i]; near.set(l, (near.get(l) ?? 0) + (this.stones[l] === vine ? 5 : 1)); });
      const first = [...near].sort((a, b) => b[1] - a[1]), [most] = first[turn >> 1 & 1] ?? first[0] ?? [-1]; if (most < 0) continue;
      if (whole) look(1.6, i => { if (this.lab[i] === own) this.lab[i] = most; }); else look(turn % 2 ? 0.45 : 0.3, i => { this.lab[i] = most; });
    }
    this.healed = true; return this.cut(least(u), 0.2);
  }
  /** Cut before: what is mended since then is little, and one look is enough. */
  private healed = false;
  /** Every joint runs straight into the rim for its last bit. */
  private meet(): void { const { nx, ny, lab } = this, m = Math.max(1, Math.round(0.1 / Math.min(this.cx, this.cy))), into = (k: number, n: number) => Math.min(n - 1 - m, Math.max(m, k)), out = lab.slice(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (i === m && j >= m && j < ny - m) i = Math.max(i, nx - m); if (i < nx) out[j * nx + i] = lab[into(j, ny) * nx + into(i, nx)]; } this.lab = out; }
  cell(x: number, y: number): number { const i = Math.floor((x + this.w / 2) / this.cx), j = Math.floor((y + this.h / 2) / this.cy); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i; }
}

/** Radius of the eye of a flower (in), as small as it can be cut and set. */
const EYE = 0.3;
/** Least radius of a twisted middle (in): its three blades are then still pieces one can hold. */
const LEAST_HEART = 0.74;
/** A petal as an ogive: how wide each half is, where it is widest (both as parts of its length), and how full its sides stay on their way to the point (1 is straight). Both sides run into one clean tip, so nothing thin stands out that could chip. */
type Petal = { half: number; at: number; full: number };
const PETALS = {
  /** Broad, drawn to a real point. */ pointed: { half: 0.33, at: 0.49, full: 1.75 },
  /** Broader still, for the borders. */ round: { half: 0.35, at: 0.5, full: 1.85 },
  /** Broad and full, its point drawn in more softly. */ cupped: { half: 0.345, at: 0.5, full: 1.85 },
  /** Slimmer, so that the points stand free, like clematis. */ slender: { half: 0.3, at: 0.48, full: 1.65 },
  /** For the second ring. */ almond: { half: 0.32, at: 0.52, full: 1.8 },
} satisfies Record<string, Petal>;
/** How far the tip of a petal reaches, as a part of the radius of the flower. */
const TIP = 1.08;
export type Bloom = { petals: number; shape: keyof typeof PETALS; /** Second ring: its length as a part of the first, and how many. */ inner: number; /** Pieces of the twisted middle, and its size. */ heart: number; middle: number; /** How far petals lean round (degrees at the tip). */ lean: number; /** How much the petals of one flower differ from each other: 0 hardly, 1 plainly. */ unlike?: number };

const petal = (f: Flower, long: number, turn: number, { half, at, full }: Petal, wide: number, lean: number): P[] => {
  const n = 28, side = (a: number) => a < at ? 0.05 + (half * wide - 0.05) * Math.sin(Math.PI / 2 * a / at) ** 1.15 : half * wide * (1 - ((a - at) / (1 - at)) ** full);
  const line = Array.from({ length: n + 1 }, (_, i): P => [i / n, side(i / n)]);
  return [...line.map(([a, b]): P => [a, -b]), ...line.slice(0, -1).reverse()].map(([a, b]): P => { const t = turn * RAD + lean * RAD * a * a, x = a * long * TIP, y = b * long; return [f.x + x * Math.cos(t) - y * Math.sin(t), f.y + x * Math.sin(t) + y * Math.cos(t)]; });
};
/** A ring of petals, each lying over the one before it all the way round; or, with `mid`, meeting in one curved seam halfway between them, where the points of the ring above come to lie. */
function ring(g: Fine, stone: string, outlines: P[][], mid?: (x: number, y: number) => number): void {
  const n = outlines.length, ids = outlines.map(() => g.add(stone)), hit = new Map<number, number[]>();
  outlines.forEach((o, k) => g.over(o, i => { const h = hit.get(i); if (h) h.push(k); else hit.set(i, [k]); }));
  if (mid) for (const i of hit.keys()) { const a = i % g.nx; g.lab[i] = ids[mid((a + 0.5) * g.cx - g.w / 2, ((i - a) / g.nx + 0.5) * g.cy - g.h / 2)]; }
  else for (const [i, ks] of hit) g.lab[i] = ids[ks.find(k => !ks.includes((k + 1) % n)) ?? ks[0]];
}
function bloom(g: Fine, f: Flower, b: Bloom, stone: string): void {
  const n = b.petals, step = 360 / n, wide = (Math.tan(Math.PI / n) / Math.tan(Math.PI / 6)) ** 0.7;
  // No two petals are quite alike: a little longer or shorter, a little out of step.
  const own = (k: number, j: number) => hash(Math.round(f.x * 97), Math.round(f.y * 97), k * 7 + j) - 0.5;
  const by = b.unlike ?? 0, seam = (k: number) => 9 * by * own((k + n) % n, 5), outer = Array.from({ length: n }, (_, k) => petal(f, f.r * (0.98 + (0.05 + 0.13 * by) * own(k, 1)), f.turn + k * step + (4 + 5 * by) * own(k, 2), PETALS[b.shape], wide * (1 + 0.16 * by * own(k, 4)), b.lean * (1 + 1.1 * by * own(k, 6))));
  // Where petals differ, the seam between two of them does not stand halfway either.
  ring(g, stone, outer, (x, y) => { const d = Math.hypot(x - f.x, y - f.y) / f.r / TIP, a = (Math.atan2(y - f.y, x - f.x) / RAD - f.turn - b.lean * d * d) / step, k = Math.floor(a); return ((a - k >= 0.5 + seam(k) / step ? k + 1 : k) % n + n) % n; });
  ring(g, stone, Array.from({ length: n }, (_, k) => petal(f, f.r * b.inner * (1 + (0.03 + 0.13 * by) * own(k, 3)), f.turn + (k + 0.5) * step + b.lean * (b.inner ** 2 - 1.3) + 7 * by * own(k, 7), PETALS.almond, wide * (1 + 0.1 * by * own(k, 8)), b.lean * 1.3)));
  heart(g, f, Math.max(LEAST_HEART, f.r * b.middle), f.r < 3.4 ? b.heart : b.heart + 1, stone);
}
/** The twisted middle: blades that all sweep round the same way, each tip over a seam between two petals. Three or four meet in one point; the points of more could not be cut there, so they end at a small round eye. */
function heart(g: Fine, f: Flower, r: number, n: number, stone: string): void {
  const eye = n > 4 ? Math.max(EYE, r * 0.3) : 0, sweep = n > 4 ? 40 : 78, ids = Array.from({ length: n }, () => g.add(stone)), middle = eye ? g.add(stone) : -1;
  g.over(Array.from({ length: 40 }, (_, i): P => [f.x + r * 1.2 * Math.cos(i * Math.PI / 20), f.y + r * 1.2 * Math.sin(i * Math.PI / 20)]), (i, x, y) => {
    const d = Math.hypot(x - f.x, y - f.y); if (d < eye) { g.lab[i] = middle; return; }
    const out = (d - eye) / (r - eye), t = (((Math.atan2(y - f.y, x - f.x) / RAD - f.turn + sweep * (1 - out)) / 360 * n + 0.37) % n + n) % n, k = Math.floor(t);
    // Each blade swells to its tip on the leading side and falls away behind it.
    if (out < 0.84 + 0.2 * Math.sin(Math.PI * (t - k))) g.lab[i] = ids[k];
  });
}

/** One flower by itself, its pieces fitted to each other without a gap, for a border. */
export function flowerPieces(f: Flower, b: Bloom, stone: string): Piece[] {
  const side = f.r * 2.7, g = new Fine(side, side, 0.05); g.lab.fill(g.add('')); bloom(g, { ...f, x: 0, y: 0 }, b, stone);
  return g.cut(least(1), 0.2).filter(o => o.s === stone).map(({ s, p }) => ({ s, p: p.map(([x, y]): P => [x + f.x, y + f.y]) }));
}

/** Seams of the ground: what is in it is tied to the rim, so that no piece rings round another, and what is still too large is parted where it is narrow. */
function seams(g: Fine, u: number, anchors: { p: P; a: number; /** Tips come first. */ dear: number; /** Tip of a leaf: one seam at most. */ leaf?: boolean }[], most: number, /** Pieces up to this one are leaves; seams keep off them. */ leaves: number): { wall: Uint8Array; /** Number of the piece of ground a cell belongs to, or -1. */ room: Int32Array } {
  const { nx, ny, lab } = g, wall = new Uint8Array(lab.length), taken = (i: number) => lab[i] >= 0 || wall[i] === 1, c = Math.min(g.cx, g.cy);
  type Ray = { /** Worked out when it is asked for: few are. */ line: P[]; mid: P; long: number; cost: number; from: number; to: number };
  /** From a point into the open until something is met. -2 is the rim. */
  const shoot = (p: P, a: number, reach: number, /** Another seam will do, where a piece would else be too long for the shop. */ onto = false): { end: P; at: number; long: number } | null => {
    let out = false; for (let d = c; d < reach; d += c * 0.8) { const q: P = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d], i = g.cell(...q); if (i < 0) return out ? { end: q, at: -2, long: d } : null; if (taken(i)) { if (out) return wall[i] && !onto ? null : { end: q, at: i, long: d }; if (d > 0.45 * u) return null; } else out = true; } return null;
  };
  const bent = (p: P, q: P, by: number): P[] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(4, Math.ceil(l / c / 0.5)), m: P = [(p[0] + q[0]) / 2 - (q[1] - p[1]) * by * 2, (p[1] + q[1]) / 2 + (q[0] - p[0]) * by * 2]; return Array.from({ length: n + 1 }, (_, i): P => { const t = i / n, v = 1 - t; return [v * v * p[0] + 2 * v * t * m[0] + t * t * q[0], v * v * p[1] + 2 * v * t * m[1] + t * t * q[1]]; }); };
  /** Whether such a line keeps off everything but its two ends. Asked before it is made, because most of those that are tried never become one. */
  const freeBent = (p: P, q: P, by: number, off: number): boolean => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(4, Math.ceil(l / c / 0.5)), mx = (p[0] + q[0]) / 2 - (q[1] - p[1]) * by * 2, my = (p[1] + q[1]) / 2 + (q[0] - p[0]) * by * 2, X = g.w / 2 - 0.8 * u, Y = g.h / 2 - 0.8 * u;
    // In long steps first: most of those that are not free show it there.
    for (const stride of [7, 1]) for (let i = 1; i < n; i += stride) {
      const t = i / n, v = 1 - t, d = Math.min(i, n - i) / n * l; if (d < 0.35 * u) continue;
      const x = v * v * p[0] + 2 * v * t * mx + t * t * q[0], y = v * v * p[1] + 2 * v * t * my + t * t * q[1], a = v * (mx - p[0]) + t * (q[0] - mx), b = v * (my - p[1]) + t * (q[1] - my), r = Math.min(off * u, d * 0.55) / (Math.sqrt(a * a + b * b) || 1);
      for (let k = -1; k < 2; k++) { const z = g.cell(x - b * r * k, y + a * r * k); if (z < 0 ? k === 0 : taken(z)) return false; }
      if ((Math.abs(x) > X || Math.abs(y) > Y) && Math.min(g.w / 2 - Math.abs(x), g.h / 2 - Math.abs(y)) < Math.min(0.8 * u, d * 0.6)) return false;
    }
    return true;
  };
  // Asked for again and again, but another answer only comes when a seam was laid within reach.
  const known = new Map<string, Map<typeof anchors[number], Ray[]>>(), forget = (line: P[]) => { for (const [k, at] of known) { const r = Number(k.split(' ')[0]) * 1.2 + 2 * u; for (const o of at.keys()) if (line.some(q => Math.hypot(q[0] - o.p[0], q[1] - o.p[1]) < r)) at.delete(o); } };
  const used = new Set<typeof anchors[number]>(), rays = (o: typeof anchors[number], open: number, reach: number, off = 0.42): Ray[] => { if (used.has(o) && off > 0.3) return []; const k = `${reach} ${open} ${off}`; let at = known.get(k); if (!at) known.set(k, at = new Map()); let out = at.get(o); if (!out) at.set(o, out = shine(o, open, reach, off)); return out; };
  const shine = (o: typeof anchors[number], open: number, reach: number, off: number): Ray[] => {
    const out: Ray[] = [], from = g.cell(...o.p); if (from < 0) return out;
    for (let d = -open; d <= open; d += 9) {
      const hit = shoot(o.p, o.a + d * RAD, reach, off < 0.3); if (!hit || hit.long < 0.5 * u) continue;
      // Not into the last inch before the rim, nor into a corner of it: a crumb would be left there.
      const gaps = [g.w / 2 - Math.abs(hit.end[0]), g.h / 2 - Math.abs(hit.end[1])]; if (hit.at === -2 ? Math.max(...gaps) < 1.3 * u : Math.min(...gaps) < 0.9 * u) continue;
      for (const by of off < 0.3 ? [-0.13, 0.13, 0, 0.24, -0.24, 0.33, -0.33] : d >= 0 ? [-0.13, 0.13, 0] : [0.13, -0.13, 0]) if (freeBent(o.p, hit.end, by, off)) { { const p = o.p, q = hit.end; let line: P[] | null = null; out.push({ get line() { return line ??= bent(p, q, by); }, mid: [(p[0] + q[0]) / 2 - (q[1] - p[1]) * by, (p[1] + q[1]) / 2 + (q[0] - p[0]) * by], long: hit.long, cost: hit.long * (1 + Math.abs(d) / 110) + (hit.at === -2 ? 1.2 * u : lab[hit.at] >= 0 && lab[hit.at] < leaves ? 6 * u : 0) + (1 - o.dear) * 1.6 * u, from, to: hit.at }); break; } }
    }
    return out.sort((a, b) => a.cost - b.cost);
  };
  // What hangs together: numbers of joined things, and which of them are tied to the rim (0).
  const tie = new Int32Array(lab.length).fill(-1), up: number[] = [0], root = (n: number): number => { while (up[n] !== n) n = up[n] = up[up[n]]; return n; }, join = (a: number, b: number) => { up[Math.max(root(a), root(b))] = Math.min(root(a), root(b)); };
  for (let s = 0; s < lab.length; s++) if (lab[s] >= 0 && tie[s] < 0) { const n = up.push(up.length) - 1, stack = [s]; tie[s] = n; while (stack.length) { const p = stack.pop()!, i = p % nx, j = (p - i) / nx; if (!i || !j || i === nx - 1 || j === ny - 1) join(n, 0); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = i + a, J = j + b, q = J * nx + I; if (I >= 0 && J >= 0 && I < nx && J < ny && lab[q] >= 0 && tie[q] < 0) { tie[q] = n; stack.push(q); } } } }
  const near = (i: number): number => { if (i < 0) return 0; if (tie[i] >= 0) return tie[i]; const x = i % nx, y = (i - x) / nx; for (let r = 1; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const I = x + a, J = y + b; if (I >= 0 && J >= 0 && I < nx && J < ny && tie[J * nx + I] >= 0) return tie[J * nx + I]; } return 0; };
  const laid: Ray[] = [], lay = (r: Ray) => { laid.push(r); forget(r.line); for (const o of anchors) if (o.leaf && g.cell(...o.p) === r.from) used.add(o); const n = r.line.length - 1, on = ([x, y]: P, [a, b]: P): P[] => { const l = Math.hypot(x - a, y - b) || 1; return [1, 2, 3, 4, 5].map((k): P => [x + (x - a) / l * k * 0.6 * c, y + (y - b) / l * k * 0.6 * c]); }; // a little past both ends, or two pieces would hang together there
    for (const p of [...r.line, ...on(r.line[0], r.line[2]), ...on(r.line[n], r.line[n - 2])]) { const i = g.cell(...p); if (i >= 0 && lab[i] < 0) wall[i] = 1; } join(near(r.from), near(r.to)); };
  let wideOpen = false;
  for (let k = 0; k < 400; k++) {
    let best: Ray | null = null; const loose = new Set<number>(); for (let n = 1; n < up.length; n++) if (root(n) !== 0) loose.add(root(n));
    if (!loose.size) break;
    for (const o of anchors) { const i = g.cell(...o.p); if (i < 0) continue; const own = root(near(i)); for (const r of rays(o, wideOpen ? 99 : 63, 14 * u)) { if (best && r.cost >= best.cost) break; const other = root(near(r.to)); if (other !== own) { best = r; break; } } }
    if (!best) { if (wideOpen) break; wideOpen = true; continue; } lay(best);
  }
  // Too large: tried on cells three times as large.
  const F = 3, mx = Math.floor(nx / F), my = Math.floor(ny / F), stuck = new Set<number>();
  const coarse = (): Uint8Array => { const o = new Uint8Array(mx * my); for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { let ok = 1; for (let b = 0; b < F && ok; b++) for (let a = 0; a < F; a++) if (taken((j * F + b) * nx + i * F + a)) { ok = 0; break; } o[j * mx + i] = ok; } return o; };
  const flood = (open: Uint8Array, s: number, put: (q: number) => void): number => { const stack = [s]; open[s] = 0; let n = 0; while (stack.length) { const p = stack.pop()!, i = p % mx; n++; put(p); for (const q of [i ? p - 1 : -1, i < mx - 1 ? p + 1 : -1, p - mx, p + mx]) if (q >= 0 && q < open.length && open[q]) { open[q] = 0; stack.push(q); } } return n; };
  const seen = new Int32Array(mx * my), stack = new Int32Array(mx * my); let turn = 0;
  /** How many of these cells still hang together with the first of them when a seam is laid; afterwards `seen` holds `turn` for those and for the seam. */
  const reach = (mine: Uint8Array, cells: number[], line: P[]): number => {
    turn++; for (const p of line) { const k = small(...p); if (k >= 0) seen[k] = turn; }
    const from = cells.find(k => seen[k] !== turn); if (from === undefined) return -1;
    let top = 1, n = 0; stack[0] = from; seen[from] = turn; const go = (q: number) => { if (mine[q] && seen[q] !== turn) { seen[q] = turn; stack[top++] = q; } };
    while (top) { const p = stack[--top], i = p % mx; n++; if (i) go(p - 1); if (i < mx - 1) go(p + 1); if (p >= mx) go(p - mx); if (p + mx < mine.length) go(p + mx); }
    return n;
  };
  const small = (x: number, y: number): number => { const k = g.cell(x, y); if (k < 0) return -1; const I = Math.floor(k % nx / F), J = Math.floor(Math.floor(k / nx) / F); return I < mx && J < my ? J * mx + I : -1; };
  for (let round = 0; round < 60; round++) {
    const open = coarse(), all = open.slice(), who = new Int32Array(mx * my).fill(-1), rooms: { s: number; cells: number[]; x0: number; x1: number; y0: number; y1: number; same: [number, number][] }[] = []; let cut = 0;
    for (let s = 0; s < all.length; s++) if (all[s]) { const o = { s, cells: [] as number[], x0: 1e9, x1: 0, y0: 1e9, y1: 0, same: [] as [number, number][] }; flood(all, s, q => { o.cells.push(q); who[q] = rooms.length; const i = q % mx, j = (q - i) / mx; o.x0 = Math.min(o.x0, i); o.x1 = Math.max(o.x1, i); o.y0 = Math.min(o.y0, j); o.y1 = Math.max(o.y1, j); }); rooms.push(o); }
    // A seam with the same piece on both sides is none: that piece rings round something, and has to be parted once more on its other side.
    for (const { line } of laid) { const m = line.length >> 1, [x, y] = line[m], [a, b] = line[m - 1], l = Math.hypot(x - a, y - b) || 1, r = 2.6 * F * c, p = small(x - (y - b) / l * r, y + (x - a) / l * r), q = small(x + (y - b) / l * r, y - (x - a) / l * r); if (p >= 0 && q >= 0 && who[p] >= 0 && who[p] === who[q]) rooms[who[p]].same.push([p, q]); }
    for (const { s, cells, x0, x1, y0, y1, same } of rooms) {
      const large = Math.max((x1 - x0) * g.cx, (y1 - y0) * g.cy) * F >= most || cells.length * F * F * g.cx * g.cy >= most * most * 0.4;
      const long = Math.max((x1 - x0) * g.cx, (y1 - y0) * g.cy) * F > 21; // the shop cannot take it any longer
      if (!large && !same.length || stuck.has(s)) continue;
      const mine = new Uint8Array(mx * my); for (const q of cells) mine[q] = 1;
      let best: Ray | null = null, top = -Infinity;
      for (const hard of same.length || long ? [false, true] : [false]) if (!best) {
        const tried: Ray[] = [];
        for (const o of anchors) {
          const i = g.cell(...o.p); if (i < 0) continue; const X = Math.floor(i % nx / F), Y = Math.floor(i / nx / F); if (X < x0 - 6 || X > x1 + 6 || Y < y0 - 6 || Y > y1 + 6) continue;
          const all = rays(o, hard ? 108 : same.length || long ? 63 : 45, (hard ? long ? 26 : 18 : same.length || long ? 13 : 8) * u, hard ? 0.28 : 0.42), n = Math.min(all.length, hard ? long ? 99 : 14 : same.length || long ? 6 : 3); for (let k = 0; k < n; k++) { const q = small(...all[k].mid); if (q >= 0 && mine[q]) tried.push(all[k]); }
        }
        // The cheapest first: once not even an even split could make up for its cost, none that follows can win.
        for (const r of tried.sort((a, b) => a.cost - b.cost)) {
          if ((0.42 * 26 + same.length * 40) * u - r.cost <= top) break;
          const got = reach(mine, cells, r.line); if (got < 0) continue; const left = (k: number) => mine[k] && seen[k] !== turn, part = got / cells.length, share = Math.min(part, 1 - part), parted = same.filter(([a, b]) => left(a) !== left(b)).length;
          const score = Math.min(share, 0.42) * 26 * u - r.cost + parted * 40 * u; if ((parted ? share > 0.03 : large && share > (long ? 0.05 : 0.14)) && score > top) { top = score; best = r; }
        }
      }
      // Still too long for the shop: from anywhere along its outline, straight into it.
      if (!best && long) {
        const tried: Ray[] = []; let n = 0;
        for (const q of cells) {
          const i = q % mx, j = (q - i) / mx; if (!i || !j || i === mx - 1 || j === my - 1 || mine[q - 1] && mine[q + 1] && mine[q - mx] && mine[q + mx] || n++ % 5) continue;
          let dx = 0, dy = 0; for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) if (i + a >= 0 && i + a < mx && mine[(j + b) * mx + i + a]) { dx += a; dy += b; }
          const l = Math.hypot(dx, dy); if (!l) continue; let p: P = [(i + 0.5) * F * g.cx - g.w / 2, (j + 0.5) * F * g.cy - g.h / 2], on = -1; for (let d = 0; d < 6 * F && on < 0; d++) { p = [p[0] - dx / l * c, p[1] - dy / l * c]; const k = g.cell(...p); if (k < 0) break; if (taken(k)) on = k; }
          if (on >= 0) tried.push(...shine({ p, a: Math.atan2(dy, dx), dear: 0.5 }, 45, 20 * u, 0.28).slice(0, 4));
        }
        for (const r of tried.sort((a, b) => a.cost - b.cost)) { if (0.42 * 26 * u - r.cost <= top) break; const got = reach(mine, cells, r.line), share = Math.min(got, cells.length - got) / cells.length, score = Math.min(share, 0.42) * 26 * u - r.cost; if (got > 0 && share > 0.12 && score > top) { top = score; best = r; } }
      }
      if (best) { lay(best); cut++; } else stuck.add(s);
    }
    if (!cut) break;
  }
  // The rooms as they were measured, on the fine cells: two that hang together only by a neck narrower than a piece may be are two pieces, or they would be one too long for the shop.
  const room = new Int32Array(lab.length).fill(-1), open = coarse(), few = 0.6 * u * u / (F * F * g.cx * g.cy);
  for (let s = 0, k = 0; s < open.length; s++) if (open[s]) { const cells: number[] = []; flood(open, s, q => { cells.push(q); }); if (cells.length < few) continue; for (const q of cells) { const i = q % mx, j = (q - i) / mx; for (let b = 0; b < F; b++) for (let a = 0; a < F; a++) room[(j * F + b) * nx + i * F + a] = k; } k++; }
  return { wall, room };
}

/** Where so many points meet that the shop's rounding of them leaves a hole big enough to be filled with a crumb of stone, and pieces that are hardly more than a crumb once rounded (`whole`): middle of each. */
type Crumb = { x: number; y: number; whole: boolean };
/** What the shop's rounding takes from one piece: all of it, or bits. */
type Lost = { all: P | null; bits: { x: number; y: number; a: number }[] };
function crumbs(pieces: Piece[], known: Map<string, Lost>): Crumb[] {
  const lost: { x: number; y: number; a: number }[] = [], r = 0.156 * 25.4, out: Crumb[] = [], used = new Set<number>(), IN2 = 645.16;
  const middle = (o: P[]): P => [o.reduce((n, q) => n + q[0], 0) / o.length / 25.4, o.reduce((n, q) => n + q[1], 0) / o.length / 25.4];
  // Mending changes a few pieces and all are asked about again: those that stayed as they were have their answer.
  for (const { p } of pieces) { const key = p.join(' '); let one = known.get(key); if (!one) known.set(key, one = judge(p)); if (one.all) out.push({ x: one.all[0], y: one.all[1], whole: true }); lost.push(...one.bits); }
  function judge(p: P[]): Lost {
    const all: Poly[] = [{ outer: p.map(([x, y]): P => [x * 25.4, y * 25.4]), holes: [] }], core = offset(all, -r), left = offset(core, r);
    // Also one so narrow that the shop's rounding would part it in the middle.
    const size = area(all), waist = size < 0.9 * IN2 ? offset(all, -0.181 * 25.4) : null;
    if (area(left) < 0.27 * IN2 || waist && (waist.length !== 1 || area(offset(waist, 0.181 * 25.4)) < 0.62 * size)) return { all: middle(core[0]?.outer ?? all[0].outer), bits: [] };
    const bits: Lost['bits'] = []; for (const q of subtract(all, left)) { const a = area([q]) / IN2; if (a > 0.006) { const [x, y] = middle(q.outer); bits.push({ x, y, a }); } }
    return { all: null, bits };
  }
  lost.forEach((o, i) => { if (used.has(i)) return; let { a } = o, x = o.x * o.a, y = o.y * o.a; lost.forEach((q, j) => { if (j > i && !used.has(j) && Math.hypot(q.x - o.x, q.y - o.y) < 0.42) { used.add(j); a += q.a; x += q.x * q.a; y += q.y * q.a; } }); if (a > 0.043) out.push({ x: x / a, y: y / a, whole: false }); });
  return out;
}
/** Pieces with a part too narrow for the shop once their joints are open, by where that part is. */
function weakest(w: number, h: number, pieces: Piece[]): Crumb[] {
  const made = cutEach(design('v', w, h, '', pieces), 1000, 3 / 32, 1 / 4, 24), out: Crumb[] = [], width = 0.25 * 25.4 * ENGINE_SLACK;
  for (const { ps, area: size } of made?.pieces ?? []) {
    // Turned over as `placeInlay` does it: Clipper rounds a mirrored shape another way. Judged as by `hasSpur`, and once more by a hair more than the shop asks.
    const [outer, ...holes] = ps.map(r => r.map((q): P => [q.X * 0.0254, -q.Y * 0.0254])), all: Poly[] = [{ outer, holes }], worst = (by: number, most: number) => narrowParts(all, by).filter(q => area([q]) > most).sort((a, b) => area([b]) - area([a]))[0];
    // A bit of a petal that only just looks in over the rim goes to what lies beside it.
    const b = bounds([outer]), X = w * 12.7 - 1.5, Y = h * 12.7 - 1.5; if ((b.x0 < -X || b.x1 > X) && b.x1 - b.x0 < 11 || (b.y0 < -Y || b.y1 > Y) && b.y1 - b.y0 < 11) { out.push({ x: (b.x0 + b.x1) / 50.8, y: -(b.y0 + b.y1) / 50.8, whole: true }); continue; }
    const thin = worst(width, 1.9) ?? worst(width * 1.028, 1.9) ?? (size < 0.13 || !offset(all, -width / 2).length ? all[0] : null); if (!thin) continue;
    const [x, y] = [0, 1].map(k => thin.outer.reduce((n, q) => n + q[k], 0) / thin.outer.length / 25.4); out.push({ x, y: -y, whole: size < 0.45 });
  }
  return out;
}
type Look = Omit<Style, 'petals' | 'aside'> & { bloom: Wild; ground: string; flower: string; stem: string; leafy?: string; scale?: number };
function scroll(w: number, h: number, way: number, seed: number, k: Look) {
  const u = Math.max(1, unit(w, h)) * (k.scale ?? 1), p = plan(w, h, u, { ...k, petals: k.bloom.petals, aside: k.bloom.aside }, seed * 131 + way), g = new Fine(w, h, Math.max(0.05, 0.055 * u)), wide = k.vine * u, seg = 8.5 * u;
  const anchors: Parameters<typeof seams>[2] = [], turnOf = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (const l of p.leaves) {
    const line = leafLine(l, 24), long = Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]);
    g.piece(k.leafy ?? k.flower, ribbon(line, t => Math.max(0.02, 2 * leafWide(t, long, k.broad, least(u) * 0.8))));
    anchors.push({ p: line.at(-1)!, a: turnOf(line.at(-2)!, line.at(-1)!), dear: 0.9, leaf: true });
  }
  // Later vines spring from earlier ones and so lie under them.
  const forks: { ring: P[]; line: P[]; at: P; to: P; own: number; from: Vine }[] = [];
  for (const v of [...p.vines].reverse()) {
    const n = v.line.length - 1, step = Math.hypot(v.line[1][0] - v.line[0][0], v.line[1][1] - v.line[0][1]), parts = Math.max(1, Math.round(n * step / seg));
    const whole = ribbon(v.line, t => wide * (v.bulb ? lerp(1, 0.9, t) : 1)), left = whole.slice(0, n + 1), right = whole.slice(n + 1).reverse();
    // Joints across a vine stand clear of flowers and the rim, or a crumb of it would be left there.
    const clear = (i: number, off = 1.4 * u) => { const [x, y] = v.line[i]; return p.flowers.every(f => Math.hypot(x - f.x, y - f.y) > f.r + off) && Math.min(Math.abs(Math.abs(x) - w / 2), Math.abs(Math.abs(y) - h / 2)) > off && !forks.some(o => o.from === v && [0, 0.5, 1].some(t => Math.hypot(x - lerp(o.at[0], o.to[0], t), y - lerp(o.at[1], o.to[1], t)) < off)); }, joints = [0];
    for (let i = 1; i < parts; i++) { const at = Math.round(n * i / parts); for (let d = 0; d < 0.5 * n / parts; d++) { const j = [at + d, at - d].find(j => j > joints.at(-1)! + 3 && j < n - 3 && clear(j)); if (j !== undefined) { joints.push(j); break; } } }
    joints.push(n);
    // Where that left a length no shop can handle, a joint may stand a little nearer to them.
    for (let i = 0; i + 1 < joints.length; i++) { const a = joints[i], b = joints[i + 1], m = a + b >> 1; if ((b - a) * step < Math.max(1.6 * seg, 17)) continue; for (let d = 0; d < 0.35 * (b - a); d++) { const j = [m + d, m - d].find(j => clear(j, 0.8 * u)); if (j !== undefined) { joints.splice(i + 1, 0, j); break; } } }
    // A branch peels off its vine at one steady width: a piece of its own from where enough of it shows beside the vine to be cut, and a joint, not a web of stone, between the two.
    const from = v.branch ? p.vines.find(o => o !== v && o.line.some(q => q[0] === v.line[0][0] && q[1] === v.line[0][1])) : undefined, first = g.stones.length;
    if (from) { let i = 2; while (i < n - 8 && i * step < 4 * u && from.line.some(q => Math.hypot(q[0] - v.line[i][0], q[1] - v.line[i][1]) < wide * 1.8)) i++; if (joints.length > 2 && joints[1] < i + 2 * u / step) joints.splice(1, 1); forks.push({ at: v.line[0], to: v.line[i], own: first, ring: [...left.slice(0, i + 1), ...right.slice(0, i + 1).reverse()], line: v.line.slice(0, i + 1), from }); }
    for (let i = 0; i + 1 < joints.length; i++) { const a = joints[i], b = joints[i + 1]; g.piece(k.stem, [...left.slice(a, b + 1), ...right.slice(a, b + 1).reverse()]); if (i === joints.length - 2 && v.bulb) { const [x, y] = v.line[n], r = wide * 0.74, id = g.stones.length - 1; g.over(Array.from({ length: 28 }, (_, j): P => [x + r * Math.cos(j * Math.PI / 14), y + r * Math.sin(j * Math.PI / 14)]), q => { g.lab[q] = id; }); } }
    for (let i = 3; i < n - 2; i += Math.max(2, Math.round(1.6 * u / step))) { const a = turnOf(v.line[i - 1], v.line[i + 1]); for (const s of [1, -1]) anchors.push({ p: [v.line[i][0] - Math.sin(a) * wide * 0.45 * s, v.line[i][1] + Math.cos(a) * wide * 0.45 * s], a: a + s * Math.PI / 2, dear: v.bulb && i > n * 0.5 ? 0.6 : 0.2 }); }
  }
  for (const { ring, line, own, from } of forks) {
    // Where less of it shows than can be cut, its vine has that bit: the open side then runs from one into the other in a single line.
    const off = ([x, y]: P) => Math.min(...from.line.map(q => Math.hypot(q[0] - x, q[1] - y))), i = line.findIndex(q => off(q) > least(u) * 1.12), at = g.cell(...line[0]), to = at < 0 ? -1 : g.lab[at];
    g.over(ring, (q, x, y) => { if (g.lab[q] !== own) return; let at = 0, near = Infinity; line.forEach((o, j) => { const d = Math.hypot(o[0] - x, o[1] - y); if (d < near) { near = d; at = j; } }); if (i < 0 || at < i) g.lab[q] = to; });
  }
  const first = g.stones.length;
  for (const f of [...p.vines.flatMap(v => v.bud ?? []), ...p.flowers]) for (const { of, p: ring, tip } of wildFlower(f, k.bloom, least(u) * 1.1, Math.min(w / 2 - Math.abs(f.x), h / 2 - Math.abs(f.y)) < f.r * 0.3)) { g.piece(of === 'stem' ? k.stem : k.flower, ring); if (tip) anchors.push({ ...tip, dear: 0.9 }); }
  // Where a vine goes under a flower at a slant, a bit of it could look out between two petals.
  for (const f of p.flowers) {
    const R = f.r * 1.2, seen = new Set<number>(), stem = (i: number) => g.lab[i] >= 0 && g.lab[i] < first && g.stones[g.lab[i]] === k.stem, starts: number[] = [];
    g.over(Array.from({ length: 48 }, (_, i): P => [f.x + R * Math.cos(i * Math.PI / 24), f.y + R * Math.sin(i * Math.PI / 24)]), i => { if (stem(i)) starts.push(i); });
    const inside = new Set(starts);
    for (const s of starts) if (!seen.has(s)) { const part = [s]; seen.add(s); let on = false; for (let n = 0; n < part.length; n++) { const q = part[n], i = q % g.nx; for (const o of [i ? q - 1 : -1, i < g.nx - 1 ? q + 1 : -1, q - g.nx, q + g.nx]) if (o < 0 || o >= g.lab.length) on = true; else if (stem(o) && !seen.has(o)) { if (inside.has(o)) { seen.add(o); part.push(o); } else on = true; } } if (!on) for (const q of part) g.lab[q] = -1; }
  }
  const { wall, room } = seams(g, u, anchors, Math.min(15 * u, 20), p.leaves.length), { nx, lab } = g;
  // Each room grows into what is left round it, all at the same pace; whatever none of them reaches is a piece of its own.
  const ids: number[] = []; let edge: number[] = []; for (let s = 0; s < lab.length; s++) if (room[s] >= 0 && lab[s] < 0) { lab[s] = ids[room[s]] ??= g.add(k.ground); edge.push(s); }
  while (edge.length) { const next: number[] = []; for (const q of edge) { const i = q % nx; for (const o of [i ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, q - nx, q + nx]) if (o >= 0 && o < lab.length && lab[o] < 0 && !wall[o]) { lab[o] = lab[q]; next.push(o); } } edge = next; }
  for (let s = 0; s < lab.length; s++) if (lab[s] < 0 && !wall[s]) { const n = g.add(k.ground), stack = [s]; lab[s] = n; while (stack.length) { const q = stack.pop()!, i = q % nx; for (const o of [i ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, q - nx, q + nx]) if (o >= 0 && o < lab.length && lab[o] < 0 && !wall[o]) { lab[o] = n; stack.push(o); } } }
  for (let left = true; left; ) { left = false; for (let q = 0; q < lab.length; q++) if (lab[q] < 0) { const i = q % nx, o = [i ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, q - nx, q + nx].find(o => o >= 0 && o < lab.length && lab[o] >= 0 && g.stones[lab[o]] === k.ground) ?? [q - 1, q + 1, q - nx, q + nx].find(o => o >= 0 && o < lab.length && lab[o] >= 0); if (o === undefined) left = true; else lab[q] = lab[o]; } }
  // A leaf that no seam reached would lie in one piece of ground like an eye, which cannot be sawn: it is left out.
  const round = p.leaves.map(() => new Set<number>()); for (let q = nx; q < lab.length - nx; q++) if (lab[q] < round.length) for (const o of [q - 1, q + 1, q - nx, q + nx]) if (lab[o] !== lab[q]) round[lab[q]].add(lab[o]);
  for (let q = 0; q < lab.length; q++) if (round[lab[q]]?.size === 1) [lab[q]] = round[lab[q]];
  let pieces = g.cut(least(u), 0.2);
  // A place that two mendings did not help is left as it is: every one costs a cut of the whole sheet.
  const known = new Map<string, Lost>(), done: P[] = []; for (let round = 0; round < 5; round++) { const at = crumbs(pieces, known).filter(o => done.filter(q => Math.hypot(o.x - q[0], o.y - q[1]) < 0.5).length < 2); if (!at.length) break; done.push(...at.map((o): P => [o.x, o.y])); pieces = g.heal(at, u, k.stem); }
  // What the shop itself would still call weak, at the limits a vine is laid with: mended in its place, or left as it was where that does not help.
  // Looked at as they will be handed on, since leaving points out can make a narrow place narrower.
  const slim = (all: Piece[], much?: number) => fair(all, (w * h > 6000 ? 0.008 : 0.005) * u, much); let out = slim(pieces), bad = weakest(w, h, out);
  // Each time another way of mending is tried, from the best drawing so far.
  for (let turn = 0; bad.length && turn < 4; turn++) {
    const was = { lab: g.lab.slice(), stones: g.stones }, healed = g.heal(bad, u, k.stem, turn), next = slim(healed), left = weakest(w, h, next);
    if (left.length < bad.length) { pieces = healed; out = next; bad = left; turn = -1; } else Object.assign(g, was);
  }
  // Or it is the smoothing that left a point too thin there: a little less or more of it, or none.
  for (const much of [0.13, 0.21, 0.09, 0]) { if (!bad.length) break; const next = slim(pieces, much), left = weakest(w, h, next); if (left.length < bad.length) { out = next; bad = left; } }
  // Rounded here, or a point a hair beside the middle would become -0, which a saved job does not give back.
  const near = (v: number) => Math.round(v * 1000) / 1000 + 0; return out.map(({ s, p }) => ({ s, p: p.map(([x, y]): P => [near(x), near(y)]) }));
}

const USUAL: Omit<Style, 'petals' | 'aside'> = { apart: 12.6, radius: [2.6, 5.2], vine: 0.48, clear: 0.62, turns: [230, 330], tight: [1.05, 1.5], quiet: 3.6, leaves: 0.45, leaf: [3.8, 5.4], broad: 0.42, swing: [36, 86], buds: 0.42 };
/** A wild rose: five or six broad petals, their rim drawn in a little in the middle. */
const ROSE: Wild = { petals: [5, 5, 6], half: 0.46, notch: 0.045, full: 0.7, aside: 0.35 };
const vine = (id: string, name: string, suits: PictureArt['suits'], words: string, seed: number, look: Partial<Look> & Pick<Look, 'ground' | 'flower' | 'stem'>, least: [number, number] = [30, 30]): PictureArt =>
  art(id, name, 'flowers', suits, least, words, (w, h, way) => scroll(w, h, way, seed, { ...USUAL, bloom: ROSE, ...look }), { line: 'pale', ways: 9 });

export const VINE_ART: PictureArt[] = [
  vine('vine-blue-court', 'Blue court vine', ['wall', 'floor'], 'White anemones, open, from the side and in bud, on a tan vine that scrolls over blue-gray marble, for a shower wall, a vanity wall or a floor.', 1, { ground: 'bluestone', flower: 'shell', stem: 'almond', bloom: { petals: [6, 5, 7], half: 0.46, notch: 0.01, full: 0.75, aside: 0.3 } }),
  vine('vine-rose-mist', 'Rose and mist vine', ['wall', 'floor'], 'Blush wild roses, wide open, half open and in bud, on a rose vine over calm gray-green marble, for a bath wall or a bedroom floor.', 2, { ground: 'mist', flower: 'rosato', stem: 'dustyrose', broad: 0.48, buds: 0.35, quiet: 3.8, radius: [2.6, 5.5] }),
  vine('vine-clematis-night', 'Clematis at night', ['wall', 'floor'], 'Pearl clematis with pointed petals on a tan vine over dark gray marble, for a feature wall, a bar front or an entry.', 43, { ground: 'graphite', flower: 'shell', stem: 'almond', bloom: { petals: [6, 6, 7], half: 0.42, notch: -0.09, full: 0.1, aside: 0.25 }, apart: 13, leaves: 0.3, leaf: [3.4, 4.6], broad: 0.38 }),
  vine('vine-ivory-garden', 'Ivory garden vine', ['wall', 'floor'], 'Broad blush roses, open, from the side and in bud, on a rose vine over cream marble, warm and quiet enough for a whole bathroom.', 4, { ground: 'ivory', flower: 'blush', stem: 'dustyrose', bloom: { petals: [5], half: 0.49, notch: 0.06, full: 0.9, aside: 0.35 }, vine: 0.54, leaf: [4, 5.8], broad: 0.46 }),
  vine('vine-graphite-scroll', 'Slate flower vine', ['wall', 'floor'], 'A few large blue-gray flowers on a long tan vine over calm white marble, for a tall shower wall or behind a tub.', 5, { ground: 'snow', flower: 'bluestone', stem: 'almond', bloom: { petals: [5, 6], half: 0.46, notch: -0.02, full: 0.6, aside: 0.3 }, apart: 15, radius: [2.8, 6], quiet: 3.8 }),
  vine('vine-meadow-floor', 'Meadow floor', ['floor', 'wall'], 'Pale wild roses, large and small, and their buds on a fine rose vine over taupe marble, scaled for a shower floor or a niche wall.', 6, { ground: 'taupe', flower: 'shell', stem: 'dustyrose', bloom: { petals: [5, 6], half: 0.46, notch: 0.045, full: 0.7, aside: 0.3 }, apart: 11, radius: [2.2, 4.8], vine: 0.42, clear: 0.55, quiet: 3.1, leaf: [2.8, 3.8], broad: 0.46, tight: [0.95, 1.25] }),
];
