// The flowers of bloomArt.ts, each put together from petals by rule: ours, from how the flower grows, not from any picture of one.
//
// A flower is drawn upright in its own measure: its foot at 0, 0, y up, about 1 from the foot to its top.
import type { P } from './geoArt.ts';
import { clamp, hash, lerp, smooth } from './pictureArtSheet.ts';

export const RAD = Math.PI / 180;
/** What a petal is in the flower. It says which stones suit it. */
export type Role = 'front' | 'inner' | 'back' | 'skirt' | 'bud' | 'deep' | 'leaf' | /** the darker half of a leaf */ 'shade' | 'stem' | /** the margin of a petal that is flushed with color */ 'flame';
export type Petal = { r: Role; p: P[] };
/** Chance that stays the same for one flower: `rnd(3)` is its third number, 0 to 1, and `off(3, 5)` a number from -5 to 5. */
export type Luck = { rnd: (n: number) => number; off: (n: number, most: number) => number };
export type Flower = (l: Luck, /** Its size, 1 as a rule. */ big: number) => Petal[];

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
function cup([x, y]: P, r: number, from: number, to: number, { ruffled = 0, every = 0.12, seed = 1, flat = 1, round = 0.35, point = 0 }: { ruffled?: number; every?: number; seed?: number; flat?: number; /** How much it bulges in its middle. */ round?: number; /** A point in its rim, this high. */ point?: number } = {}): P[] {
  const N = 40, rim = Array.from({ length: N + 1 }, (_, i): P => { const t = i / N, a = lerp(from, to, t) * RAD, d = r * (1 - round + round * Math.sin(Math.PI * t) ** 0.55 + point * Math.max(0, 1 - Math.abs(t - 0.46) / 0.24) ** 1.8); return [x + d * Math.cos(a), y + d * flat * Math.sin(a)]; });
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
/** Large sails of petals sweep up from one foot and close below a small wound heart, with ruffled rows behind it and broad pointed petals fallen open to all sides. */
export const peony: Flower = ({ rnd, off }) => {
  const s = Math.floor(rnd(0) * 1e6), f = 0.034, C: P = [0.045 + off(1, 0.04), 0.79 + off(2, 0.02)], [cx, cy] = C, l = off(3, 0.035), r = off(4, 0.035), tipped = off(7, 35), kind = rnd(5), m = rnd(6) < 0.5 ? -1 : 1;
  const rim = (role: Role, far: number, from: number, to: number, k: number, every = 0.17): Petal => ({ r: role, p: cup([cx, cy - 0.05], far, from + off(k, 7), to + off(k + 1, 7), { ruffled: f, every, seed: s + k, flat: 0.96, round: 0.24 }) });
  const wavy = (ring: P[], k: number, from = 0.3, deep = f): P[] => ruffle(ring, deep, 0.17, s + k, (x, y) => smooth(from, from + 0.2, Math.hypot(x, y)));
  const lip = (m: number, up: number): Petal => ({ r: 'front', p: drawn([O, [0.13 * m, -0.015], [0.31 * m, 0.03], [0.46 * m, 0.13], [0.55 * m, 0.27 + up]], [[0.55 * m, 0.27 + up], [0.42 * m, 0.225], [0.3 * m, 0.235], [0.19 * m, 0.16], [0.1 * m, 0.1], O]) });
  return [
    // The last row lies open below, to both sides, and runs out into points.
    { r: 'skirt', p: wavy(drawn([O, [-0.2 * m, -0.13], [-0.42 * m, -0.2], [-0.66 * m, -0.15], [-0.86 * m, 0.06]], [[-0.86 * m, 0.06], [-0.62 * m, 0.16], [-0.36 * m, 0.14], O]), 6, 0.2) },
    { r: 'skirt', p: wavy(drawn([O, [0.18 * m, -0.03], [0.4 * m, -0.07], [0.62 * m, -0.02], [0.8 * m, 0.2]], [[0.8 * m, 0.2], [0.6 * m, 0.24], [0.36 * m, 0.16], O]), 7, 0.2) },
    rim('back', 0.52, 86, 190, 30, 0.2), rim('back', 0.5, -14, 98, 32, 0.2),
    { r: 'back', p: wavy(drawn([O, [-0.22, 0.03], [-0.46, 0.13], [-0.64, 0.3], [-0.68, 0.48], [-0.66, 0.68]], [[-0.66, 0.68], [-0.48, 0.66], [-0.34, 0.52], [-0.16, 0.26], O]), 3, 0.42) },
    { r: 'back', p: wavy(drawn([O, [0.22, 0.02], [0.46, 0.11], [0.64, 0.28], [0.69, 0.46], [0.68, 0.66]], [[0.68, 0.66], [0.5, 0.66], [0.35, 0.52], [0.16, 0.26], O]), 4, 0.42) },
    rim('inner', 0.385, 108, 222, 34, 0.16), rim('front', 0.38, -42, 60, 36, 0.16), rim('inner', 0.37, 44, 122, 38, 0.16),
    rim('deep', 0.265, 78, 224, 5, 0.15), rim('front', 0.255, -46, 96, 9, 0.15),
    // The heart: one oval wrapped in another.
    { r: 'inner', p: oval([cx, cy], 0.142, 0.15, tipped) }, { r: 'bud', p: oval([cx + 0.03 - 0.055 * Math.sin(tipped * RAD), cy + 0.055 * Math.cos(tipped * RAD)], 0.064, 0.096, tipped) },
    { r: 'deep', p: drawn([O, [-0.05, 0.25], [-0.05, 0.45], [cx - 0.09, cy - 0.115]], [[cx - 0.09, cy - 0.115], [cx, cy - 0.15], [cx + 0.09, cy - 0.12]], [[cx + 0.09, cy - 0.12], [0.2, 0.4], [0.1, 0.18], O]) },
    // The sails.
    { r: 'front', p: wavy(drawn([O, [0.21, 0.09], [0.42, 0.28], [0.55, 0.5], [0.52 + r, 0.77]], [[0.52 + r, 0.77], [0.4, 0.7], [0.3, 0.6], [0.17, 0.4], [0.08, 0.18], O]), 5, 0.5, 0.016) },
    { r: 'front', p: drawn([O, [-0.19, 0.09], [-0.38, 0.27], [-0.5, 0.5], [-0.46 + l, 0.77]], [[-0.46 + l, 0.77], [-0.33, 0.67], [-0.18, 0.58], [-0.06, 0.46], [-0.005, 0.25], O]) },
    // A slim one curls up beside the heart, and one or two stand before it.
    { r: 'inner', p: drawn([O, [-0.05, 0.2], [-0.15, 0.42], [-0.19, 0.62], [-0.13 + l, 0.88]], [[-0.13 + l, 0.88], [-0.055, 0.75], [0.05, 0.675], [0.1, 0.5], [0.05, 0.22], O]) },
    ...kind < 0.6 ? [{ r: 'front', p: drawn([O, [0.03, 0.2], [0.06, 0.42], [0.13, 0.58], [0.27 + r, 0.74]], [[0.27 + r, 0.74], [0.35, 0.55], [0.29, 0.34], [0.14, 0.13], O]) } satisfies Petal]
      : [{ r: 'front', p: drawn([O, [0.06, 0.24], [0.16, 0.46], [0.3 + r, 0.72]], [[0.3 + r, 0.72], [0.38, 0.52], [0.31, 0.3], [0.15, 0.11], O]) }, { r: 'inner', p: drawn([O, [0.01, 0.22], [0.01, 0.42], [0.09, 0.62]], [[0.09, 0.62], [0.17, 0.48], [0.16, 0.28], [0.08, 0.1], O]) }] satisfies Petal[],
    lip(m, off(8, 0.04)),
  ];
};
/** This flower has a stem. Where it runs depends on what stands below it, so the garden draws it (bloomArt.ts). */
const STEM: Petal = { r: 'stem', p: [] };
/** A parrot tulip from the side: every petal has a soft wavy rim, runs out to a point, and one margin of the petal in front is flushed with color from the foot to the tip. One is half closed, the next has thrown its petals wide. One or two long leaves clasp the stem. */
export const tulip: Flower = ({ rnd, off }) => {
  const s = Math.floor(rnd(0) * 1e6), a = off(1, 0.05), b = off(2, 0.05), c = off(3, 0.05), v = off(4, 0.16), first = rnd(5) < 0.5, wide = rnd(7) ** 1.4, low: P = [v * 0.85, -0.9];
  const cut = (r: Role, n: number, from: number, ...lines: P[][]): Petal => ({ r, p: ruffle(drawn(...lines), 0.03, 0.2, s + n, (x, y) => smooth(from, from + 0.16, Math.hypot(x, y)) * (lines.length > 1 && r === 'front' && Math.abs(x) < 0.94 * Math.abs(lines[1][0][0]) * y / lines[1][0][1] ? 0 : 1)) });
  const side = (m: number, n: number, d: number, e: number): Petal[] => [cut('front', n, 0.42, [O, [0.17 * m, 0.01], [(0.35 + 0.03 * e) * m, 0.12], [(0.44 + 0.08 * e) * m, 0.35], [(0.46 + 0.12 * e) * m, 0.6], [(0.62 + 0.26 * e) * m, 1 - 0.14 * e + d]], [[(0.62 + 0.26 * e) * m, 1 - 0.14 * e + d], [(0.36 + 0.08 * e) * m, 0.8], [0.17 * m, 0.58], [0.03 * m, 0.3], O])];
  const back = (m: number, d: number): Petal[] => [{ r: 'back', p: drawn([O, [0.26 * m, 0.35], [(0.4 + 0.1 * wide) * m, 0.62], [(0.39 + 0.1 * wide) * m, 0.88], [(0.23 + 0.1 * wide) * m, 1.24 + d]], [[(0.23 + 0.1 * wide) * m, 1.24 + d], [(0.12 + 0.06 * wide) * m, 1.02], [0.01 * m, 0.88], [-0.06 * m, 0.6], O]) }];
  const l = side(-1, 1, a, wide), r = side(1, 2, b, clamp(wide + off(8, 0.35)));
  // The petal in front, and its blush: one margin of it, from the foot out to the tip.
  const face = cut('inner', 5, 0.42, [O, [-0.17, 0.07], [-0.285, 0.27], [-0.25, 0.54], [-0.14 + c / 2, 0.76], [c, 1]], [[c, 1], [0.14 + c / 2, 0.76], [0.25, 0.54], [0.285, 0.27], [0.17, 0.07], O]), m = rnd(11) < 0.5 ? -1 : 1, half = face.p.length / 2, lean = lerp(0.02, 0.1, rnd(12));
  const blush: Petal[] = rnd(13) < 0.2 ? [] : [{ r: 'flame', p: [...drawn([O, [lean * m, 0.2], [(lean + 0.05) * m, 0.42], [(lean - 0.01) * m + c / 3, 0.68], [c, 1]]), ...m > 0 ? face.p.slice(half) : face.p.slice(0, half + 1).reverse()] }];
  return unlike([...leaf(low, 90 + 26 + off(9, 9), 1.22, 0.36, 0.1), ...rnd(14) < 0.35 ? leaf(low, 90 - 28 + off(10, 9), 1.05, 0.34, -0.1) : [], STEM,
    ...back(-1, b), ...back(1, a), ...first ? [...l, ...r] : [...r, ...l], face, ...blush], lerp(0.84, 1.12, rnd(21)), off(22, 0.14), lerp(0.9, 1.04, rnd(23)));
};
/** A water lily as it is seen from the bank: two rows of long pointed petals fan out behind a golden heart, and those before it lie out low to all sides. Some are only half open, and stand up like a cup, and others are seen from above. */
export const lotus: Flower = ({ rnd, off }) => {
  const turn = off(1, 5), row = (r: Role, at: number[], from: P, long: number, wide: number, k: number, bow: number): Petal[] => [...at].sort((a, b) => Math.abs(b) - Math.abs(a)).map((a, i) => ({ r, p: petal(from, 90 + a + turn * Math.max(0, 1 - Math.abs(a) / 90) + off(k + i, 3), long * (1 + off(k + 10 + i, 0.05)), wide * 1.14, { belly: 0.45, tip: 1.75, bend: -a / 90 * bow * 0.3 }) }));
  // From above: two rings of petals about the heart.
  if (rnd(3) > 0.68) { const M: P = [0, 0.36], ring = (r: Role, n: number, long: number, wide: number, at: number, k: number): Petal[] => Array.from({ length: n }, (_, i): Petal => ({ r, p: petal(M, at + 360 / n * i + off(k + i, 5), long * (1 + off(k + 10 + i, 0.06)), wide, { belly: 0.52, tip: 1.75, bend: 0.02 }).map(([x, y]): P => [x, M[1] + (y - M[1]) * 0.86]) })), from = 360 * rnd(5); return [...ring('back', 7, 0.78, 0.37, from, 20), ...ring('front', 6, 0.54, 0.285, from + 24, 40), { r: 'bud', p: oval(M, 0.125, 0.11) }]; }
  if (rnd(3) < 0.36) return [...row('back', [-78, -46, -15, 15, 46, 78], O, 0.92, 0.33, 20, 0.14), { r: 'bud', p: oval([0, 0.4], 0.19, 0.15) },
    ...row('inner', [-58, 58], O, 0.72, 0.33, 40, 0.2), ...row('front', rnd(4) < 0.5 ? [-24, 24] : [24, -24], O, 0.6, 0.36, 50, 0.16), ...row('back', [-104, 104], O, 0.62, 0.24, 60, 0.12)];
  const F: P = [0, 0.17], low = (m: number, k: number): Petal[] => [{ r: 'back', p: petal(F, 90 - m * (98 + off(k, 4)), 0.86 + off(k + 1, 0.05), 0.33, { belly: 0.45, tip: 1.75, bend: 0.04 * m }) }, { r: 'front', p: petal(F, 90 - m * (130 + off(k + 2, 5)), 0.66 + off(k + 3, 0.04), 0.35, { belly: 0.46, tip: 1.7, bend: 0.03 * m }) }];
  return [...row('back', [-74, -45, -15, 15, 45, 74], O, 1, 0.33, 20, 0.12), ...row(rnd(4) < 0.5 ? 'inner' : 'front', [-60, -30, 0, 30, 60], [0, 0.04], 0.78 + off(2, 0.04), 0.29, 40, 0.12),
    { r: 'bud', p: oval([0, 0.24], 0.15, 0.13) }, ...low(-1, 60), ...low(1, 70), ...(rnd(80) < 0.5 ? [-1, 1] : [1, -1]).map((m, i): Petal => ({ r: 'inner', p: petal(F, -90 + m * (i ? 14 : 24) + off(81 + i, 5), 0.52 - 0.05 * i, 0.33, { belly: 0.47, tip: 1.65, bend: 0.03 * m }) }))];
};
/** A round leaf on the water, in one piece, with the notch where its stem comes up. */
export const pad = ([x, y]: P, r: number, notch: number): P[] => [[x + 0.12 * r * Math.cos(notch * RAD), y + 0.09 * r * Math.sin(notch * RAD)], ...Array.from({ length: 60 }, (_, k): P => { const a = (notch + 14 + k / 59 * 332) * RAD; return [x + r * Math.cos(a), y + 0.76 * r * Math.sin(a)]; })];
/** Round petals wound one behind the next about a heart that lies off the middle, as the flower is turned to one side. */
export const rose: Flower = ({ rnd, off }) => {
  const start = rnd(2) * 360, aside = rnd(4) * 360, /* some look straight at you, others are turned well to one side */ tilt = rnd(9) < 0.4 ? 0.3 + 0.08 * rnd(5) : 0.06 + 0.18 * rnd(5), flat = 1 - 0.9 * tilt, n = 9 + Math.floor(rnd(6) * 3.99), step = lerp(118, 146, rnd(7)), swell = lerp(0.72, 1.12, rnd(8)), out: Petal[] = [], to: P = [Math.cos(aside * RAD), Math.sin(aside * RAD)], C: P = [to[0] * tilt * 0.6, 0.5 + to[1] * tilt * 0.6];
  const turned = (ring: P[]): P[] => ring.map(([x, y]): P => { const u = (x - C[0]) * to[0] + (y - C[1]) * to[1]; return [x + (flat - 1) * u * to[0], y + (flat - 1) * u * to[1]]; });
  for (let i = n - 1; i >= 0; i--) {
    // They wind round and grow as they go out, and most of all on the side that opens to the eye.
    const t = i / (n - 1), a = start + i * step, r = 0.15 + 0.42 * t ** swell, wide = lerp(178, 108, t) + off(10 + i, 10), c: P = [C[0] - to[0] * tilt * 0.75 * t, C[1] - to[1] * tilt * 0.75 * t];
    out.push({ r: i > 7 ? 'back' : i > 4 ? 'front' : i % 2 ? 'inner' : 'deep', p: turned(cup(c, r * (1 + off(30 + i, 0.06)), a - wide / 2, a + wide / 2, { round: 0.32, point: i > 3 ? 0.13 : 0, ...i > 6 ? { ruffled: 0.016, every: 0.34, seed: i + Math.floor(rnd(3) * 1e5) } : {} })) });
  }
  return [...out, { r: 'inner', p: turned(oval(C, 0.125, 0.115, start)) }, { r: 'bud', p: turned(petal([C[0] - 0.08 * Math.cos(start * RAD), C[1] - 0.08 * Math.sin(start * RAD)], start, 0.2, 0.145, { belly: 0.55, tip: 0.6, bend: 0.12 })) }];
};
/** The same flower slimmer or broader, taller or lower, and bowed to one side above its foot: no two stand alike. */
const unlike = (list: Petal[], slim: number, bow: number, tall: number): Petal[] => list.map(({ r, p }) => ({ r, p: r === 'stem' || r === 'leaf' || r === 'shade' ? p : p.map(([x, y]): P => [x * slim + bow * Math.max(0, y) ** 2, y * (y > 0 ? tall : 1)]) }));
/** One white leaf rolled into a slim funnel: one margin sweeps across the front, the rim rolls outward and ends in a curled point. Some stand open to the eye, others are seen from the side, a few are still furled. */
export const calla: Flower = luck => {
  const { rnd, off } = luck; return unlike(callaForm(luck), lerp(0.8, 1.14, rnd(21)), off(22, 0.2), lerp(0.9, 1.06, rnd(23)));
};
const callaForm = ({ rnd, off }: Luck): Petal[] => {
  const u = off(3, 0.05), kind = rnd(20);
  if (kind < 0.15) return [STEM, { r: 'front', p: drawn([[0, -0.04], [-0.07, 0.1], [-0.13, 0.34], [-0.13, 0.62], [-0.03, 0.86], [0.12, 1.1 + u]], [[0.12, 1.1 + u], [0.13, 0.86], [0.14, 0.6], [0.11, 0.3], [0.06, 0.08], [0, -0.04]]) }, { r: 'back', p: drawn([[0.12, 1.1 + u], [0.13, 0.86], [0.14, 0.6], [0.11, 0.3], [0.06, 0.08], [0, -0.04]], [[0, -0.04], [-0.02, 0.16], [0.03, 0.4], [-0.01, 0.62], [0, 0.82], [0.12, 1.1 + u]]) }];
  if (kind < 0.52) return [STEM,
    // From the side: the far lip rises behind the throat and runs out into the point, and the near margin hangs over in front.
    { r: 'back', p: drawn([[-0.2, 0.56], [-0.36, 0.74], [-0.5, 0.82], [-0.7, 0.8 + u]], [[-0.7, 0.8 + u], [-0.52, 0.98], [-0.34, 1.12], [-0.1, 1.2], [0.12, 1.185]], [[0.12, 1.185], [-0.03, 1.1], [-0.13, 0.95], [-0.2, 0.56]]) },
    { r: 'front', p: drawn([[0.12, 1.185], [0.33, 1.06], [0.42, 0.84]], [[0.42, 0.84], [0.2, 0.6], [-0.2, 0.56]], [[-0.2, 0.56], [-0.13, 0.95], [-0.03, 1.1], [0.12, 1.185]]) },
    { r: 'deep', p: drawn([[-0.44, 0.88], [-0.24, 1.01], [0.0, 1.05], [0.2, 0.98], [0.33, 0.82]], [[0.33, 0.82], [0.17, 0.58], [0, 0.4], [-0.2, 0.62], [-0.44, 0.88]]) }, { r: 'bud', p: petal([0.02, 0.45], 108 + off(5, 6), 0.48, 0.115, { belly: 0.6, tip: 0.5, bend: 0.05 }) },
    { r: 'front', p: drawn([[0, -0.04], [-0.06, 0.12], [-0.1, 0.34], [-0.19, 0.54], [-0.34, 0.72], [-0.54, 0.84]], [[-0.54, 0.84], [-0.31, 0.78], [-0.1, 0.62], [0.04, 0.42], [0.09, 0.2], [0, -0.04]]) },
    { r: 'inner', p: drawn([[0, -0.04], [0.06, 0.12], [0.13, 0.34], [0.26, 0.54], [0.39, 0.7], [0.44, 0.9]], [[0.44, 0.9], [0.31, 0.72], [0.13, 0.56], [-0.02, 0.4], [-0.07, 0.24], [0, -0.04]]) },
  ];
  return [STEM,
    // Open: the lip stands round the throat like a heart, and is drawn out into a point that leans over.
    { r: 'back', p: drawn([[0, 0.3], [-0.24, 0.48], [-0.42, 0.63], [-0.48, 0.81], [-0.38, 0.98], [-0.18, 1.06], [0, 1.12 + u], [0.17, 1.32 + u]], [[0.17, 1.32 + u], [0.12, 1.12], [0.08, 0.94], [0, 0.3]]) },
    { r: 'front', p: drawn([[0, 0.3], [0.08, 0.94], [0.12, 1.12], [0.17, 1.32 + u]], [[0.17, 1.32 + u], [0.2, 1.13 + u], [0.34, 1.02], [0.46, 0.87], [0.45, 0.68], [0.28, 0.48], [0, 0.3]]) },
    { r: 'deep', p: drawn([[0.01, 0.26], [-0.14, 0.46], [-0.25, 0.68], [-0.2, 0.85], [-0.04, 0.93], [0.09, 1.03]], [[0.09, 1.03], [0.17, 0.91], [0.27, 0.78], [0.22, 0.54], [0.01, 0.26]]) },
    { r: 'bud', p: petal([0.01, 0.3], 91 + off(5, 6), 0.47, 0.115, { belly: 0.62, tip: 0.5, bend: 0.05 }) },
    // The rolled rim on one side, seen from below.
    { r: 'inner', p: drawn([[-0.13, 0.36], [-0.39, 0.58], [-0.51, 0.79], [-0.41, 0.98], [-0.1, 1.1]], [[-0.1, 1.1], [-0.3, 0.95], [-0.37, 0.78], [-0.3, 0.6], [-0.13, 0.36]]) },
    { r: 'back', p: drawn([[0, -0.04], [-0.06, 0.12], [-0.12, 0.32], [-0.26, 0.48], [-0.38, 0.62]], [[-0.38, 0.62], [-0.22, 0.49], [-0.06, 0.35], [0.05, 0.2], [0, -0.04]]) },
    { r: 'front', p: drawn([[0, -0.04], [0.06, 0.12], [0.13, 0.31], [0.29, 0.47], [0.46, 0.7]], [[0.46, 0.7], [0.3, 0.55], [0.13, 0.42], [-0.01, 0.31], [-0.075, 0.2], [-0.05, 0.1], [0, -0.04]]) },
  ];
};
