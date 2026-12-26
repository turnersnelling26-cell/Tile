// A picture of the user's own, made into cut stone. Its pixels are laid on the board of pictureArtSheet.ts, a few colors take the place of all of them, and from
// there on it is a picture in stone like ours: every cell belongs to one piece, what is too narrow or too small goes to its neighbors, and each joint is drawn
// once for the two pieces that share it. What a cutter adds by himself is added here too: a line too thin for stone is widened, an outline becomes the joint that
// it stands for, and a piece that is too long, bent like a hook or has a hole in it is divided by the shortest straight seam.
//
// Sizes come in as millimetres. The result is an inlay design, which is in inches with y down as all of them are.
import { design, type P, type Piece } from './geoArt.ts';
import { MAT } from './inlay-engine.js';
import type { InlayDesign } from './inlayDesign.ts';
import { Sheet, unit } from './pictureArtSheet.ts';
import { MM_PER_IN } from './units.ts';
import { lab as labOf } from './wear.ts';

/** Pixels as a canvas gives them: four bytes each, from the top left. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
export const DETAILS = ['coarse', 'medium', 'fine'] as const;
export type Detail = typeof DETAILS[number];
/** A stone that may be used: its name in the drawing, and the color it is matched by, which may be that of a tile of the job. */
export type StoneChoice = { stone: string; color: string };
export type PictureAsk = { /** mm */ width: number; height: number; /** 3 to 10. */ stones: number; detail: Detail; /** What to choose from; all our stones when left out. */ among?: StoneChoice[]; name?: string };
export type PictureStone = {
  design: InlayDesign; pieces: number;
  /** The stones by how much of the picture they take, with the color they stand for. */ stones: { stone: string; from: string; share: number; /** How far the stone is from that color: 2 is hard to see, 100 is black for white. */ off: number }[];
  /** Part of the picture that lies in patches too small or thin for stone and went to a neighbor (0 to 1). */ lost: number;
  /** How far the picture is from flat colors, as an average: 0 to 1 for a flat drawing, up to 2 with paper grain or soft shading, 5 and more for a photo. */ shading: number;
  /** Thin lines made as wide as stone has to be. */ widened: number;
  verdict: 'good' | 'poor' | 'unfit';
};
export class PictureError extends Error {}
/** The least and the most a picture may measure (mm). Below, nothing but a few pieces would be left of it; above, it takes too long and is better laid in panels. */
export const LEAST_SIDE = 6 * MM_PER_IN, MOST_SIDE = 144 * MM_PER_IN;
/** How many cells a small picture is drawn on. More take longer: about a second for these. */
const CELLS = 130000;
export const STONES_FROM = 3, STONES_TO = 10;
/** Inches: the least width of a piece, its least area, and how long it may be before it gets a seam. The first two grow with the picture, which is then seen from further off. */
const RULES: Record<Detail, { wide: number; least: number; long: number }> = { coarse: { wide: 0.85, least: 2, long: 15 }, medium: { wide: 0.6, least: 0.9, long: 12 }, fine: { wide: 0.45, least: 0.45, long: 9.5 } };
/** Above these the picture is not one for stone, or only just. Set by trying flat drawings, soft paintings and photos (test picture-stone). */
export const LIMITS = { poor: { lost: 0.1, shading: 2.2 }, unfit: { lost: 0.3, shading: 9 } };

type Lab = [number, number, number];
const gap = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** The picture on the cells of the board, as large as it can be without being pulled out of shape: the middle of it stays. What is clear is white. */
function cells(img: Pixels, nx: number, ny: number, shape: number): Float32Array {
  const { width: W, height: H, data } = img, w = Math.min(W, H * shape), h = Math.min(H, W / shape), x0 = (W - w) / 2, y0 = (H - h) / 2, out = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    // Every pixel under the cell counts alike; where a cell is smaller than a pixel, the one it lies on.
    const a = Math.floor(x0 + i * w / nx), b = Math.max(a + 1, Math.min(W, Math.round(x0 + (i + 1) * w / nx))), c = Math.floor(y0 + j * h / ny), d = Math.max(c + 1, Math.min(H, Math.round(y0 + (j + 1) * h / ny)));
    let r = 0, g = 0, l = 0, n = 0;
    for (let y = c; y < d; y++) for (let x = a; x < b; x++) { const p = (y * W + x) * 4, k = data[p + 3] / 255; r += data[p] * k + 255 * (1 - k); g += data[p + 1] * k + 255 * (1 - k); l += data[p + 2] * k + 255 * (1 - k); n++; }
    const o = (j * nx + i) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = l / n;
  }
  return out;
}

