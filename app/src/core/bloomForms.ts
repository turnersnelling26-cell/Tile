// The flowers of bloomArt.ts, each put together from petals by rule: ours, from how the flower grows, not from any picture of one. The peony and the calla have files of their own.
//
// A flower is drawn upright in its own measure: its foot at 0, 0, y up, about 1 from the foot to its top.
import type { P } from './geoArt.ts';
import { hash, lerp, smooth } from './pictureArtSheet.ts';

export const RAD = Math.PI / 180;
/** What a petal is in the flower. It says which stones suit it. */
export type Role = 'front' | 'inner' | 'back' | 'skirt' | 'bud' | 'deep' | 'stem' | 'leaf' | /** the darker half of a leaf */ 'shade';
export type Petal = { r: Role; p: P[] };
/** Chance that stays the same for one flower: `rnd(3)` is its third number, 0 to 1, and `off(3, 5)` a number from -5 to 5. */
export type Luck = { rnd: (n: number) => number; off: (n: number, most: number) => number };
export type Flower = (l: Luck, /** Its size, 1 as a rule. */ big: number, /** Which of its kinds it is, 0 to 1. Dealt out in turn, so that two of a kind seldom stand together. */ kind: number) => Petal[];

// ---------------------------------------------------------------- petals
/** Gives an outline soft uneven lobes, `deep` high and about `long` apart, where `much` lets it: petals are smooth at their foot and ruffled at their rim. */
export function ruffle(ring: P[], deep: number, long: number, seed: number, much: (x: number, y: number) => number): P[] {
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
export function leaf(foot: P, deg: number, long: number, wide: number, bend: number, tip = 1): Petal[] {
  const ring = petal(foot, deg, long, wide, { belly: 0.45, tip, bend }), half = 34;
  const rib = Array.from({ length: half + 1 }, (_, i): P => { const t = (1 - Math.cos(Math.PI * i / half)) / 2, u = t * long, v = bend * long * 4 * t * (1 - t); return [foot[0] + u * Math.cos(deg * RAD) - v * Math.sin(deg * RAD), foot[1] + u * Math.sin(deg * RAD) + v * Math.cos(deg * RAD)]; });
  return [{ r: 'leaf', p: ring }, { r: 'shade', p: [...ring.slice(0, half + 1), ...rib.slice(1, -1).reverse()] }];
}
export const O: P = [0, 0];

// ---------------------------------------------------------------- flowers, from the back to the front
/** An outline of a few drawn lines, each an easy curve through its points. They meet in corners. */
export function drawn(...lines: P[][]): P[] {
  return lines.flatMap(at => at.slice(0, -1).flatMap((b, i) => { const a = at[i - 1] ?? b, c = at[i + 1], d = at[i + 2] ?? c; return Array.from({ length: 12 }, (_, k): P => { const t = k / 12, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); return [f(0), f(1)]; }); }));
}
/** A magnolia: few petals, broad as spoons, that lie over each other. The tall ones stand up behind the cone in its heart, one or two before it close the cup, and the last have
 *  fallen open to the sides. Some are still a goblet, others are seen from above. */
