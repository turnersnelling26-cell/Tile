// One peony, seen a little from the side: ours, from how the flower grows. Its heart is wound in clear rings, each darker than the one about it; it lies in a bowl of cupped petals, and broad guard petals have fallen open round it.
// Every large petal sweeps to one foot below the middle. Its sides are calm; only its lip is ruffled, in round lobes of uneven width with a sharp notch between two of them.
import type { P } from './geoArt.ts';
import { RAD, type Petal, type Role } from './bloomForms.ts';
import { curve, hash, lerp, smooth } from './pictureArtSheet.ts';

export type Shape = { /** Bends to its left by this share of its length. */ bend?: number; lobes?: number; /** How deep the notches of the lip are, in inches of a flower 30 across. */ deep?: number; /** Where the calm sides end: 0 at the foot, 1 at the tip. */ sides?: number; /** How slowly it widens from its root. */ slim?: number; /** Lifts one corner of the lip above the other. */ tilt?: number; /** Draws the middle of the lip in, as a rim does that is nearest to us. */ sag?: number };
export function ruffled([x0, y0]: P, deg: number, long: number, wide: number, seed: number, { bend = 0, lobes = 4, deep = 0.05, sides = 0.7, slim = 1, tilt = 0, sag = 0 }: Shape = {}): P[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  // The middle line is a bow; what lies beside it is set off square to that.
  const put = (t: number, o: number): P => { const u = t * long, v = bend * long * t * t, d = Math.atan(2 * bend * t), a = u - o * Math.sin(d), b = v + o * Math.cos(d); return [x0 + a * c - b * s, y0 + a * s + b * c]; };
  const half = (t: number) => wide / 2 * Math.sin(Math.PI / 2 * t) ** slim, N = 24, side = (k: 1 | -1) => Array.from({ length: N }, (_, i): P => put(i / N * sides, k * half(i / N)));
  const at = [0]; for (let i = 0; i < lobes; i++) at.push(at[i] + lerp(0.45, 1.75, hash(seed, i, 1))); const all = at[lobes];
  const lip = Array.from({ length: 81 }, (_, i): P => {
    const q = i / 80, a = Math.PI * q; let k = 0; while (k < lobes - 1 && q * all > at[k + 1]) k++;
    const u = (q * all - at[k]) / (at[k + 1] - at[k]), lobe = Math.sin(Math.PI * u) ** 0.62, cut = lerp(hash(seed, k, 3), hash(seed, k + 1, 3), u), d = 1.3 * deep * ((lobe - 1) * lerp(0.2, 1.7, cut) + 0.5) * smooth(0, 0.1, q) * smooth(1, 0.9, q);
    const x = Math.cos(a), o = wide / 2 * Math.sign(x) * Math.abs(x) ** 0.86, t = sides + (1 - sides) * Math.sin(a) ** 0.72 * (1 - sag * Math.sin(a) ** 2) + tilt * x * Math.sin(a) ** 0.5;
    return put(t + d / long * (0.35 + 0.65 * Math.sin(a)), o + d * Math.cos(a));
  });
  return [...side(1), ...lip, ...side(-1).reverse().slice(0, -1)];
}

/** A petal that has fallen open towards us: a calm upper edge, and under it a lip in lobes. */
function saucer(edge: P[], under: P[], seed: number, lobes: number, deep = 0.06): P[] {
  const top = curve(edge), low = curve([edge.at(-1)!, ...under, edge[0]], false, 16), n = low.length - 1;
  return [...top.slice(0, -1), ...low.map(([x, y], i): P => { const q = i / n, k = Math.min(lobes - 1, Math.floor(q * lobes)), u = q * lobes - k, d = deep * ((Math.sin(Math.PI * u) ** 0.62 - 1) * lerp(0.3, 1.6, lerp(hash(seed, k, 3), hash(seed, k + 1, 3), u)) + 0.5) * smooth(0, 0.12, q) * smooth(1, 0.88, q), l = Math.hypot(x, y) || 1; return [x + x / l * d, y + y / l * d]; }).slice(0, -1)];
}
/** One petal of a ring about the heart: from the middle out to `r`, `wide` degrees of it about `at`. It hugs what it holds at both ends and stands off in between; its rim is in lobes. */
export function hug([x, y]: P, r: number, at: number, wide: number, seed: number, lobes = 3, deep = 0.035, flat = 0.88): P[] {
  const rim = Array.from({ length: 61 }, (_, i): P => { const q = i / 60, k = Math.min(lobes - 1, Math.floor(q * lobes)), lobe = Math.sin(Math.PI * (q * lobes - k)) ** 0.62, a = (at + wide * (q - 0.5)) * RAD, d = r * (0.72 + 0.28 * Math.sin(Math.PI * q) ** 0.6) + deep * (lobe - 1) * lerp(0.5, 1.3, hash(seed, k)) * smooth(0, 0.15, q) * smooth(1, 0.85, q); return [x + d * Math.cos(a), y + flat * d * Math.sin(a)]; });
  return [...rim, [x, y]];
}