/** The few colors that stand for all, found the same way each time. A small spot of a color of its own, as a beak or an eye, counts for more than its size. */
function fewColors(lab: Float32Array, flat: Uint8Array, most: number): Lab[] {
  const bins = new Map<number, { n: number; s: Lab }>(); let sum = 0;
  for (let p = 0; p < flat.length; p++) { if (!flat[p]) continue; const L = lab[p * 3], a = lab[p * 3 + 1], b = lab[p * 3 + 2], key = Math.floor(L / 5) * 10000 + Math.floor((a + 128) / 6) * 100 + Math.floor((b + 128) / 6); let o = bins.get(key); if (!o) bins.set(key, o = { n: 0, s: [0, 0, 0] }); o.n++; o.s[0] += L; o.s[1] += a; o.s[2] += b; sum++; }
  // What is less than a thousandth of the picture is dirt.
  const all = [...bins.values()].filter(o => o.n > sum * 0.001).map(o => ({ n: o.n, c: o.s.map(v => v / o.n) as Lab })).sort((x, y) => y.n - x.n); if (!all.length) return [[95, 0, 0]];
  const mid: Lab[] = [all[0].c];
  while (mid.length < most) { let best = null as typeof all[number] | null, top = 0; for (const o of all) { const v = Math.min(...mid.map(m => gap(m, o.c))) ** 2 * o.n ** 0.4; if (v > top) { top = v; best = o; } } if (!best || Math.min(...mid.map(m => gap(m, best.c))) < 4.5) break; mid.push(best.c); }
  for (let turn = 0; turn < 12; turn++) { const s = mid.map(() => [0, 0, 0, 0]); for (const o of all) { const k = nearestOf(mid, o.c), n = o.n; s[k][3] += n; for (let d = 0; d < 3; d++) s[k][d] += o.c[d] * n; } s.forEach((v, k) => { if (v[3]) mid[k] = [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; }); }
  return mid;
}
const nearestOf = (mid: Lab[], c: Lab): number => { let k = 0, least = Infinity; mid.forEach((m, i) => { const d = gap(m, c); if (d < least) { least = d; k = i; } }); return k; };

/** A stone for every color. Hue counts for more than lightness: blue water in a stone as light but gray is no longer water. No two get the same one, and two that differ in the picture differ in stone. */
function pickStones(colors: { c: Lab; share: number }[], among: StoneChoice[]): StoneChoice[] {
  const have = among.map(a => labOf(a.color)), K = colors.length, far = (k: number, h: number) => { const { c } = colors[k], s = have[h]; return Math.hypot((s[0] - c[0]) * 0.8, s[1] - c[1], s[2] - c[2]) + 0.4 * Math.max(0, Math.hypot(c[1], c[2]) - Math.hypot(s[1], s[2])); };
  const pair = (a: number, b: number, h: number, i: number) => h === i ? 60 : 1.2 * Math.max(0, Math.min(24, gap(colors[a].c, colors[b].c) * 0.7) - gap(have[h], have[i]));
  // Large parts choose first; then each looks again, and two may trade, until nothing gets better.
  const got = colors.map(() => -1), cost = (k: number, h: number) => far(k, h) * (0.6 + 1.6 * Math.sqrt(colors[k].share)) + got.reduce((s, i, o) => o === k || i < 0 ? s : s + pair(k, o, h, i), 0), all = () => got.reduce((s, h, k) => s + far(k, h) * (0.6 + 1.6 * Math.sqrt(colors[k].share)) + got.reduce((t, i, o) => o < k ? t + pair(k, o, h, i) : t, 0), 0);
  for (const k of colors.map((_, i) => i).sort((a, b) => colors[b].share - colors[a].share)) got[k] = have.reduce((best, _, h) => cost(k, h) < cost(k, best) ? h : best, 0);
  for (let turn = 0, now = all(); turn < 6; turn++) {
    const was = now;
    for (let k = 0; k < K; k++) { const h = have.reduce((best, _, i) => cost(k, i) < cost(k, best) ? i : best, got[k]); got[k] = h; for (let o = 0; o < k; o++) { const before = all(); [got[k], got[o]] = [got[o], got[k]]; if (all() >= before - 1e-9) [got[k], got[o]] = [got[o], got[k]]; } }
    now = all(); if (now >= was - 1e-9) break;
  }
  return got.map(h => among[h]);
}

/** Lines narrower than a piece may be are widened to it where the same color lies on both sides of them, as with a twig, a leg or a stem. Between two colors a thin
 *  line is an outline, or only the soft edge of the picture, and the joint takes its place. */
function widen(g: Sheet, wide: number): number {
  const { nx, ny } = g, c = Math.sqrt(g.cx * g.cy), r = wide / 2 / c, was = g.lab.slice(), whole = g.split(was), edge = new Uint8Array(was.length); let count = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * nx + i, l = was[p]; if (i && was[p - 1] !== l || j && was[p - nx] !== l || i < nx - 1 && was[p + 1] !== l || j < ny - 1 && was[p + nx] !== l) edge[p] = 1; }
  const { dx, dy } = g.nearest(edge), deep = Float32Array.from(was, (_, p) => Math.hypot(dx[p], dy[p]) + 0.5), core = Uint8Array.from(deep, d => d >= r ? 1 : 0);
  // Thin is what no disc as wide as a piece reaches from inside its own patch.
  const body = g.nearest(core), thin = was.map((_, p) => { const q = p + body.dy[p] * nx + body.dx[p]; return q >= 0 && q < was.length && core[q] && whole.lab[q] === whole.lab[p] && Math.hypot(body.dx[p], body.dy[p]) < r * 1.35 ? -1 : whole.lab[p]; });
  const lines = g.split(thin), of = lines.of.map(() => ({ round: new Set<number>(), mid: [] as number[], both: 0, tried: 0, wide: 0, square: 0, done: false, x0: 1e9, x1: -1, y0: 1e9, y1: -1 }));
  const at = (x: number, y: number) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : was[j * nx + i]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const p = j * nx + i, l = lines.lab[p]; if (l < 0) continue; const o = of[l], s = was[p]; o.x0 = Math.min(o.x0, i); o.x1 = Math.max(o.x1, i); o.y0 = Math.min(o.y0, j); o.y1 = Math.max(o.y1, j);
    let top = true; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const q = y * nx + x; if (was[q] !== s) o.round.add(was[q]); else if (deep[q] > deep[p] + 0.01) top = false; }
    if (!top) continue; o.mid.push(p); o.wide += deep[p] * 2; o.square += (deep[p] * 2) ** 2;
    // Across the line the shorter way; what lies there on one side and on the other.
    let near = Infinity, one = -1, two = -2; for (let k = 0; k < 8; k++) { const a = Math.PI * k / 8, ux = Math.cos(a), uy = Math.sin(a); let m = 1, n = 1; while (m < 3 * r && at(i + ux * m, j + uy * m) === s) m++; while (n < 3 * r && at(i - ux * n, j - uy * n) === s) n++; if (m + n < near) { near = m + n; one = at(i + ux * (m + 1), j + uy * (m + 1)); two = at(i - ux * (n + 1), j - uy * (n + 1)); } }
    if (one >= 0 && two >= 0) { o.tried++; if (one === two) o.both++; }
  }
  const much = new Map<number, number>(); for (const l of was) much.set(l, (much.get(l) ?? 0) + 1); const ground = [...much].reduce((a, b) => b[1] > a[1] ? b : a)[0];
  for (const o of of) {
    // Where the ground runs out to a point between two petals it is no line, and widened it would hang there as a drop.
    if (o.mid.length && was[o.mid[0]] === ground) { const n = o.mid.length, m = o.wide / n; if (o.square / n - m * m > (0.15 * m) ** 2) continue; }
    // Long for its width, and no hair: that would become ten times as heavy as it was drawn.
    if (!o.mid.length || o.both < 0.6 * o.tried || Math.hypot(o.x1 - o.x0 + 1, o.y1 - o.y0 + 1) < 3.2 * r || o.wide / o.mid.length < 0.24 * r * 2) continue;
    count++; o.done = true; const s = was[o.mid[0]], R = Math.ceil(r + 1.1);
    for (const p of o.mid) { const i = p % nx, j = (p - i) / nx; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= nx || y >= ny || Math.hypot(a, b) > r + 1.1) continue; const q = y * nx + x; if (o.round.has(was[q])) g.lab[q] = s; } }
  }
  // An outline is thin nearly all along. Without this, the thick spots where two of them meet would stay as black crumbs.
  const all = new Float64Array(whole.size.length), kept = new Set<number>(), gone = new Uint8Array(was.length); of.forEach((o, l) => { if (o.done) kept.add(lines.of[l]); }); for (let p = 0; p < was.length; p++) if (thin[p] >= 0) all[whole.lab[p]]++;
  let any = false, rest = false; for (let p = 0; p < was.length; p++) { const n = whole.lab[p]; if (g.lab[p] === was[p] && !kept.has(n) && all[n] > 0.62 * whole.size[n]) { gone[p] = 1; any = true; } else rest = true; }
  if (any && rest) { const near = g.nearest(gone.map(v => 1 - v)); g.lab = g.lab.map((l, p) => gone[p] ? g.lab[p + near.dy[p] * nx + near.dx[p]] : l); }
  return count;
}

