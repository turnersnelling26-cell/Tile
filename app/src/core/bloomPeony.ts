// The peony of bloomArt.ts: ours, from how the flower grows. Each petal has a narrow root and calm sides, and only its lip is ruffled.
import type { P } from './geoArt.ts';
import { drawn, oval, RAD, type Flower, type Petal, type Role } from './bloomForms.ts';
import { hash, lerp, smooth } from './pictureArtSheet.ts';

type Lip = { /** Where the calm sides end and the lip begins, 0 at the root and 1 at the tip. */ belly?: number; bend?: number; /** How deep the lobes of the lip are, in widths of the petal. */ deep?: number; lobes?: number; seed?: number; /** How slowly it widens from its root. */ slim?: number };
/** A petal from its root towards `deg` (90 is up): slim at first, broad near the end, and there a lip in a few uneven lobes. */
export function lipped([x0, y0]: P, deg: number, long: number, wide: number, { belly = 0.66, bend = 0, deep = 0.09, lobes = 4, seed = 1, slim = 1.15 }: Lip = {}): P[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), put = (t: number, o: number): P => { const u = t * long, v = bend * long * t * t * (1.8 - 0.8 * t) + o * wide / 2; return [x0 + u * c - v * s, y0 + u * s + v * c]; };
  const side = (k: 1 | -1) => Array.from({ length: 20 }, (_, i): P => { const t = i / 20; return put(t * belly, k * Math.sin(Math.PI / 2 * t) ** slim); });
  // The lobes are of uneven width; between two of them the lip is drawn in, once deeply.
  const at = [0]; for (let i = 0; i < lobes; i++) at.push(at[i] + lerp(0.6, 1.5, hash(seed, i, 1))); const all = at.at(-1)!, cut = 1 + Math.floor(hash(seed, 9) * (lobes - 1));
  const lip = Array.from({ length: 61 }, (_, i): P => {
    const q = i / 60, a = Math.PI * q; let k = 0; while (k < lobes - 1 && q * all > at[k + 1]) k++;
    const u = (q * all - at[k]) / (at[k + 1] - at[k]), near = Math.exp(-(((q * all - at[cut]) / 0.3) ** 2)), d = 1 + 2 * deep * (Math.sin(Math.PI * u) ** 0.7 * lerp(0.7, 1.3, hash(seed, k, 2)) - 0.45 - 0.9 * near) * smooth(0, 0.16, q) * smooth(1, 0.84, q);
    return put(belly + (1 - belly) * Math.sin(a) ** 0.85 * d + 0.0, Math.cos(a) * (0.35 + 0.65 * d));
  });
  return [...side(1), ...lip, ...side(-1).reverse().slice(0, -1)];
}
/** The ruffled end of a petal: an easy curve with uneven lobes that swell away from the heart of the flower. */
function lip(at: P[], lobes: number, seed: number, deep = 0.042, [hx, hy]: P = [0, 0.42]): P[] {
  const easy = [...drawn(at), at.at(-1)!], n = easy.length - 1, cut = [0]; for (let i = 0; i < lobes; i++) cut.push(cut[i] + lerp(0.7, 1.4, hash(seed, i, 1))); const all = cut.at(-1)!;
  return Array.from({ length: 61 }, (_, i): P => {
    const q = i / 60, f = q * n, j = Math.min(n - 1, Math.floor(f)), x = lerp(easy[j][0], easy[j + 1][0], f - j), y = lerp(easy[j][1], easy[j + 1][1], f - j); let k = 0; while (k < lobes - 1 && q * all > cut[k + 1]) k++;
    const u = (q * all - cut[k]) / (cut[k + 1] - cut[k]), d = deep * (1.8 * Math.sin(Math.PI * u) ** 0.7 * lerp(0.7, 1.3, hash(seed, k, 2)) - 0.9) * smooth(0, 0.08, q) * smooth(1, 0.92, q), l = Math.hypot(x - hx, y - hy) || 1;
    return [x + (x - hx) / l * d, y + (y - hy) / l * d];
  });
}
/** A peony. Two or three of its petals are very large. Its heart is a ball of petals that still hold each other, crossed over one another, with golden stamens looking out at the top;
 *  round it the outer ones have fallen open, and the nearest hides the roots of all the others. */
