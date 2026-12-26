// The hand that draws our murals: flat fills, a second tone laid over half a form, pulls of a loaded brush, and outlines that swell and thin. Nothing is left to chance: the same numbers give the same drawing.
import { chance } from './tileBrush.ts';

export type Pt = [number, number];
/** A part no joint may cut, as shares of the picture. */
export type Spot = { name: string; box: [number, number, number, number] };
/** The joints under the picture, in its own units: the size of a tile with its joint, and where one begins. */
export type Grid = { step: Pt; from: Pt };
const n = (v: number) => String(Math.round(v * 10) / 10 + 0), TAU = Math.PI * 2;
export const polar = (p: Pt, a: number, r: number): Pt => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];
export const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Points on a curve through all of these. */
export function through(p: Pt[], each = 6): Pt[] {
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))], out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < each; k++) { const t = k / each, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)) as Pt); }
  return [...out, p.at(-1)!];
}
/** A smooth closed outline through these points, written short: each step from the last one, in tenths. */
export function smooth(p: Pt[]): string {
  const k = p.length, at = (i: number) => p[(i + k) % k], r = (v: number) => Math.round(v * 10), short = (v: number) => String(v / 10).replace(/^(-?)0\./, '$1.'); let x = r(p[0][0]), y = r(p[0][1]), d = `M${x / 10} ${y / 10}`;
  const to = (...v: number[]) => v.map((q, i) => { const t = short(r(q) - (i % 2 ? y : x)); return i && !t.startsWith('-') ? ` ${t}` : t; }).join('');
  for (let i = 0; i < k; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)], end = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]]; d += i ? `s${to(...end)}` : `c${to(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, ...end)}`; x = r(c[0]); y = r(c[1]); }
  return d + 'z';
}
/** The outline moved out by `by` of the way it looks there. */
export function grow(p: Pt[], by: (nx: number, ny: number, i: number) => number): Pt[] {
  const turn = p.reduce((t, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return t + x * v - u * y; }, 0) > 0 ? 1 : -1;
  return p.map(([x, y], i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = turn * (b[1] - a[1]) / l, ny = -turn * (b[0] - a[0]) / l, r = by(nx, ny, i); return [x + nx * r, y + ny * r]; });
}
export type Leaf = { wide?: number; bend?: number; lit: string; deep: string; rib?: string; ink?: string; line?: number; /** Where it is widest, from 0 at the stalk to 1. */ belly?: number; /** The second tone lies on this side. */ side?: 1 | -1; teeth?: number };