export const magnolia: Flower = ({ rnd, off }) => {
  const kind = rnd(5), m = rnd(6) < 0.5 ? -1 : 1, spoon = (r: Role, from: P, deg: number, long: number, wide: number, k: number, bend = 0, belly = 0.6): Petal => ({ r, p: petal(from, deg + off(k, 4), long * (1 + off(k + 1, 0.05)), wide, { belly, tip: 1, bend, hook: off(k + 2, 0.04) }) });
  // From above: three broad petals over three others.
  if (kind < 0) { const M: P = [0, 0.42], turn = 360 * rnd(7), ring = (r: Role, at: number, long: number, wide: number, k: number): Petal[] => [0, 120, 240].map((a, i) => spoon(r, M, turn + at + a, long, wide, k + 5 * i, 0.05, 0.58)); return [...ring('back', 62, 0.74, 0.42, 20), ...ring('front', 4, 0.68, 0.44, 40), ...[190, 70, 310].map((a, i): Petal => ({ r: i ? 'inner' : 'deep', p: petal([M[0] - 0.05 * Math.cos((turn + a) * RAD), M[1] - 0.05 * Math.sin((turn + a) * RAD)], turn + a, 0.36 + off(60 + i, 0.03), 0.3, { belly: 0.55, tip: 1, bend: 0.14 }) })), { r: 'bud', p: petal([M[0] - 0.08 * Math.cos(turn * RAD), M[1] - 0.08 * Math.sin(turn * RAD)], turn, 0.19, 0.13, { belly: 0.45, tip: 0.8, bend: 0.1 }) }]; }
  // Half closed: a goblet, with two petals fallen away from it.
  if (kind < 0) return [
    spoon('back', O, 90 + 80 * m, 0.86, 0.36, 20, -0.12 * m), spoon('back', O, 90 - 78 * m, 0.8, 0.34, 25, 0.12 * m), spoon('back', O, 90 + 33 * m, 1, 0.42, 30, -0.06 * m), spoon('back', O, 90 - 34 * m, 0.98, 0.42, 35, 0.06 * m),
    spoon('deep', O, 90 + 4 * m, 1.1, 0.46, 32), spoon('front', O, 90 + 22 * m, 0.92, 0.46, 45, -0.1 * m), spoon('front', O, 90 - 16 * m, 0.88, 0.48, 40, 0.1 * m),
  ];
  // Open: five behind the cone, and those before it lie low.
  return [
    spoon('back', O, 90 + 96 * m, 0.9, 0.36, 20, -0.1 * m), spoon('back', O, 90 - 94 * m, 0.86, 0.36, 25, 0.1 * m), spoon('back', [0, 0.05], 90 + 30 * m, 1.02, 0.42, 35, -0.04 * m), spoon('back', [0, 0.05], 90 - 26 * m, 1.04, 0.42, 30, 0.04 * m),
    spoon('front', [0, 0.04], 90 + 62 * m, 0.92, 0.42, 40, -0.08 * m), spoon('front', [0, 0.04], 90 - 60 * m, 0.9, 0.42, 45, 0.08 * m), spoon('inner', [0, 0.05], 90 + 2 * m, 0.9, 0.42, 50),
    { r: 'deep', p: oval([0, 0.36], 0.13, 0.15) }, { r: 'bud', p: petal([0, 0.29], 90 + off(8, 14), 0.24, 0.13, { belly: 0.45, tip: 0.8 }) },
    spoon('front', O, 90 + 34 * m, 0.46, 0.27, 55, -0.12 * m, 0.55), spoon('inner', O, 90 - 30 * m, 0.42, 0.27, 60, 0.12 * m, 0.55), spoon('front', O, 90 + 140 * m, 0.56, 0.3, 65, -0.08 * m, 0.55),
  ];
};
/** A water lily as it is seen from the bank: a bowl of broad curved petals that all taper to one foot and lie over each other, the middle one in front. Behind the golden heart only the tips
 *  of the far petals look out. Some are still half closed, others have fallen wide open. */