/** The flower from its last petal to its first, about 2 across, y up, 0, 0 in its middle. */
export const peonyOne = (way = 1): Petal[] => way > 1 ? flowerOf(way, 3, 0.03) : flowerOf(1, 0, 0);
/** The same with its petals turned by up to so many degrees and longer or shorter by up to such a share. */
export function flowerOf(way: number, turned: number, sized: number): Petal[] {
  const F: P = [0.04, -0.5], C: P = [0.02, -0.08], H: P = [0.05, 0.3], j = (k: number, most: number) => (2 * hash(way, k, 7) - 1) * most;
  let n = 0; const one = (r: Role, from: P, deg: number, long: number, wide: number, more: Shape = {}): Petal => { n++; return { r, p: ruffled(from, deg + j(n, turned), long * (1 + j(n + 40, sized)), wide * (1 + j(n + 80, sized)), way * 100 + n, more) }; };
  const ring = (r: Role, far: number, at: number, wide: number, lobes: number, deep?: number): Petal => { n++; return { r, p: hug(H, far * (1 + j(n + 40, sized)), at + j(n, 2 * turned), wide, way * 100 + n, lobes, deep) }; };
  return [
    // guards behind: one very broad, the others less, none like the next
    one('front', F, 112, 1.6, 1.16, { bend: -0.03, lobes: 5, deep: 0.085 }), one('back', F, 47, 1.42, 0.96, { bend: 0.1, lobes: 4, deep: 0.08 }), one('back', F, 158, 1.24, 0.92, { bend: -0.16, lobes: 4, deep: 0.085 }),
    one('back', C, 288, 1.06, 0.86, { bend: 0.1, lobes: 4, deep: 0.065 }), one('back', C, 192, 1.16, 0.8, { bend: -0.1, lobes: 3, deep: 0.06 }),
    one('front', C, 338, 1.2, 0.94, { bend: 0.12, lobes: 4, deep: 0.07 }), one('front', C, 240, 1.1, 0.92, { bend: -0.08, lobes: 4, deep: 0.075 }),
    // the far side of the bowl
    one('front', F, 66, 1.4, 0.8, { bend: 0.05, lobes: 4, deep: 0.075 }), one('front', F, 124, 1.34, 0.84, { bend: -0.1, lobes: 4, deep: 0.075 }),
    // the heart in three rings: each petal begins behind the one before it
    ring('inner', 0.5, 98, 150, 4), ring('inner', 0.45, 196, 140, 3), ring('inner', 0.46, 6, 140, 3),
    ring('bud', 0.33, 50, 170, 3, 0.03), ring('bud', 0.31, 172, 160, 3, 0.03), ring('bud', 0.31, 285, 150, 2, 0.02),
    ring('deep', 0.22, 115 + j(91, 30), 200, 2, 0.015), ring('bud', 0.2, 0 + j(91, 30), 190, 2, 0.015), ring('deep', 0.17, 245 + j(91, 30), 190, 1, 0),
    // the near side of the bowl
    one('front', F, 150, 1.12, 0.58, { bend: -0.33, lobes: 4, deep: 0.055, slim: 0.9 }), one('front', F, 34, 1.06, 0.54, { bend: 0.32, lobes: 3, deep: 0.055, slim: 0.9 }),
    one('inner', F, 56, 0.64, 0.52, { bend: 0.24, lobes: 3 }), one('back', F, 124, 0.68, 0.54, { bend: -0.18, lobes: 3, deep: 0.055 }), one('front', F, 90, 0.54, 0.5, { bend: 0.1, lobes: 4, deep: 0.06 }),
    // two that have fallen towards us, one half over the other: they hold the bowl and hide the foot where all the others meet
    { r: 'front', p: saucer([[0.1, -0.56], [0.3, -0.42], [0.5, -0.27], [0.62, -0.1]], [[0.68, -0.3], [0.56, -0.52], [0.26, -0.7], [-0.02, -0.66]], way * 100 + 1, 4) },
    { r: 'front', p: saucer([[-0.68, -0.08], [-0.54, -0.26], [-0.24, -0.42], [0.12, -0.46], [0.36, -0.4]], [[0.3, -0.6], [0.04, -0.8], [-0.34, -0.74], [-0.66, -0.42]], way * 100, 4) },
  ];
}
/** The stones its petals may be of. The leaves and what lies under them are of others. */
export const PETALS = ['alba', 'paonazzo', 'blushveined', 'petal', 'rosato', 'blush'];