export const peony: Flower = ({ rnd, off }, _, kind) => {
  const seed = Math.floor(rnd(0) * 1e6), m = rnd(1) < 0.5 ? -1 : 1, slim = lerp(0.92, 1.08, rnd(2)), bow = off(3, 0.12);
  const to = ([x, y]: P): P => [m * (x * slim + bow * (y - 0.4) ** 2), y];
  const one = (r: Role, from: P, deg: number, long: number, wide: number, k: number, more: Lip = {}): Petal => ({ r, p: lipped(from, deg + off(k, 7), long * (1 + off(k + 1, 0.09)), wide * (1 + off(k + 2, 0.09)), { seed: seed + k, ...more }).map(to) });
  const by = (r: Role, ...all: P[][]): Petal => ({ r, p: drawn(...all).map(to) });
  /** One that has fallen open towards us: a calm upper edge that sweeps over the roots of the others, and a ruffled lip below it. */
  const fallen = (r: Role, edge: P[], end: P[], k: number, lobes = 4): Petal => { const j = (q: P, i: number): P => [q[0] + off(k + i, 0.03), q[1] + off(k + i + 7, 0.03)], e = edge.map(j), z = [e.at(-1)!, ...end.map((q, i) => j(q, i + 3)), e[0]]; return { r, p: [...drawn(e), ...lip(z, lobes, seed + k).slice(0, -1)].map(to) }; };
  // From above: two very large petals and smaller ones about a heart that is wound to one side.
  if (kind < 0.3) {
    const M: P = [-0.05, 0.53], out = (r: Role, a: number, long: number, wide: number, k: number, more?: Lip) => one(r, [M[0] + 0.04 * Math.cos(a * RAD), M[1] + 0.04 * Math.sin(a * RAD)], a, long, wide, k, { bend: 0.12, ...more });
    const wound = (r: Role, turn: number, z: number, lift: number): Petal => { const c = Math.cos(turn * RAD) * z, d = Math.sin(turn * RAD) * z, put = (l: P[]) => l.map(([x, y]): P => [M[0] + x * c - (y + lift) * d, M[1] + x * d + (y + lift) * c]);
      return by(r, put([[-0.24, -0.16], [-0.27, 0.04], [-0.17, 0.21], [-0.03, 0.27]]), put([[-0.03, 0.27], [0.05, 0.23], [0.12, 0.25]]), put([[0.12, 0.25], [0.21, 0.18], [0.22, 0.06]]), put([[0.22, 0.06], [0.08, 0.07], [-0.08, -0.01], [-0.24, -0.16]])); };
    return [
      out('back', 150, 0.62, 0.62, 10), out('back', 84, 0.56, 0.6, 15), out('front', 14, 0.68, 0.74, 20, { lobes: 5 }), out('back', 208, 0.56, 0.5, 25), out('front', 282, 0.74, 0.8, 30, { lobes: 5 }),
      out('inner', 112, 0.42, 0.44, 35, { lobes: 3 }), out('inner', 226, 0.42, 0.42, 40, { lobes: 3 }), out('front', 330, 0.4, 0.4, 45, { lobes: 3 }),
      { r: 'inner', p: oval(M, 0.17, 0.17).map(to) }, wound('front', 20 + off(50, 20), 0.98, 0), wound('inner', 150 + off(50, 20), 0.95, 0), wound('front', 268 + off(50, 20), 0.86, 0),
    ];
  }
  // Still half closed: the ball is large, and only three have opened.
  if (kind >= 0.86) return [
    one('back', [0, 0.36], 158, 0.64, 0.44, 10, { bend: -0.16 }), one('back', [0, 0.36], 24, 0.66, 0.46, 15, { bend: 0.16 }), one('inner', [0, 0.36], 96, 0.62, 0.56, 20, { lobes: 5 }),
    { r: 'bud', p: oval([0.03, 0.72], 0.13, 0.12).map(to) }, one('deep', [0.02, 0.42], 108, 0.42, 0.32, 25, { lobes: 3 }),
    by('back', [[0.06, 0.02], [-0.2, 0.12], [-0.36, 0.34], [-0.38, 0.58], [-0.31, 0.75]], [[-0.31, 0.75], [-0.22, 0.74], [-0.15, 0.67]], [[-0.15, 0.67], [-0.06, 0.67], [0.01, 0.58]], [[0.01, 0.58], [0.09, 0.4], [0.12, 0.2], [0.06, 0.02]]),
    by('front', [[-0.1, 0.03], [0.14, 0.06], [0.33, 0.24], [0.42, 0.48], [0.38, 0.72]], [[0.38, 0.72], [0.29, 0.77], [0.22, 0.69]], [[0.22, 0.69], [0.13, 0.68], [0.06, 0.56]], [[0.06, 0.56], [-0.07, 0.4], [-0.15, 0.2], [-0.1, 0.03]]),
    fallen('front', [[-0.5, 0.3], [-0.34, 0.2], [-0.08, 0.2], [0.24, 0]], [[0.14, -0.1], [-0.1, -0.16], [-0.42, -0.02]], 60),
  ];
  const side = kind >= 0.6, C: P = [0, 0.42];
  // The heart: two petals cross before it, a small one stands up behind them, and stamens look out beside that.
  const lean = off(60, 20) * RAD, big = lerp(0.9, 1.12, rnd(61)), turned = ({ r, p }: Petal): Petal => ({ r, p: p.map(([x, y]): P => { const u = x * big, v = (y - 0.34) * big; return [u * Math.cos(lean) - v * Math.sin(lean), 0.34 + u * Math.sin(lean) + v * Math.cos(lean)]; }) });
  const ball = [
    { r: rnd(62) < 0.6 ? 'bud' : 'deep', p: oval([0.02, 0.66], 0.13, 0.12).map(to) } satisfies Petal, one(rnd(62) < 0.6 ? 'deep' : 'front', [-0.02, 0.4], 112, 0.4, 0.3, 35, { lobes: 3, bend: -0.1 }),
    by('inner', [[0.06, 0.12], [-0.14, 0.22], [-0.27, 0.4], [-0.31, 0.57], [-0.25, 0.71]], [[-0.25, 0.71], [-0.17, 0.72], [-0.12, 0.65]], [[-0.12, 0.65], [-0.05, 0.65], [0, 0.57]], [[0, 0.57], [0.07, 0.42], [0.1, 0.28], [0.06, 0.12]]),
    by('front', [[-0.08, 0.12], [0.12, 0.17], [0.28, 0.33], [0.35, 0.53], [0.31, 0.7]], [[0.31, 0.7], [0.23, 0.74], [0.17, 0.66]], [[0.17, 0.66], [0.1, 0.65], [0.05, 0.55]], [[0.05, 0.55], [-0.04, 0.43], [-0.11, 0.3], [-0.08, 0.12]]),
  ].map(turned);
  // From the side: the back ones stand up high, and the skirt has fallen far to both sides.
  if (side) return [
    one('back', C, 128, 0.68, 0.56, 20, { bend: 0.04 }), one('front', C, 50, 0.72, 0.62, 25, { bend: -0.04, lobes: 5 }), one('inner', C, 92, 0.66, 0.5, 30), ...ball,
    fallen('back', [[-0.04, 0.24], [0.16, 0.27], [0.36, 0.34], [0.58, 0.52]], [[0.68, 0.36], [0.55, 0.12], [0.24, 0.02]], 60), fallen('front', [[-0.64, 0.4], [-0.44, 0.31], [-0.14, 0.32], [0.18, 0.12]], [[0.06, 0], [-0.2, -0.08], [-0.52, 0.06]], 80, 5),
  ];
  return [
    one('back', C, 200, 0.7, 0.5, 10, { bend: -0.12 }), one('back', C, -14, 0.72, 0.52, 15, { bend: 0.14 }),
    one('back', C, 146, 0.6, 0.54, 20, { bend: 0.06 }), one('front', C, 48, 0.76, 0.7, 25, { bend: -0.06, lobes: 5 }), one('inner', C, 98, 0.58, 0.5, 30), ...ball,
    fallen('back', [[-0.06, 0.22], [0.14, 0.24], [0.3, 0.28], [0.46, 0.4]], [[0.53, 0.18], [0.4, -0.02], [0.14, -0.08]], 60, 3), fallen('front', [[-0.52, 0.36], [-0.36, 0.27], [-0.1, 0.29], [0.2, 0.08]], [[0.1, -0.08], [-0.12, -0.17], [-0.42, -0.02]], 80, 5),
  ];
};
