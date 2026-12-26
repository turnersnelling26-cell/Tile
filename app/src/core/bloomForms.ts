// The flowers of bloomArt.ts, each put together from petals by rule: ours, from how the flower grows, not from any picture of one.
//
// A flower is drawn upright in its own measure: its foot at 0, 0, y up, about 1 from the foot to its top.
import type { P } from './geoArt.ts';
import { clamp, hash, lerp, smooth } from './pictureArtSheet.ts';

export const RAD = Math.PI / 180;
/** What a petal is in the flower. It says which stones suit it. */
export type Role = 'front' | 'inner' | 'back' | 'skirt' | 'bud' | 'deep' | 'leaf' | /** the darker half of a leaf */ 'shade' | 'stem' | /** the streak up the middle of a petal */ 'flame';
export type Petal = { r: Role; p: P[] };
/** Chance that stays the same for one flower: `rnd(3)` is its third number, 0 to 1, and `off(3, 5)` a number from -5 to 5. */
export type Luck = { rnd: (n: number) => number; off: (n: number, most: number) => number };
export type Flower = (l: Luck) => Petal[];

// ---------------------------------------------------------------- petals
/** Gives an outline soft uneven lobes, `deep` high and about `long` apart, where `much` lets it: petals are smooth at their foot and ruffled at their rim. */
function ruffle(ring: P[], deep: number, long: number, seed: number, much: (x: number, y: number) => number): P[] {
  const n = ring.length, at = [0]; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const turns = Math.max(3, Math.round(at[n] / long)), sign = Math.sign(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % n]; return s + x * b - a * y; }, 0)) || 1;
  return ring.map(([x, y], i): P => {
    const a = ring[(i + n - 2) % n], b = ring[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = at[i] / at[n] * turns, k = Math.floor(t);
    // Lobes of their own height and place: broad and round outward, short and tight inward.
    const u = t - k + 0.22 * Math.sin(2 * Math.PI * t / turns * 3 + seed), lobe = Math.abs(Math.sin(Math.PI * u)) ** 0.75, high = lerp(0.45, 1.25, lerp(hash(seed, k % turns), hash(seed, (k + 1) % turns), t - k)), d = deep * high * (1.7 * lobe - 1) * much(x, y) * sign;
    return [x + (b[1] - a[1]) / l * d, y - (b[0] - a[0]) / l * d];
  });
}
type Form = { /** Broadest here, 0 at the foot and 1 at the tip. */ belly?: number; /** How round the tip is: 1 pointed, 0.4 broad. */ tip?: number; /** Bends to its left by this share of its length. */ bend?: number; ruffled?: number; every?: number; /** A little tip that turns over, to one side. */ hook?: number; seed?: number };
/** A petal that grows from a point, towards `deg` (90 is up). */
export function petal([fx, fy]: P, deg: number, long: number, wide: number, { belly = 0.6, tip = 0.6, bend = 0, ruffled = 0, every = 0.13, hook = 0, seed = 1 }: Form = {}): P[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), p = Math.log(0.5) / Math.log(belly), N = 34, left: P[] = [], right: P[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (1 - Math.cos(Math.PI * i / N)) / 2, half = wide / 2 * Math.sin(Math.PI * t ** p) ** lerp(0.95, tip, smooth(0.35, 0.85, t)), mid = bend * long * 4 * t * (1 - t) + hook * long * smooth(0.6, 1, t) ** 2;
    const put = (o: number): P => { const u = t * long, v = mid + o; return [fx + u * c - v * s, fy + u * s + v * c]; };
    left.push(put(half)); if (i && i < N) right.push(put(-half));
  }
  const ring = [...left, ...right.reverse()];
  return ruffled ? ruffle(ring, ruffled, every, seed, (x, y) => smooth(0.3, 0.62, ((x - fx) * c + (y - fy) * s) / long)) : ring;
}
/** One of the petals that stand round the heart of a flower: from its middle out to `r`, between two angles, flattened as a round is seen from the side. */
function cup([x, y]: P, r: number, from: number, to: number, { ruffled = 0, every = 0.12, seed = 1, flat = 1, round = 0.35 }: { ruffled?: number; every?: number; seed?: number; flat?: number; /** How much it bulges in its middle. */ round?: number } = {}): P[] {
  const N = 40, rim = Array.from({ length: N + 1 }, (_, i): P => { const t = i / N, a = lerp(from, to, t) * RAD, d = r * (1 - round + round * Math.sin(Math.PI * t) ** 0.55); return [x + d * Math.cos(a), y + d * flat * Math.sin(a)]; });
  const ring: P[] = [...rim, [x, y]];
  return ruffled ? ruffle(ring, ruffled, every, seed, (a, b) => smooth(0.5, 0.75, Math.hypot(a - x, (b - y) / flat) / r)) : ring;
}
export const oval = ([x, y]: P, a: number, b: number, deg = 0): P[] => Array.from({ length: 36 }, (_, i): P => { const t = i / 36 * 2 * Math.PI, u = a * Math.cos(t), v = b * Math.sin(t), c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [x + u * c - v * s, y + u * s + v * c]; });
/** A leaf in two halves, with its rib as the joint between them. */
export function leaf(foot: P, deg: number, long: number, wide: number, bend: number): Petal[] {
  const ring = petal(foot, deg, long, wide, { belly: 0.45, tip: 1, bend }), half = 34;
  const rib = Array.from({ length: half + 1 }, (_, i): P => { const t = (1 - Math.cos(Math.PI * i / half)) / 2, u = t * long, v = bend * long * 4 * t * (1 - t); return [foot[0] + u * Math.cos(deg * RAD) - v * Math.sin(deg * RAD), foot[1] + u * Math.sin(deg * RAD) + v * Math.cos(deg * RAD)]; });
  return [{ r: 'leaf', p: ring }, { r: 'shade', p: [...ring.slice(0, half + 1), ...rib.slice(1, -1).reverse()] }];
}
export const O: P = [0, 0];