/** Takes from every patch what is too narrow to cut and gives it to what lies beside it, and patches that are too small as a whole. Unlike the board's own way it
 *  leaves every line alone where the stone is wide enough on both sides: this picture is someone's, and its corners and curves are meant. */
function sound(g: Sheet, wide: number, least: number): void {
  const { nx, ny } = g, r = wide / 2 / Math.sqrt(g.cx * g.cy), few = least / g.cx / g.cy, N = nx * ny;
  for (let round = 0; round < 6; round++) {
    const { lab, of, size } = g.split(g.lab), edge = new Uint8Array(N), core = new Uint8Array(N), keep = new Uint8Array(N); let gone = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * nx + i, l = lab[p]; if (!i || !j || i === nx - 1 || j === ny - 1 || lab[p - 1] !== l || lab[p + 1] !== l || lab[p - nx] !== l || lab[p + nx] !== l) edge[p] = 1; }
    const { dx, dy } = g.nearest(edge); for (let p = 0; p < N; p++) if (size[lab[p]] >= few && Math.hypot(dx[p], dy[p]) + 0.5 >= r) core[p] = 1;
    // A square corner lies 1.41 of the radius from the last disc that fits into it, so it stays with some to spare; a finer point is blunted.
    const body = g.nearest(core); for (let p = 0; p < N; p++) { const q = p + body.dy[p] * nx + body.dx[p]; if (q >= 0 && q < N && core[q] && lab[q] === lab[p] && Math.hypot(body.dx[p], body.dy[p]) < r * 1.8) keep[p] = 1; else gone++; }
    if (!gone || gone === N) break;
    const near = g.nearest(keep); g.lab = g.lab.map((_, p) => of[lab[p + near.dy[p] * nx + near.dx[p]]]);
  }
}

/** Area of the hull of some places, by which a hook is told from a plain piece. */
function hull(at: P[]): number {
  at.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (list: P[]) => { const o: P[] = []; for (const p of list) { while (o.length > 1 && (o.at(-1)![0] - o.at(-2)![0]) * (p[1] - o.at(-2)![1]) - (o.at(-1)![1] - o.at(-2)![1]) * (p[0] - o.at(-2)![0]) <= 0) o.pop(); o.push(p); } return o.slice(0, -1); };
  const o = [...half(at), ...half([...at].reverse())]; return Math.abs(o.reduce((s, [x, y], i) => { const [u, v] = o[(i + 1) % o.length]; return s + x * v - u * y; }, 0)) / 2;
}