export const lotus: Flower = ({ rnd, off }, _, kind) => {
  const shut = kind >= 0.84, open = kind < 0.36 ? 1 : kind < 0.66 ? 0.8 : shut ? 0.4 : 0.6, F: P = [0, 0.02], lead = off(1, 9), m = rnd(2) < 0.5 ? -1 : 1;
  // Each goes out from the foot and then up, as the side of a bowl does.
  const one = (r: Role, a: number, long: number, wide: number, k: number, from: P = F): Petal => { const at = a * open + off(k, 3); return { r, p: petal(from, 90 - at - lead * 0.4, long * (1 + off(k + 1, 0.05)), wide, { belly: 0.56, tip: 1.25, bend: clamped(at / 90) * 0.17 }) }; };
  return [
    ...[-66, 66, -40, 40, -14 * m, 13 * m].map((a, i) => one('back', a, 0.98 - Math.abs(a) * 0.0012, 0.31, 20 + 2 * i, [0, 0.12])),
    ...shut ? [] : [{ r: 'bud', p: oval([0.0, 0.53], 0.25 * open + 0.02, 0.15, off(9, 6)) } satisfies Petal],
    one('inner', -104, 0.86, 0.31, 40), one('inner', 104, 0.86, 0.31, 42), one('front', -76 * m, 0.82, 0.34, 44), one('front', 76 * m, 0.82, 0.34, 46),
    one('inner', 46 * m, 0.7, 0.35, 48), one('front', -44 * m, 0.7, 0.35, 50), one('front', 3 * m, 0.6, 0.38, 52),
  ];
};
const clamped = (v: number) => Math.max(-1, Math.min(1, v));
/** A round leaf on the water, in one piece, with the notch where its stem comes up. */
export const pad = ([x, y]: P, r: number, notch: number, flat = 0.76): P[] => [[x + 0.12 * r * Math.cos(notch * RAD), y + 0.12 * flat * r * Math.sin(notch * RAD)], ...Array.from({ length: 60 }, (_, k): P => { const a = (notch + 14 + k / 59 * 332) * RAD; return [x + r * Math.cos(a), y + flat * r * Math.sin(a)]; })];
/** A rose turned to one side: small petals wound one behind the next about its heart, and three or four long ones that have opened on the side it looks to, each lying over the next. */
export const rose: Flower = ({ rnd, off }, _, kind) => {
  const aside = kind * 360 + off(4, 25), to: P = [Math.cos(aside * RAD), Math.sin(aside * RAD)], m = rnd(6) < 0.5 ? -1 : 1, C: P = [-to[0] * 0.13, 0.5 - to[1] * 0.13], start = rnd(2) * 360, tilt = 0.8 + off(9, 0.06), seed = Math.floor(rnd(3) * 1e5), out: Petal[] = [];
  const turned = (ring: P[]): P[] => ring.map(([x, y]): P => { const u = (x - C[0]) * to[0] + (y - C[1]) * to[1]; return [x + (tilt - 1) * u * to[0], y + (tilt - 1) * u * to[1]]; });
  const wide = (r: Role, at: number, far: number, half: number, k: number, back = 0): Petal => ({ r, p: cup([C[0] + to[0] * back, C[1] + to[1] * back], far * (1 + off(k, 0.05)), aside + m * (at + off(k + 1, 7)) - half, aside + m * (at + off(k + 1, 7)) + half, { round: 0.42, point: 0.12, ruffled: 0.02, every: 0.34, seed: seed + k }) });
  // Behind it two stand up. Then the long ones: each a wide bowl that has slid further towards the light, so that only its rim shows, broad in the middle and running out along both sides.
  out.push(wide('back', 158, 0.5, 84, 20), wide('back', -118, 0.49, 76, 22));
  const s0 = rnd(7) < 0.5 ? -1 : 1, four = rnd(11) < 0.6;
  if (four) out.push(wide('back', 44 * s0, 0.57, 92, 24, 0.22));
  out.push(wide('front', -36 * s0, 0.53, 98, 26, 0.17), wide('back', 26 * s0, 0.48, 100, 28, 0.11), wide('front', -20 * s0, 0.42, 96, 30, 0.055));
  const n = 6 + Math.floor(rnd(8) * 1.99), step = lerp(122, 142, rnd(10));
  for (let i = n - 1; i >= 0; i--) {
    const t = i / (n - 1), a = start + m * i * step, r = 0.15 + 0.2 * t ** 0.9, w = lerp(176, 142, t) + off(10 + i, 9), c: P = [C[0] + to[0] * 0.05 * t, C[1] + to[1] * 0.05 * t];
    out.push({ r: i > 3 ? 'front' : i % 2 ? 'inner' : 'deep', p: turned(cup(c, r * (1 + off(40 + i, 0.05)), a - w / 2, a + w / 2, { round: 0.34, point: i > 3 ? 0.1 : 0 })) });
  }
  // The heart is wound too: sickles that start and end in points, each a third of a turn further and closer in, about a middle that lies to one side. No oval stands in another.
  const c0 = Math.cos(start * RAD), d0 = Math.sin(start * RAD), sickle = (r: Role, turn: number, far: number, deep: number, k: number): Petal => { const a = (start + m * turn) * RAD, c = Math.cos(a), d = Math.sin(a), to = ([x, y]: P): P => [C[0] + 0.02 * c0 + x * c - y * m * d, C[1] + 0.02 * d0 + x * d + y * m * c], w = far * (1 + off(k, 0.06));
    return { r, p: turned(drawn([[-0.98 * w, -0.24 * w], [-0.62 * w, 0.62 * w], [0.06 * w, 0.98 * w], [0.72 * w, 0.64 * w], [1.02 * w, -0.2 * w]], [[1.02 * w, -0.2 * w], [0.5 * w, (0.86 - deep) * w * 0.5], [-0.1 * w, (0.9 - deep) * w], [-0.6 * w, (0.55 - deep) * w], [-0.98 * w, -0.24 * w]]).map(to)) }; };
  return [...out, { r: 'inner', p: turned(oval(C, 0.17, 0.155, start)) }, sickle('front', 200, 0.17, 0.8, 71), sickle('bud', 60, 0.16, 0.95, 72)];
};
