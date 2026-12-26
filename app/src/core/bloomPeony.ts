// The peonies of bloomArt.ts: the flower of peonyOne.ts full on and seen from the side, and where the one or the few blooms of a panel stand.
import type { P } from './geoArt.ts';
import { leaf, RAD, type Flower, type Luck, type Petal, type Role } from './bloomForms.ts';
import { flowerOf, hug, peonyOne, ruffled, type Shape } from './peonyOne.ts';
import { hash, lerp } from './pictureArtSheet.ts';

type Off = Luck['off'];
const grown = (way: number, off: Off) => { let n = 0; return (r: Role, from: P, deg: number, long: number, wide: number, more: Shape = {}): Petal => { n++; return { r, p: ruffled(from, deg + off(n, 5), long * (1 + off(n + 40, 0.06)), wide * (1 + off(n + 80, 0.06)), way * 100 + n, more) }; }; };
/** From the side: the bowl is still closed, small petals look out at its top, and two guards stand off to the sides. */
function aside(way: number, off: Off): Petal[] {
  const F: P = [0, -0.78], one = grown(way, off);
  return [
    one('front', F, 74, 1.72, 0.9, { bend: 0.04, deep: 0.07 }), one('back', F, 112, 1.66, 0.92, { bend: -0.06, lobes: 5, deep: 0.075 }), one('front', F, 150, 1.36, 0.84, { bend: -0.16, deep: 0.07 }), one('back', F, 29, 1.32, 0.82, { bend: 0.16, deep: 0.07 }),
    one('inner', [0, -0.2], 128, 0.96, 0.5, { lobes: 3 }), one('inner', [0, -0.2], 54, 0.94, 0.5, { lobes: 3 }), { r: 'bud', p: hug([0.02, 0.3], 0.46, 92, 170, way + 1, 3) }, { r: 'deep', p: hug([0.02, 0.28], 0.36, 140 + off(61, 12), 170, way + 2, 2, 0.02) }, { r: 'inner', p: hug([0.02, 0.28], 0.34, 48 + off(61, 12), 150, way + 3, 2, 0.02) },
    one('front', F, 133, 1.3, 0.66, { bend: -0.28, deep: 0.075 }), one('front', F, 45, 1.24, 0.64, { bend: 0.28, deep: 0.075 }),
    one('back', F, 66, 1.06, 0.64, { bend: 0.16, lobes: 3, deep: 0.06 }), one('front', F, 106, 0.94, 0.74, { bend: -0.1, lobes: 4, deep: 0.07, slim: 0.9 }),
  ];
}
/** The flower in the measure of bloomForms.ts: its foot at 0, 0 and 1 high. */
const upright = (list: Petal[]): Petal[] => list.map(({ r, p }) => ({ r, p: p.map(([x, y]): P => [x / 2, 0.5 + y / 2]) }));
export const peony: Flower = ({ rnd, off }, _, kind) => { const way = Math.floor(rnd(1) * 1e4) + 2; return upright(kind >= 0.8 ? aside(way, off) : flowerOf(way, 6, 0.06)); };
/** The one great bloom of a panel. Each is drawn a little otherwise. */
const wayOf = (luck: number) => Math.floor(luck * 1e4) + 2;
export const greatPeony: Flower = ({ rnd, off }, _, kind) => {
  const way = wayOf(rnd(1)); if (kind >= 0.8) return upright(aside(way, off).map(({ r, p }) => ({ r: r === 'bud' || r === 'deep' ? 'inner' : r, p })));
  // Broad leaves go out from under it all round and off the edges.
  return upright([...Array.from({ length: 8 }, (_, i) => { const deg = 45 * i + 20 + off(60 + i, 9), a = deg * RAD; return leaf([0.55 * Math.cos(a), 0.55 * Math.sin(a)], deg + off(70 + i, 8), 1.35 + off(80 + i, 0.12), 0.5, (i % 2 ? 1 : -1) * 0.12, 1.15); }).flat(), ...peonyOne(way)]);
};

/** Half of what a flower may measure at most, so that no petal is longer than the 21 in or so a shop handles well. */
const MOST = 21;
/** One great peony stands whole in its panel, a little off the middle, and a gray one further back looks in at the corner that is left free. A long or very large surface gets more of them. */
export function panelOf(w: number, h: number, seed: number) {
  const R = Math.min(0.35 * Math.min(w, h), MOST), nx = Math.max(1, Math.round(w / (2.7 * R))), ny = Math.max(1, Math.round(h / (2.7 * R))), dx = w / nx, dy = h / ny, free = (d: number) => Math.max(0, d / 2 - 1.3 * R);
  const great = Array.from({ length: nx * ny }, (_, n) => { const o = (q: number) => 2 * hash(seed, n, 50 + q) - 1, side = (q: number) => (o(q) < 0 ? -1 : 1) * lerp(0.6, 1, Math.abs(o(q)));
    // How far its petals reach, turned and flipped as garden() in bloomArt.ts will lay it, so that none of them is cut by the edge.
    const turn = 9 * o(3), c = Math.cos(turn * RAD), d = Math.sin(turn * RAD), flip = hash(seed, n, 15) < 0.5 ? -1 : 1, at = peonyOne(wayOf(hash(seed, n, 101))).flatMap(q => q.p).map(([x, y]): P => [(flip * x * c + y * d) * R, (flip * x * d - y * c) * R]);
    const rim = 0.04 * Math.min(w, h), held = (v: number, k: 0 | 1, all: number) => { const low = rim - all / 2 - Math.min(...at.map(q => q[k])), high = all / 2 - rim - Math.max(...at.map(q => q[k])); return low > high ? (low + high) / 2 : Math.max(low, Math.min(high, v)); };
    return { x: held((n % nx + 0.5) * dx - w / 2 + side(1) * free(dx), 0, w), y: held((Math.floor(n / nx) + 0.5) * dy - h / 2 + side(2) * free(dy), 1, h), s: 1, turn, kind: 0, mood: 0 }; });
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: a * (w / 2 - 0.12 * R), y: b * (h / 2 - 0.12 * R), a, b })).map(c => ({ ...c, d: Math.min(...great.map(q => Math.hypot(q.x - c.x, q.y - c.y))) })).sort((p, q) => q.d - p.d);
  return { size: 2 * R, spots: [...great, ...corners.slice(0, 1).map(({ x, y, a, b }) => ({ x, y, s: 0.95, turn: b < 0 ? a * 150 : -a * 35, kind: 1, mood: 1 }))] };
}