/** Divides what no one would cut in one piece. Every seam is straight, runs from joint to joint, and is the shortest that leaves two fair parts. */
function seams(g: Sheet, long: number, least: number): void {
  const { nx, ny } = g, c = Math.sqrt(g.cx * g.cy), whole = g.split(g.lab), lab = whole.lab, stones = whole.of.map(n => g.stones[n]), size = [...whole.size];
  const go = size.map((_, n) => n), room = stones.map(() => [1e9, 1e9, -1, -1]); let left = 4000;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const b = room[lab[j * nx + i]]; if (i < b[0]) b[0] = i; if (j < b[1]) b[1] = j; if (i > b[2]) b[2] = i; if (j > b[3]) b[3] = j; }
  while (go.length && left-- > 0) {
    const n = go.pop()!, [bx0, by0, bx1, by1] = room[n]; if (size[n] * c * c < least * 2.4) continue;
    // Looked at on a coarser board where the piece is large: a seam need not be placed to the tenth of an inch.
    const step = Math.max(1, Math.floor(Math.sqrt(size[n] / 3500))), W = Math.ceil((bx1 - bx0 + 1) / step) + 2, H = Math.ceil((by1 - by0 + 1) / step) + 2, on = new Uint8Array(W * H), rim: P[] = []; let cellsIn = 0;
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const x = Math.min(bx1, bx0 + (i - 1) * step + (step >> 1)), y = Math.min(by1, by0 + (j - 1) * step + (step >> 1)); if (lab[y * nx + x] === n) { on[j * W + i] = 1; cellsIn++; } }
    // From outside, everything that can be reached is not a hole.
    const out = new Uint8Array(W * H), stack = [0]; out[0] = 1; while (stack.length) { const p = stack.pop()!, i = p % W; for (const q of [i ? p - 1 : -1, i < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && !out[q] && !on[q]) { out[q] = 1; stack.push(q); } }
    let hole = 0; for (let p = 0; p < W * H; p++) { if (!on[p] && !out[p]) hole++; if (on[p] && (!on[p - 1] || !on[p + 1] || !on[p - W] || !on[p + W])) { const i = p % W, j = (p - i) / W; rim.push([i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]); } }
    const k = c * step, sides = [bx1 - bx0 + 1, by1 - by0 + 1], reach = Math.hypot(...sides) * c, big = Math.max(...sides) * c > long || reach > 1.3 * long, hook = !hole && reach > long * 0.45 && cellsIn / hull(rim) < 0.56;
    if (!hole && !big && !hook || cellsIn < 12) continue;
    const full = on.map((v, p) => v || !out[p] ? 1 : 0), area = cellsIn * k * k, seen = new Int32Array(W * H), tries: { a: number; at: number; t0: number; t1: number; rough: number }[] = []; let mark = 0, best: typeof tries[number] | null = null, least0 = Infinity;
    for (let turn = 0; turn < 16; turn++) {
      const a = Math.PI * (turn + 0.5) / 16, ux = Math.cos(a), uy = Math.sin(a), R = Math.hypot(W, H) / 2, every = Math.max(1, Math.min(W, H) / 26);
      for (let at = -R; at <= R; at += every) {
        const X = W / 2 - uy * at, Y = H / 2 + ux * at; let t0: number | null = null, inHole = 0, bare = 0;
        for (let t = -R; t <= R + 1; t += 0.7) {
          const i = Math.floor(X + ux * t), j = Math.floor(Y + uy * t), p = i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1, inside = p >= 0 && full[p] && t < R;
          if (inside) { if (t0 === null) { t0 = t; inHole = bare = 0; } if (on[p]) bare++; else inHole++; continue; }
          if (t0 === null) continue;
          const from = t0, to = t; t0 = null; if (bare < 2 || hole && !inHole) continue;
          tries.push({ a, at, t0: from, t1: to, rough: bare * 0.7 * k / Math.sqrt(area) });
        }
      }
    }
    // The shortest first: once one is good, those that are longer than its whole score need not be looked at.
    for (const one of tries.sort((p, q) => p.rough - q.rough)) {
      const { a, at, t0: from, t1: to, rough } = one, ux = Math.cos(a), uy = Math.sin(a), X = W / 2 - uy * at, Y = H / 2 + ux * at; if (rough >= least0) break;
      // How much lies on one side: filled from a cell beside the seam, without stepping over it.
      mark++; let count = 0, side = 0; const over = (i0: number, j0: number, i1: number, j1: number) => { const s0 = (i0 + 0.5 - X) * -uy + (j0 + 0.5 - Y) * ux, s1 = (i1 + 0.5 - X) * -uy + (j1 + 0.5 - Y) * ux; if (s0 > 0 === s1 > 0) return false; const f = s0 / (s0 - s1), t = (i0 + 0.5 + (i1 - i0) * f - X) * ux + (j0 + 0.5 + (j1 - j0) * f - Y) * uy; return t > from - 1.2 && t < to + 1.2; };
      for (let t = from + 0.7; t < to && !side; t += 0.7) { const i = Math.floor(X + ux * t - uy * 1.1), j = Math.floor(Y + uy * t + ux * 1.1); if (i > 0 && j > 0 && i < W && j < H && full[j * W + i]) side = j * W + i; }
      if (!side) continue; const st = [side]; seen[side] = mark;
      while (st.length) { const p = st.pop()!, i = p % W, j = (p - i) / W; if (on[p]) count++; for (let d = 0; d < 4; d++) { const x = i + (d === 0 ? 1 : d === 1 ? -1 : 0), y = j + (d === 2 ? 1 : d === 3 ? -1 : 0), q = y * W + x; if (full[q] && seen[q] !== mark && !over(i, j, x, y)) { seen[q] = mark; st.push(q); } } }
      const less = Math.min(count, cellsIn - count), lean = 1 - 2 * less / cellsIn; if (less * k * k < Math.max(least * 1.2, area * 0.1)) continue;
      const score = rough + 0.55 * lean * lean; if (score < least0) { least0 = score; best = one; }
    }
    if (!best) continue;
    // The same seam on the fine board: everything of the piece on the far side of it, as far as can be reached.
    const { a, at, t0, t1 } = best, ux = Math.cos(a), uy = Math.sin(a), X = bx0 + (W / 2 - uy * at - 1) * step, Y = by0 + (H / 2 + ux * at - 1) * step, s = (i: number, j: number) => (i + 0.5 - X) * -uy + (j + 0.5 - Y) * ux, tOf = (i: number, j: number) => ((i + 0.5 - X) * ux + (j + 0.5 - Y) * uy) / step;
    const parts = new Int32Array((bx1 - bx0 + 1) * (by1 - by0 + 1)).fill(-1), w = bx1 - bx0 + 1, made: number[][] = [];
    for (let j = by0; j <= by1; j++) for (let i = bx0; i <= bx1; i++) {
      const p = (j - by0) * w + i - bx0; if (lab[j * nx + i] !== n || parts[p] >= 0) continue;
      const id = made.length, list = [p]; parts[p] = id;
      for (let h = 0; h < list.length; h++) { const q = list[h], x = q % w + bx0, y = Math.floor(q / w) + by0; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (u < bx0 || v < by0 || u > bx1 || v > by1 || lab[v * nx + u] !== n) continue; const o = (v - by0) * w + u - bx0; if (parts[o] >= 0) continue; if (s(x, y) > 0 !== s(u, v) > 0) { const t = (tOf(x, y) + tOf(u, v)) / 2; if (t > t0 - 1.5 && t < t1 + 1.5) continue; } parts[o] = id; list.push(o); } }
      made.push(list);
    }
    if (made.length < 2) continue;
    made.sort((a, b) => b.length - a.length).forEach((list, m) => {
      const id = m ? stones.push(stones[n]) - 1 : n, b = [1e9, 1e9, -1, -1]; size[id] = list.length;
      for (const q of list) { const x = q % w + bx0, y = Math.floor(q / w) + by0; lab[y * nx + x] = id; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
      room[id] = b; go.push(id);
    });
  }
  g.lab = lab; g.stones = stones;
}