// ---------------------------------------------------------------- flowers, from the back to the front
/** An outline of a few drawn lines, each an easy curve through its points. They meet in corners. */
function drawn(...lines: P[][]): P[] {
  return lines.flatMap(at => at.slice(0, -1).flatMap((b, i) => { const a = at[i - 1] ?? b, c = at[i + 1], d = at[i + 2] ?? c; return Array.from({ length: 12 }, (_, k): P => { const t = k / 12, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); return [f(0), f(1)]; }); }));
}
/** Large sails of petals sweep up from one foot and close in front of ruffled rows, which stand about a small heart high in the flower. */
export const peony: Flower = ({ rnd, off }) => {
  const s = Math.floor(rnd(0) * 1e6), f = 0.026, C: P = [0.05 + off(1, 0.04), 0.77 + off(2, 0.025)], [cx, cy] = C, l = off(3, 0.035), r = off(4, 0.035), tipped = 20 + off(7, 30);
  const rim = (role: Role, far: number, from: number, to: number, k: number, every = 0.17): Petal => ({ r: role, p: cup([cx, cy - 0.05], far, from + off(k, 7), to + off(k + 1, 7), { ruffled: f, every, seed: s + k, flat: 0.94, round: 0.24 }) });
  const wavy = (ring: P[], k: number, from = 0.3, deep = f): P[] => ruffle(ring, deep, 0.19, s + k, (x, y) => smooth(from, from + 0.2, Math.hypot(x, y)));
  const lip: Petal = rnd(5) < 0.5
    ? { r: 'front', p: drawn([O, [-0.13, 0.0], [-0.3, 0.06], [-0.42, 0.16], [-0.47, 0.27]], [[-0.47, 0.27], [-0.35, 0.235], [-0.22, 0.2], [-0.1, 0.12], O]) }
    : { r: 'front', p: drawn([O, [0.12, 0.13], [0.24, 0.2], [0.38, 0.22], [0.5, 0.28]], [[0.5, 0.28], [0.44, 0.15], [0.31, 0.05], [0.14, 0], O]) };
  return [
    // Below and beside the foot, the last row.
    { r: 'skirt', p: wavy(drawn([O, [-0.12, -0.04], [-0.26, -0.1], [-0.36, -0.19]], [[-0.36, -0.19], [-0.14, -0.27], [0.12, -0.27], [0.34, -0.18]], [[0.34, -0.18], [0.24, -0.09], [0.1, -0.03], O]), 6, 0.2) },
    { r: 'skirt', p: wavy(drawn([O, [-0.16, 0.1], [-0.4, 0.2], [-0.64, 0.24]], [[-0.64, 0.24], [-0.7, 0.05], [-0.6, -0.12], [-0.42, -0.2]], [[-0.42, -0.2], [-0.2, -0.13], O]), 1) },
    { r: 'skirt', p: wavy(drawn([O, [0.16, 0.1], [0.4, 0.18], [0.65, 0.18]], [[0.65, 0.18], [0.66, 0], [0.54, -0.15], [0.36, -0.2]], [[0.36, -0.2], [0.16, -0.12], O]), 2) },
    rim('back', 0.5, 86, 186, 30, 0.2), rim('back', 0.48, -10, 96, 32, 0.2),
    { r: 'back', p: wavy(drawn([O, [-0.2, 0.02], [-0.44, 0.12], [-0.63, 0.3], [-0.68, 0.5], [-0.6, 0.67], [-0.46, 0.68], [-0.34, 0.52], [-0.16, 0.26], O]), 3, 0.42) },
    { r: 'back', p: wavy(drawn([O, [0.2, 0.02], [0.44, 0.1], [0.62, 0.28], [0.69, 0.48], [0.63, 0.66], [0.48, 0.69], [0.35, 0.52], [0.16, 0.26], O]), 4, 0.42) },
    rim('inner', 0.375, 112, 222, 34, 0.17), rim('front', 0.37, -42, 60, 36, 0.17), rim('inner', 0.36, 44, 124, 38, 0.17),
    rim('deep', 0.255, 100, 222, 5, 0.15), rim('front', 0.26, -36, 112, 9, 0.15),
    { r: 'inner', p: oval([cx, cy - 0.01], 0.15, 0.162, tipped) }, { r: 'bud', p: oval([cx + 0.035, cy + 0.035], 0.072, 0.1, tipped) },
    { r: 'deep', p: drawn([O, [-0.05, 0.25], [-0.06, 0.45], [cx - 0.03, cy - 0.06]], [[cx - 0.03, cy - 0.06], [cx + 0.11, cy - 0.06], [0.2, 0.4], [0.1, 0.18], O]) },
    // The sails.
    { r: 'front', p: wavy(drawn([O, [0.2, 0.1], [0.4, 0.29], [0.52, 0.5], [0.5 + r, 0.8]], [[0.5 + r, 0.8], [0.36, 0.76], [0.24, 0.62]], [[0.24, 0.62], [0.17, 0.4], [0.08, 0.18], O]), 5, 0.5, 0.016) },
    { r: 'front', p: drawn([O, [-0.18, 0.1], [-0.36, 0.28], [-0.48, 0.5], [-0.48 + l, 0.8]], [[-0.48 + l, 0.8], [-0.31, 0.73], [-0.17, 0.62], [-0.05, 0.5], [-0.005, 0.28], O]) },
    { r: 'inner', p: drawn([O, [-0.045, 0.2], [-0.13, 0.4], [-0.16, 0.56], [-0.14 + l, 0.7]], [[-0.14 + l, 0.7], [-0.03, 0.62], [0.06, 0.5], [0.05, 0.25], O]) },
    { r: 'front', p: drawn([O, [0.035, 0.2], [0.07, 0.42], [0.14, 0.55], [0.25 + r, 0.69]], [[0.25 + r, 0.69], [0.31, 0.53], [0.26, 0.34], [0.13, 0.14], O]) },
    lip,
  ];
};
/** Cuts the rim of a petal into feathers: pointed, `deep` high, `every` so far apart, and all swept towards its tip. */
function feather(ring: P[], deep: number, every: number, seed: number, much: (x: number, y: number) => number): P[] {
  const n = ring.length; let at = hash(seed, 1);
  return ring.map(([x, y], i): P => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], c = ring[(i + n - 2) % n], d = ring[(i + 2) % n], l = Math.hypot(d[0] - c[0], d[1] - c[1]) || 1; at += Math.hypot(x - a[0], y - a[1]) / every;
    const k = Math.floor(at), u = Math.hypot(b[0], b[1]) >= Math.hypot(a[0], a[1]) ? at - k : 1 - at + k, out = deep * lerp(0.7, 1.3, hash(seed, k)) * (1.6 * u ** 1.5 - 0.5) * much(x, y) * WAY(ring);
    return [x + (d[1] - c[1]) / l * out, y - (d[0] - c[0]) / l * out];
  });
}
/** Which way round a ring runs: 1 or -1. */
const WAY = (ring: P[]) => Math.sign(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + x * b - a * y; }, 0)) || 1;
/** A stem from the foot of a flower down to `to`, in one easy bend. */
const stem = (to: P, wide: number, bend: number): Petal => {
  const l = Math.hypot(...to), nx = -to[1] / l, ny = to[0] / l, side = (o: number): P[] => [0, 0.3, 0.6, 1].map((t): P => { const b = bend * 4 * t * (1 - t) + o; return [to[0] * t + nx * b, to[1] * t + ny * b + 0.05 * (1 - t)]; });
  return { r: 'stem', p: drawn(side(-wide / 2), side(wide / 2).reverse()) };
};
/** A parrot tulip from the side: every petal is cut into feathers at its rim and carries a streak of color up its middle. One is half closed, the next has thrown its petals wide. Two long leaves clasp the stem. */
export const tulip: Flower = ({ rnd, off }) => {
  const s = Math.floor(rnd(0) * 1e6), a = off(1, 0.05), b = off(2, 0.05), c = off(3, 0.05), v = off(4, 0.16), first = rnd(5) < 0.5, wide = rnd(7) ** 1.4, low: P = [v * 0.85, -0.9];
  const cut = (r: Role, n: number, from: number, ...lines: P[][]): Petal => ({ r, p: feather(drawn(...lines), 0.052, 0.155, s + n, (x, y) => smooth(from, from + 0.16, Math.hypot(x, y)) * (lines.length > 1 && r === 'front' && Math.abs(x) < 0.94 * Math.abs(lines[1][0][0]) * y / lines[1][0][1] ? 0 : 1)) });
  const side = (m: number, n: number, d: number, e: number): Petal[] => [cut('front', n, 0.42, [O, [0.17 * m, 0.01], [(0.35 + 0.03 * e) * m, 0.12], [(0.44 + 0.08 * e) * m, 0.35], [(0.46 + 0.12 * e) * m, 0.6], [(0.6 + 0.24 * e) * m, 0.96 - 0.16 * e + d]], [[(0.6 + 0.24 * e) * m, 0.96 - 0.16 * e + d], [(0.34 + 0.08 * e) * m, 0.88], [0.15 * m, 0.62], [0.03 * m, 0.3], O]),
    { r: 'flame', p: drawn([[0.1 * m, 0.06], [(0.32 + 0.04 * e) * m, 0.24], [(0.375 + 0.09 * e) * m, 0.5], [(0.49 + 0.2 * e) * m, 0.84 - 0.12 * e + d]], [[(0.49 + 0.2 * e) * m, 0.84 - 0.12 * e + d], [(0.3 + 0.08 * e) * m, 0.68], [(0.22 + 0.02 * e) * m, 0.4], [0.1 * m, 0.06]]) }];
  const back = (m: number, d: number): Petal[] => [{ r: 'back', p: drawn([O, [0.26 * m, 0.35], [(0.41 + 0.1 * wide) * m, 0.66], [(0.41 + 0.1 * wide) * m, 0.92], [(0.3 + 0.1 * wide) * m, 1.22 + d]], [[(0.3 + 0.1 * wide) * m, 1.22 + d], [(0.19 + 0.06 * wide) * m, 1.04], [0.03 * m, 0.88], [-0.06 * m, 0.6], O]) }];
  const l = side(-1, 1, a, wide), r = side(1, 2, b, clamp(wide + off(8, 0.35))), up = petal([0.1 * c, 0], 90 - 45 * c, 0.76, 0.17, { belly: 0.45, tip: 1, bend: 0.4 * c });
  return [...leaf(low, 90 + 26 + off(9, 9), 1.22, 0.36, 0.1), ...leaf(low, 90 - 28 + off(10, 9), 1.05, 0.34, -0.1), stem([v, -1], 0.085, off(6, 0.08)),
    ...back(-1, b), ...back(1, a), ...first ? [...l, ...r] : [...r, ...l],
    cut('inner', 5, 0.42, [O, [-0.17, 0.07], [-0.285, 0.27], [-0.25, 0.54], [-0.14 + c / 2, 0.76], [c, 0.98]], [[c, 0.98], [0.14 + c / 2, 0.76], [0.25, 0.54], [0.285, 0.27], [0.17, 0.07], O]), { r: 'flame', p: up }];
};
/** A water lily as it is seen from the bank: two rows of long pointed petals fan out behind a golden heart, and those before it lie out low to all sides. */
export const lotus: Flower = ({ rnd, off }) => {
  const turn = off(1, 5), row = (r: Role, at: number[], from: P, long: number, wide: number, k: number, bow: number): Petal[] => [...at].sort((a, b) => Math.abs(b) - Math.abs(a)).map((a, i) => ({ r, p: petal(from, 90 + a + turn * Math.max(0, 1 - Math.abs(a) / 90) + off(k + i, 3), long * (1 + off(k + 10 + i, 0.05)), wide, { belly: 0.55, tip: 1, bend: -a / 90 * bow }) }));
  const F: P = [0, 0.17], low = (m: number, k: number): Petal[] => [{ r: 'back', p: petal(F, 90 - m * (98 + off(k, 4)), 0.86 + off(k + 1, 0.05), 0.27, { belly: 0.52, tip: 1, bend: 0.13 * m }) }, { r: 'front', p: petal(F, 90 - m * (127 + off(k + 2, 5)), 0.6 + off(k + 3, 0.04), 0.28, { belly: 0.55, tip: 1, bend: 0.12 * m }) }];
  return [...row('back', [-74, -45, -15, 15, 45, 74], O, 1, 0.31, 20, 0.12), ...row(rnd(4) < 0.5 ? 'inner' : 'front', [-60, -30, 0, 30, 60], [0, 0.04], 0.78 + off(2, 0.04), 0.27, 40, 0.12),
    { r: 'bud', p: oval([0, 0.24], 0.15, 0.13) }, ...low(-1, 60), ...low(1, 70), ...(rnd(80) < 0.5 ? [-1, 1] : [1, -1]).map((m, i): Petal => ({ r: 'inner', p: petal(F, -90 + m * (i ? 14 : 24) + off(81 + i, 5), 0.47 - 0.05 * i, 0.27, { belly: 0.56, tip: 1, bend: 0.1 * m }) }))];
};
/** A round leaf on the water, with the notch where its stem comes up. */
export const pad = ([x, y]: P, r: number, notch: number): P[] => [...Array.from({ length: 45 }, (_, i): P => { const a = (notch + 13 + i / 44 * 334) * RAD; return [x + r * Math.cos(a), y + 0.72 * r * Math.sin(a)]; }), [x + 0.12 * r * Math.cos(notch * RAD), y + 0.09 * r * Math.sin(notch * RAD)]];
/** Round petals wound one behind the next about a heart that lies off the middle, as the flower is turned to one side. */
export const rose: Flower = ({ rnd, off }) => {
  const start = rnd(2) * 360, aside = rnd(4) * 360, tilt = 0.06 + 0.2 * rnd(5), flat = 1 - 0.9 * tilt, n = 9 + Math.floor(rnd(6) * 3.99), step = lerp(118, 146, rnd(7)), swell = lerp(0.72, 1.12, rnd(8)), out: Petal[] = [], to: P = [Math.cos(aside * RAD), Math.sin(aside * RAD)], C: P = [to[0] * tilt * 0.6, 0.5 + to[1] * tilt * 0.6];
  const turned = (ring: P[]): P[] => ring.map(([x, y]): P => { const u = (x - C[0]) * to[0] + (y - C[1]) * to[1]; return [x + (flat - 1) * u * to[0], y + (flat - 1) * u * to[1]]; });
  for (let i = n - 1; i >= 0; i--) {
    // They wind round and grow as they go out, and most of all on the side that opens to the eye.
    const t = i / (n - 1), a = start + i * step, r = 0.15 + 0.42 * t ** swell, wide = lerp(178, 108, t) + off(10 + i, 10), c: P = [C[0] - to[0] * tilt * 0.75 * t, C[1] - to[1] * tilt * 0.75 * t];
    out.push({ r: i > 7 ? 'back' : i > 4 ? 'front' : i % 2 ? 'inner' : 'deep', p: turned(cup(c, r * (1 + off(30 + i, 0.06)), a - wide / 2, a + wide / 2, { round: 0.32, ...i > 6 ? { ruffled: 0.016, every: 0.34, seed: i + Math.floor(rnd(3) * 1e5) } : {} })) });
  }
  return [...out, { r: 'inner', p: turned(oval(C, 0.125, 0.115, start)) }, { r: 'bud', p: turned(petal([C[0] - 0.08 * Math.cos(start * RAD), C[1] - 0.08 * Math.sin(start * RAD)], start, 0.2, 0.145, { belly: 0.55, tip: 0.6, bend: 0.12 })) }];
};
/** One white leaf rolled into a slim funnel: one margin sweeps across the front, the rim rolls outward and ends in a curled point. Some stand open to the eye, others are seen from the side, a few are still furled. */
export const calla: Flower = ({ rnd, off }) => {
  const u = off(3, 0.05), v = off(4, 0.2), kind = rnd(20), foot = stem([v, -1], 0.08, off(6, 0.1));
  if (kind < 0.14) return [foot, { r: 'front', p: drawn([[0, -0.04], [-0.07, 0.1], [-0.13, 0.34], [-0.13, 0.62], [-0.03, 0.86], [0.12, 1.1 + u]], [[0.12, 1.1 + u], [0.13, 0.86], [0.14, 0.6], [0.11, 0.3], [0.06, 0.08], [0, -0.04]]) }, { r: 'back', p: drawn([[0.12, 1.1 + u], [0.13, 0.86], [0.14, 0.6], [0.11, 0.3], [0.06, 0.08], [0, -0.04]], [[0, -0.04], [-0.02, 0.16], [0.03, 0.4], [-0.01, 0.62], [0, 0.82], [0.12, 1.1 + u]]) }];
  if (kind < 0.45) return [foot,
    // From the side: the far lip rises behind the throat and runs out into the point, and the near margin hangs over in front.
    { r: 'back', p: drawn([[-0.2, 0.56], [-0.36, 0.74], [-0.5, 0.82], [-0.7, 0.8 + u]], [[-0.7, 0.8 + u], [-0.52, 0.98], [-0.34, 1.12], [-0.1, 1.2]], [[-0.1, 1.2], [-0.08, 0.8], [-0.2, 0.56]]) },
    { r: 'front', p: drawn([[-0.1, 1.2], [0.14, 1.18], [0.33, 1.05], [0.42, 0.84]], [[0.42, 0.84], [0.2, 0.6], [-0.2, 0.56], [-0.08, 0.8], [-0.1, 1.2]]) },
    { r: 'deep', p: drawn([[-0.44, 0.88], [-0.24, 1.01], [0.0, 1.05], [0.2, 0.98], [0.33, 0.82]], [[0.33, 0.82], [0.12, 0.6], [-0.16, 0.6], [-0.44, 0.88]]) }, { r: 'bud', p: petal([0.06, 0.62], 118 + off(5, 8), 0.4, 0.105, { belly: 0.6, tip: 0.5, bend: 0.05 }) },
    { r: 'front', p: drawn([[0, -0.04], [-0.06, 0.12], [-0.1, 0.34], [-0.19, 0.54], [-0.34, 0.72], [-0.54, 0.84]], [[-0.54, 0.84], [-0.28, 0.84], [-0.06, 0.74], [0.12, 0.5], [0.1, 0.2], [0, -0.04]]) },
    { r: 'inner', p: drawn([[0, -0.04], [0.06, 0.12], [0.13, 0.34], [0.26, 0.54], [0.39, 0.7], [0.44, 0.9]], [[0.44, 0.9], [0.28, 0.8], [0.06, 0.7], [-0.07, 0.54], [-0.07, 0.3], [0, -0.04]]) },
  ];
  return [foot,
    // Open: the lip stands round the throat like a heart, and is drawn out into a point that leans over.
    { r: 'back', p: drawn([[0, 0.3], [-0.24, 0.48], [-0.42, 0.63], [-0.48, 0.81], [-0.38, 0.98], [-0.18, 1.06], [0, 1.12 + u], [0.17, 1.32 + u]], [[0.17, 1.32 + u], [0.12, 1.12], [0.08, 0.94], [0, 0.3]]) },
    { r: 'front', p: drawn([[0, 0.3], [0.08, 0.94], [0.12, 1.12], [0.17, 1.32 + u]], [[0.17, 1.32 + u], [0.2, 1.13 + u], [0.34, 1.02], [0.46, 0.87], [0.45, 0.68], [0.28, 0.48], [0, 0.3]]) },
    { r: 'deep', p: drawn([[0.02, 0.38], [-0.16, 0.54], [-0.25, 0.7], [-0.2, 0.85], [-0.04, 0.93], [0.09, 1.03]], [[0.09, 1.03], [0.17, 0.91], [0.27, 0.78], [0.24, 0.6], [0.02, 0.38]]) },
    { r: 'bud', p: petal([0.02, 0.42], 92 + off(5, 8), 0.4, 0.105, { belly: 0.62, tip: 0.5, bend: 0.05 }) },
    // The rolled rim on one side, seen from below.
    { r: 'inner', p: drawn([[-0.13, 0.36], [-0.39, 0.58], [-0.51, 0.79], [-0.41, 0.98], [-0.1, 1.1]], [[-0.1, 1.1], [-0.3, 0.95], [-0.37, 0.78], [-0.3, 0.6], [-0.13, 0.36]]) },
    { r: 'back', p: drawn([[0, -0.04], [-0.06, 0.12], [-0.12, 0.32], [-0.26, 0.48], [-0.38, 0.62]], [[-0.38, 0.62], [-0.2, 0.56], [0.02, 0.48], [0.08, 0.24], [0, -0.04]]) },
    { r: 'front', p: drawn([[0, -0.04], [0.06, 0.12], [0.13, 0.31], [0.29, 0.47], [0.46, 0.7]], [[0.46, 0.7], [0.32, 0.62], [0.16, 0.55], [-0.02, 0.46], [-0.09, 0.32], [-0.055, 0.12], [0, -0.04]]) },
  ];
};