export class Hand {
  out: string[] = []; spots: Spot[] = []; private at = 0;
  w: number; h: number; private seed: number; private grid: Grid | null;
  constructor(w: number, h: number, seed: number, grid: Grid | null = null) { this.w = w; this.h = h; this.seed = seed; this.grid = grid; }
  rnd() { return chance(this.seed, this.at++); }
  of(a: number, b: number) { return a + this.rnd() * (b - a); }
  fill(p: Pt[], color: string) { this.out.push(`<path d="${smooth(p)}" fill="${color}"/>`); }
  /** One pull of the brush through these points: it swells where it is pressed and lifts at the ends. `start` and `end` are shares of the full width. */
  pull(points: Pt[], wide: number, color: string, start = 0.15, end = 0.05, each = 3) {
    const p = points.length > 2 ? through(points, wide < 9 ? Math.min(2, each) : each) : [points[0], mix(points[0], points[1], 0.33), mix(points[0], points[1], 0.67), points[1]], left: Pt[] = [], right: Pt[] = [], k = p.length - 1;
    p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(k, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = i / k, base = start + (end - start) * t, r = wide / 2 * (base + (1 - base) * Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.04))) ** 0.8) * this.of(0.88, 1.12), nx = -(b[1] - a[1]) / l * r, ny = (b[0] - a[0]) / l * r; left.push([q[0] + nx, q[1] + ny]); right.push([q[0] - nx, q[1] - ny]); });
    this.fill([...left, ...right.reverse()], color);
  }
  /** A form with a line round it that is heavy below on the right and almost gone above on the left. */
  lined(p: Pt[], color: string, ink: string, line: number) { this.fill(grow(p, (x, y, i) => line * (0.62 + 0.5 * (x * 0.6 + y * 0.8) + 0.22 * Math.sin(i * 1.9))), ink); this.fill(p, color); }
  /** A round form, a little uneven. */
  round(c: Pt, r: number, uneven = 0.05, count = 12, squash = 1, turn = 0): Pt[] { return Array.from({ length: count }, (_, i) => { const a = i / count * TAU, q = r * (1 + this.of(-uneven, uneven)), x = Math.cos(a) * q, y = Math.sin(a) * q * squash; return [c[0] + x * Math.cos(turn) - y * Math.sin(turn), c[1] + x * Math.sin(turn) + y * Math.cos(turn)]; }); }
  dot(c: Pt, r: number, color: string) { this.fill(this.round(c, r, 0.08, 6), color); }
  /** A leaf along a bent spine: the lit form, the deep half over it, the rib left light. Gives back its spine. */
  leaf(p: Pt, a: number, long: number, { wide = 0.3, bend = 0, lit, deep, rib, ink, line = 4, belly = 0.42, side = 1, teeth = 0 }: Leaf): Pt[] {
    const k = 9, spine: Pt[] = [p]; for (let i = 1; i <= k; i++) spine.push(polar(spine[i - 1], a + bend * (i / k - 0.3), long / k));
    const pow = Math.log(0.5) / Math.log(belly), half = (t: number) => long * wide / 2 * Math.sin(Math.PI * Math.min(1, t) ** pow) ** 0.85, edge = (s: number, from: number, to: number, share = 1) => { const out: Pt[] = []; for (let i = from; i <= to; i++) { const u = spine[Math.max(0, i - 1)], v = spine[Math.min(k, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, w = half(i / k) * share * s * (1 + (teeth && i % 2 ? -teeth : teeth ? teeth * 0.6 : 0)); out.push([spine[i][0] - (v[1] - u[1]) / l * w, spine[i][1] + (v[0] - u[0]) / l * w]); } return out; };
    const whole = [p, ...edge(1, 1, k - 1, this.of(0.88, 1.1)), spine[k], ...edge(-1, 1, k - 1, this.of(0.88, 1.1)).reverse()]; if (ink) this.lined(whole, lit, ink, line); else this.fill(whole, lit);
    this.fill([spine[0], ...edge(side, 1, k - 1, 0.94), spine[k], ...edge(side, 1, k - 1, this.of(0.04, 0.14)).reverse()], deep);
    if (rib) this.pull([spine[0], spine[3], spine[6], spine[8]], Math.max(1.6, long * wide * 0.075), rib, 0.7, 0.1, 2);
    return spine;
  }
  /** The place nearest to `p` where a round of `r` lies inside one tile, so that no joint runs through it; `p` itself where that is not known or not possible. */
  clear(p: Pt, r: number): Pt {
    if (!this.grid) return p; const { step, from } = this.grid;
    return p.map((v, i) => { const s = step[i], o = ((v - from[i]) % s + s) % s, room = r + s * 0.03; return 2 * room >= s ? v : v + Math.max(room, Math.min(s - room, o)) - o; }) as Pt;
  }
  keep(name: string, c: Pt, r: number) { const [x, y] = [c[0] - r, c[1] - r].map(v => Math.max(0, v)), box: Spot['box'] = [x / this.w, y / this.h, Math.min(2 * r, this.w - x) / this.w, Math.min(2 * r, this.h - y) / this.h]; if (box[2] > 0 && box[3] > 0) this.spots.push({ name, box: box.map(v => Math.round(v * 1e4) / 1e4) as Spot['box'] }); }
  svg(paper: string) { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(this.w)} ${n(this.h)}"><rect width="${n(this.w)}" height="${n(this.h)}" fill="${paper}"/>${this.out.join('')}</svg>`; }
}

/** A small bird on a twig, its feet at `foot`, `long` from beak to tail, looking right (1) or left (-1); `tip` leans it forward. The head is moved off a joint when that can be done. */
export function bird(b: Hand, foot: Pt, long: number, side: 1 | -1, tip: number, c: { ink: string; coat: string; pale: string; breast: string; white: string }, name: string): Pt {
  const k = long / 150, place = (o: Pt) => (x: number, y: number): Pt => { const u = x * Math.cos(tip) - y * Math.sin(tip), v = x * Math.sin(tip) + y * Math.cos(tip); return [o[0] + u * side * k, o[1] + v * k]; };
  const was = place(foot)(38, -66), to = b.clear(was, 25 * k), at: Pt = [foot[0] + to[0] - was[0], foot[1] + to[1] - was[1]], q = place(at), r = (list: Pt[]) => list.map(([x, y]) => q(x, y));
  // Tail behind, three feathers.
  b.pull(r([[-22, -16], [-52, 2], [-84, 24]]), 13 * k, c.ink, 0.8, 0.5); b.pull(r([[-22, -20], [-54, -4], [-92, 14]]), 12 * k, c.coat, 0.8, 0.45); b.pull(r([[-30, -14], [-56, 1], [-80, 14]]), 2.4 * k, c.pale);
  const body = r([[54, -66], [50, -80], [36, -86], [20, -80], [6, -62], [-14, -42], [-30, -20], [-26, -6], [-8, 2], [14, 0], [34, -14], [46, -36], [51, -54]]);
  b.lined(body, c.pale, c.ink, 3.4 * k);
  b.fill(r([[50, -58], [47, -38], [35, -15], [15, -2], [-2, -1], [10, -16], [24, -32], [32, -48], [40, -58]]), c.breast);
  b.fill(r([[53, -68], [49, -80], [36, -86], [20, -80], [5, -61], [-4, -52], [12, -54], [26, -62], [36, -70]]), c.coat);
  // The folded wing: a shoulder and long feathers over it, dark and light by turns.
  b.fill(r([[22, -56], [6, -54], [-14, -38], [-34, -16], [-46, 2], [-24, -4], [0, -12], [18, -28], [26, -44]]), c.coat);
  for (const [i, [y, x]] of ([[-44, -58], [-34, -50], [-24, -40]] as Pt[]).entries()) { b.pull(r([[14 - i * 3, y], [-14, y + 18], [x, 8 - i * 1]]), 9 * k, i % 2 ? c.coat : c.ink, 0.5, 0.1); b.pull(r([[8 - i * 3, y + 3], [-12, y + 18], [x + 18, 1 - i]]), 1.8 * k, c.pale); }
  for (const [x, y] of [[17, -48], [10, -42], [18, -40], [11, -34]] as Pt[]) b.pull([q(x + 4, y - 3), q(x, y), q(x - 6, y + 4)], 3 * k, c.ink);
  b.pull(r([[54, -70], [47, -69], [36, -66], [24, -60]]), 5.5 * k, c.ink, 0.4, 0.1); b.fill(r([[52, -73], [69, -65], [52, -62], [54, -67]]), c.ink);
  b.dot(q(43, -73), 5 * k, c.white); b.dot(q(43.6, -73), 3.3 * k, c.ink); b.dot(q(44.8, -74.4), 1.1 * k, c.white);
  for (const x of [-2, 11]) { b.pull(r([[x, -3], [x + 2, 5], [x + 1, 13]]), 3.2 * k, c.ink, 0.8, 0.8); b.pull(r([[x - 5, 13], [x + 2, 11], [x + 9, 15]]), 3 * k, c.ink, 0.5, 0.3); }
  b.keep(name, q(41, -71), 20 * k); return at;
}