// ---------------------------------------------------------------- the lines
/** The curve that a hand would draw through a line of steps: cubic pieces that stay within `off` of all of them and go on smoothly from one to the next
 *  (P. J. Schneider's way, Graphics Gems, 1990). Fewer and longer pieces are calmer than any smoothing of the steps. */
function fair(q: P[], off: number): { points: P[]; /** Which step each lies at. */ step: number[] } {
  const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]], one = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l]; }, dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1], out: P[] = [q[0]], step = [0], put = (p: P, k: number) => { out.push(p); step.push(k); };
  // The way a line sets out is read some steps on, because one step only goes along the board.
  const way = (k: number, d: 1 | -1, a: number, b: number): P => { const s: P = [0, 0]; for (let n = 2; n <= 7; n++) { const p = q[Math.min(b, Math.max(a, k + d * n))], v = sub(p, q[k]); s[0] += v[0]; s[1] += v[1]; } return one(s); };
  const bez = (c: P[], t: number): P => { const u = 1 - t, [a, b, e, f] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [a * c[0][0] + b * c[1][0] + e * c[2][0] + f * c[3][0], a * c[0][1] + b * c[1][1] + e * c[2][1] + f * c[3][1]]; };
  const fit = (a: number, b: number, t1: P, t2: P): void => {
    const A = q[a], B = q[b], l = Math.hypot(...sub(B, A)); if (b - a < 2) { put(B, b); return; }
    // A straight line first: it is what is meant when it is near enough.
    let far = 0; for (let k = a + 1; k < b; k++) far = Math.max(far, Math.abs((B[0] - A[0]) * (q[k][1] - A[1]) - (B[1] - A[1]) * (q[k][0] - A[0])) / (l || 1)); if (l > 0 && far <= off * 0.9) { put(B, b); return; }
    let u = [0]; for (let k = a + 1; k <= b; k++) u.push(u.at(-1)! + Math.hypot(...sub(q[k], q[k - 1]))); const sum = u.at(-1)!; u = u.map(v => v / sum);
    let at = a, worst = 0;
    for (let turn = 0; turn < 5; turn++) {
      let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0; for (let k = a; k <= b; k++) { const t = u[k - a], v = 1 - t, b1 = 3 * v * v * t, b2 = 3 * v * t * t, b0 = v * v * v + b1, b3 = t * t * t + b2, m: P = [t1[0] * b1, t1[1] * b1], n: P = [t2[0] * b2, t2[1] * b2], d: P = [q[k][0] - A[0] * b0 - B[0] * b3, q[k][1] - A[1] * b0 - B[1] * b3]; c00 += dot(m, m); c01 += dot(m, n); c11 += dot(n, n); x0 += dot(m, d); x1 += dot(n, d); }
      const det = c00 * c11 - c01 * c01; let m = det ? (x0 * c11 - x1 * c01) / det : 0, n = det ? (c00 * x1 - c01 * x0) / det : 0; if (m < l * 0.05 || n < l * 0.05 || m > sum * 1.2 || n > sum * 1.2) m = n = Math.max(l, sum * 0.5) / 3;
      const c: P[] = [A, [A[0] + t1[0] * m, A[1] + t1[1] * m], [B[0] + t2[0] * n, B[1] + t2[1] * n], B]; worst = 0;
      for (let k = a + 1; k < b; k++) { const p = bez(c, u[k - a]), d = Math.hypot(p[0] - q[k][0], p[1] - q[k][1]); if (d > worst) { worst = d; at = k; } }
      if (worst <= off) { const steps = Math.max(3, Math.ceil(sum / 2)); for (let i = 1; i <= steps; i++) put(i === steps ? B : bez(c, i / steps), a + (b - a) * i / steps); return; }
      if (worst > off * 4) break;
      u = u.map((t, i) => { if (!i || i === u.length - 1) return t; const p = bez(c, t), v = 1 - t, e = sub(p, q[a + i]), d1: P = [0, 1].map(k => 3 * (v * v * (c[1][k] - c[0][k]) + 2 * v * t * (c[2][k] - c[1][k]) + t * t * (c[3][k] - c[2][k]))) as P, d2: P = [0, 1].map(k => 6 * (v * (c[2][k] - 2 * c[1][k] + c[0][k]) + t * (c[3][k] - 2 * c[2][k] + c[1][k]))) as P, z = dot(d1, d1) + dot(e, d2); return z ? Math.min(1, Math.max(0, t - dot(e, d1) / z)) : t; });
    }
    at = Math.min(b - 1, Math.max(a + 1, at)); const f = way(at, 1, a, b), w = way(at, -1, a, b), mid = one(sub(f, w)); fit(a, at, t1, [-mid[0], -mid[1]]); fit(at, b, mid, t2);
  };
  // Corners first: a point stays a point, and only what lies between two of them is drawn as a curve.
  const n = q.length, turn = q.map((_, k) => { if (k < 3 || k > n - 4) return 0; const a = way(k, -1, 0, n - 1), b = way(k, 1, 0, n - 1); return Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(a, b)))); }), cut = [0];
  // At a corner the line turns in one spot; on a small round thing it turns as much a few steps further on.
  const round = (k: number) => { const beside = [k - 5, k + 5].filter(i => i >= 3 && i <= n - 4); return beside.length > 0 && beside.reduce((t, i) => t + turn[i], 0) / beside.length > 0.72 * turn[k]; };
  for (let k = 3; k < n - 3; k++) if (turn[k] > 0.87 && k - cut.at(-1)! > 4 && !round(k)) { let top = true; for (let i = Math.max(0, k - 5); i <= Math.min(n - 1, k + 5); i++) if (turn[i] > turn[k] || turn[i] === turn[k] && i < k) top = false; if (top) cut.push(k); }
  cut.push(n - 1);
  // Between corners each point becomes the mean of those round it, evenly far to both sides, so that the steps of a gentle slope are gone before a line is laid through them.
  const steps = q; q = steps.map((p, k): P => { const a = cut.findLast(c => c <= k)!, b = cut.find(c => c >= k)!, r = Math.min(k - a, b - k, 6); if (!r) return p; const s: P = [0, 0]; for (let i = k - r; i <= k + r; i++) { s[0] += steps[i][0]; s[1] += steps[i][1]; } return [s[0] / (2 * r + 1), s[1] / (2 * r + 1)]; });
  for (let i = 0; i + 1 < cut.length; i++) fit(cut[i], cut[i + 1], way(cut[i], 1, cut[i], cut[i + 1]), way(cut[i + 1], -1, cut[i], cut[i + 1]));
  return { points: out, step };
}

/** The pieces of the board with their outlines, each joint drawn once. Where one ends against another, that other runs on undisturbed and the first is led to it. */
function trace(g: Sheet): Piece[] {
  const { nx, ny } = g, V = nx + 1, whole = g.split(g.lab), { lab } = whole, stones = whole.of.map(n => g.stones[n]), at = (i: number, j: number) => i < 0 || j < 0 || i >= nx || j >= ny ? -1 : lab[j * nx + i], to = [1, V, -1, -V];
  const side = (v: number, d: number): [number, number] => { const i = v % V, j = (v - i) / V; return d === 0 ? [at(i, j - 1), at(i, j)] : d === 1 ? [at(i, j), at(i - 1, j)] : d === 2 ? [at(i - 1, j), at(i - 1, j - 1)] : [at(i - 1, j - 1), at(i, j - 1)]; };
  const ways = new Uint8Array(V * (ny + 1)), rimX = (v: number) => v % V === 0 || v % V === nx, rimY = (v: number) => v < V || v >= V * ny, bits = (v: number) => [0, 1, 2, 3].filter(d => ways[v] >> d & 1), active: number[] = [];
  for (let v = 0; v < ways.length; v++) { for (let d = 0; d < 4; d++) { const [a, b] = side(v, d); if (a !== b) ways[v] |= 1 << d; } if (ways[v]) active.push(v); }
  const node = (v: number) => bits(v).length > 2 || rimX(v) && rimY(v), lines: { v: number[]; left: number; right: number; rim: boolean }[] = [], seen = new Set<number>();
  const walk = (v: number, d: number) => { const [left, right] = side(v, d), path = [v]; let p = v, e = d; for (;;) { seen.add(p * 4 + e); const q = p + to[e]; seen.add(q * 4 + (e + 2) % 4); path.push(q); p = q; if (node(p) || p === v) break; e = bits(p).find(x => x !== (e + 2) % 4)!; } lines.push({ v: path, left, right, rim: left < 0 || right < 0 }); };
  for (const v of active) if (node(v)) for (const d of bits(v)) if (!seen.has(v * 4 + d)) walk(v, d);
  for (const v of active) for (const d of bits(v)) if (!seen.has(v * 4 + d)) walk(v, d);
  // Which two lines go on into one another at each node: the straightest pair, if it is nearly straight.
  const ends = new Map<number, { line: number; first: boolean }[]>(), next = new Map<string, { line: number; first: boolean }>(), name = (e: { line: number; first: boolean }) => `${e.line}${e.first ? 'a' : 'b'}`;
  lines.forEach((l, n) => { if (l.rim) return; for (const first of [true, false]) { const v = first ? l.v[0] : l.v.at(-1)!; if (node(v)) ends.set(v, [...ends.get(v) ?? [], { line: n, first }]); } });
  const far = (e: { line: number; first: boolean }): P => { const { v } = lines[e.line], k = Math.min(v.length - 1, 9), n = e.first ? v[0] : v.at(-1)!, m = e.first ? v[k] : v[v.length - 1 - k], i = m % V - n % V, j = Math.floor(m / V) - Math.floor(n / V), l = Math.hypot(i, j) || 1; return [i / l, j / l]; };
  for (const [v, e] of ends) { if (rimX(v) || rimY(v)) continue; const free = [...e]; for (;;) { let least = -0.82, pair: number[] | null = null; for (let a = 0; a < free.length; a++) for (let b = a + 1; b < free.length; b++) { if (free[a].line === free[b].line) continue; const [p, q] = [far(free[a]), far(free[b])], c = p[0] * q[0] + p[1] * q[1]; if (c < least) { least = c; pair = [a, b]; } } if (!pair) break; const [a, b] = pair.map(k => free[k]); next.set(name(a), b); next.set(name(b), a); break; } }
  const chains: { steps: { line: number; back: boolean }[]; points: P[]; at: Map<number, number> /* where each node lies in its points */ }[] = [], used = new Set<number>(), spot = new Map<number, P>();
  for (let n = 0; n < lines.length; n++) {
    if (used.has(n) || lines[n].rim) continue;
    // Back to where the line begins, then along it.
    let e = { line: n, first: true }; const met = new Set([n]); for (;;) { const b = next.get(name(e)); if (!b || met.has(b.line)) break; met.add(b.line); e = { line: b.line, first: !b.first }; }
    const steps: { line: number; back: boolean }[] = []; let o: { line: number; first: boolean } | undefined = e; while (o && !used.has(o.line)) { used.add(o.line); steps.push({ line: o.line, back: !o.first }); o = next.get(name({ line: o.line, first: !o.first })); }
    const v: number[] = []; const nodes: [number, number][] = []; for (const s of steps) { const l = s.back ? [...lines[s.line].v].reverse() : lines[s.line].v; if (v.length) { nodes.push([l[0], v.length - 0.5]); v.push(...l.slice(1)); } else v.push(...l); }
    // The middles of the steps lie nearer to the line that was meant than their corners do.
    const grid = (k: number): P => [k % V, Math.floor(k / V)], raw: P[] = [grid(v[0])]; for (let k = 0; k + 1 < v.length; k++) { const [a, b] = [grid(v[k]), grid(v[k + 1])]; raw.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); } raw.push(grid(v.at(-1)!));
    // An end lies on one side of its step or the other; the line that comes in says where it should be.
    for (const [k, last] of [[v[0], false], [v.at(-1)!, true]] as const) if (v[0] !== v.at(-1) && raw.length > 14) { const at = (i: number) => raw[last ? raw.length - 1 - i : i], mean = (a: number, b: number): P => { const s: P = [0, 0]; for (let i = a; i < b; i++) { s[0] += at(i)[0]; s[1] += at(i)[1]; } return [s[0] / (b - a), s[1] / (b - a)]; }, m = mean(1, 7), o = mean(7, 13), g0 = at(0), p: P = [m[0] + (m[0] - o[0]) * 0.58, m[1] + (m[1] - o[1]) * 0.58]; if (rimX(k)) p[0] = g0[0]; if (rimY(k)) p[1] = g0[1]; if (Math.hypot(p[0] - g0[0], p[1] - g0[1]) < 1.3) { raw[last ? raw.length - 1 : 0] = p; if (rimX(k) || rimY(k)) spot.set(k, p); } }
    const { points, step } = fair(raw, 0.55), at = new Map<number, number>();
    for (const [k, on] of nodes) { const p = grid(k); let best = 0, where: P = points[0], d = Infinity; for (let i = 0; i + 1 < points.length; i++) { if (step[i] > on + 6 || step[i + 1] < on - 6) continue; const [a, b] = [points[i], points[i + 1]], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, e = Math.hypot(x - p[0], y - p[1]); if (e < d) { d = e; best = i; where = [x, y]; } } points.splice(best + 1, 0, where); step.splice(best + 1, 0, on); for (const [n, i] of at) if (i > best) at.set(n, i + 1); at.set(k, best + 1); }
    chains.push({ steps, points, at });
  }
  const endsOf = (c: typeof chains[number]) => { const a = c.steps[0], b = c.steps.at(-1)!; return [a.back ? lines[a.line].v.at(-1)! : lines[a.line].v[0], b.back ? lines[b.line].v[0] : lines[b.line].v.at(-1)!]; };
  for (const c of chains) for (const [k, i] of c.at) spot.set(k, c.points[i]);
  // A line that ends on another is led to where that one runs now, over its last bit, so that it does not bend there.
  for (let turn = 0; turn < 4; turn++) for (const c of chains) {
    const [a, b] = endsOf(c); if (a === b && !node(a)) continue;
    for (const [k, last] of [[a, false], [b, true]] as const) { const want = spot.get(k) ?? [k % V, Math.floor(k / V)], tip = last ? c.points.at(-1)! : c.points[0], dx = want[0] - tip[0], dy = want[1] - tip[1]; if (Math.hypot(dx, dy) < 1e-9) continue; c.points = c.points.map((p, i): P => { const d = Math.hypot(p[0] - tip[0], p[1] - tip[1]), f = i === (last ? c.points.length - 1 : 0) ? 1 : Math.max(0, 1 - d / 12); return [p[0] + dx * f, p[1] + dy * f]; }); }
    for (const [k, i] of c.at) spot.set(k, c.points[i]);
  }
  const inch = ([x, y]: P): P => [Math.min(g.w / 2, Math.max(-g.w / 2, x * g.cx - g.w / 2)), Math.min(g.h / 2, Math.max(-g.h / 2, y * g.cy - g.h / 2))], drawn = new Map<number, P[]>();
  for (const c of chains) { const [a, b] = endsOf(c), cutAt = [0, ...c.steps.slice(1).map(s => c.at.get(s.back ? lines[s.line].v.at(-1)! : lines[s.line].v[0])!), c.points.length - 1]; c.steps.forEach((s, n) => { const part = c.points.slice(cutAt[n], cutAt[n + 1] + 1), from = s.back ? lines[s.line].v.at(-1)! : lines[s.line].v[0], end = s.back ? lines[s.line].v[0] : lines[s.line].v.at(-1)!; if (part.length > 1 || a !== b) { const fix = (k: number, p: P): P => spot.get(k) ?? (node(k) ? [k % V, Math.floor(k / V)] : p); part[0] = fix(from, part[0]); part[part.length - 1] = fix(end, part.at(-1)!); } drawn.set(s.line, (s.back ? part.reverse() : part).map(inch)); }); }
  lines.forEach((l, n) => { if (l.rim) drawn.set(n, [l.v[0], l.v.at(-1)!].map(k => inch(spot.get(k) ?? [k % V, Math.floor(k / V)]))); });
  const starts = stones.map(() => new Map<number, { end: number; p: P[] }[]>()), add = (l: number, from: number, end: number, p: P[]) => { if (l >= 0) starts[l].set(from, [...starts[l].get(from) ?? [], { end, p }]); };
  lines.forEach((l, n) => { const p = drawn.get(n)!; add(l.right, l.v[0], l.v.at(-1)!, p); add(l.left, l.v.at(-1)!, l.v[0], [...p].reverse()); });
  const area = (p: P[]) => Math.abs(p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - y * u; }, 0)) / 2;
  return stones.map((s, l) => { let best: P[] = []; const of = starts[l]; while (of.size) { const first = of.keys().next().value!, ring: P[] = []; let n = first; do { const list = of.get(n)!, e = list.pop()!; if (!list.length) of.delete(n); ring.push(...e.p.slice(0, -1)); n = e.end; } while (n !== first && of.has(n)); if (area(ring) > area(best)) best = ring; } return { s, p: best, a: area(best) }; }).filter(q => q.p.length > 2).sort((a, b) => b.a - a.a).map(({ s, p }) => ({ s, p }));
}

/** Turns a picture into pieces of stone. Fails in words. */
export function pictureInStone(img: Pixels, ask: PictureAsk): PictureStone {
  const { width, height, detail } = ask, most = Math.round(Math.min(STONES_TO, Math.max(STONES_FROM, ask.stones)));
  if (!(img.width >= 16 && img.height >= 16)) throw new PictureError('The picture has too few pixels to cut from. Use one of at least 300 on its long side.');
  if (Math.min(width, height) < LEAST_SIDE - 0.1 || Math.max(width, height) > MOST_SIDE + 0.1) throw new PictureError('A picture in stone measures 6 in to 12 ft (150 to 3650 mm) a side. Lay a larger one in panels.');
  const w = Math.round(width / MM_PER_IN * 1000) / 1000, h = Math.round(height / MM_PER_IN * 1000) / 1000, u = unit(w, h), rule = RULES[detail];
  // The board has cells of about 1/10 in. A small picture is drawn larger on it and made small again, so that an eye of half an inch is still round.
  const big = Math.min(2.5, Math.max(1, Math.sqrt(CELLS / (w * h * 100)))), g = new Sheet(w * big, h * big), { nx, ny } = g, wide = rule.wide * Math.max(1, u) * big, least = rule.least * Math.max(0.8, u) ** 2 * big * big, N = nx * ny;
  const rgb = cells(img, nx, ny, w / h), lab = new Float32Array(N * 3); for (let p = 0; p < N; p++) lab.set(labOf(hex(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2])), p * 3);
  const at = (p: number): Lab => [lab[p * 3], lab[p * 3 + 1], lab[p * 3 + 2]], flat = new Uint8Array(N); let calm = 0;
  // The soft edge between two colors is a color of neither, so it has no say in which colors there are.
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * nx + i, c = at(p); if ((!i || gap(c, at(p - 1)) < 7) && (!j || gap(c, at(p - nx)) < 7) && (i === nx - 1 || gap(c, at(p + 1)) < 7) && (j === ny - 1 || gap(c, at(p + nx)) < 7)) { flat[p] = 1; calm++; } }
  if (calm < N * 0.1) flat.fill(1);
  // How shaded it is is asked of all the colors it could have: that the user wants only three stones is no fault of the picture.
  const mid = fewColors(lab, flat, most), all = most < STONES_TO ? fewColors(lab, flat, STONES_TO) : mid, sure = new Uint8Array(N), first = new Int32Array(N); let shading = 0, counted = 0;
  for (let p = 0; p < N; p++) { const c = at(p), k = nearestOf(mid, c), d = gap(c, mid[k]); first[p] = k; if (flat[p]) { shading += all === mid ? d : gap(c, all[nearestOf(all, c)]); counted++; } if (flat[p] || d < 9) sure[p] = 1; }
  const near = g.nearest(sure), share = mid.map(() => 0); for (let p = 0; p < N; p++) { const q = p + near.dy[p] * nx + near.dx[p]; g.lab[p] = first[q]; share[first[q]]++; }
  // Edges are where nothing is flat. In a photo they are everywhere, and that counts as shading too.
  shading = shading / Math.max(1, counted) + 14 * Math.max(0, 1 - calm / N - 0.3);
  const picked = pickStones(mid.map((c, k) => ({ c, share: share[k] / N })), ask.among?.length ? ask.among : Object.entries(MAT).map(([stone, m]) => ({ stone, color: m.c }))); g.stones = picked.map(s => s.stone);
  // Colors that have to share a stone are one piece where they touch.
  const same = g.stones.map(s => g.stones.indexOf(s)); g.lab = g.lab.map(l => same[l]);
  // Crumbs before the lines are widened, or every speck would be. What is lost is counted over whole patches: the soft edges of a drawing are none.
  const before = g.lab.slice(), patches = g.split(before); let crumbs = 0; const few = least / g.cx / g.cy; for (const s of patches.size) if (s < few) crumbs += s;
  const widened = widen(g, wide); sound(g, wide, least);
  // No longer than an inlay's pieces may be by themselves (12 in), or the engine would divide them once more in its own way.
  seams(g, Math.min(11.8, rule.long * Math.max(0.8, u)) * big, least);
  g.mend(least * 0.3);
  const pieces = trace(g).map(({ s, p }): Piece => ({ s, p: p.map(([x, y]): P => [x / big, y / big]) })); if (!pieces.length) throw new PictureError('Nothing is left of this picture in stone.');
  const lost = crumbs / N, over = (l: { lost: number; shading: number }) => lost > l.lost || shading > l.shading, now = new Map<string, number>(); for (const q of pieces) { const a = Math.abs(q.p.reduce((s, [x, y], i) => { const [c, d] = q.p[(i + 1) % q.p.length]; return s + x * d - c * y; }, 0)) / 2; now.set(q.s, (now.get(q.s) ?? 0) + a); }
  const mean = mid.map((_, k) => { const s = [0, 0, 0, 0]; for (let p = 0; p < N; p++) if (flat[p] && first[p] === k) { s[3]++; for (let d = 0; d < 3; d++) s[d] += rgb[p * 3 + d]; } return s[3] ? hex(s[0] / s[3], s[1] / s[3], s[2] / s[3]) : '#888888'; });
  return {
    design: design('my-picture', w, h, ask.name ? `${ask.name}, in stone` : 'A picture in stone', pieces), pieces: pieces.length, lost, shading, widened,
    stones: picked.flatMap((s, k) => same[k] === k && now.has(s.stone) ? [{ stone: s.stone, from: mean[k], share: now.get(s.stone)! / w / h, off: gap(labOf(s.color), mid[k]) }] : []).sort((a, b) => b.share - a.share),
    verdict: over(LIMITS.unfit) ? 'unfit' : over(LIMITS.poor) ? 'poor' : 'good',
  };
}
