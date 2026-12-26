// The flowers of the scrolling vines (vineArt.ts): one ring of broad petals with a notch or a point at their rim, laid the way a wild rose lays them (some over
// both neighbors, some under both, never all round the same way), about a small cluster. Seen tilted, from the side, half closed and as buds. Ours, from how such flowers grow.
import type { P } from './geoArt.ts';
import { drawn } from './bloomForms.ts';
import { hash, lerp, smooth } from './pictureArtSheet.ts';
import type { Flower } from './vineArtBoard.ts';

const RAD = Math.PI / 180;
export type Wild = { /** Petals of a flower: one of these. */ petals: number[]; /** Half the width of a petal of five, as a part of its length. */ half: number; /** How deep the notch in its rim is; less than 0 is a point. */ notch: number; /** How square its shoulders are, 0 to 1. */ full: number; /** Share of the flowers that are seen from the side. */ aside: number };
export type Part = { of: 'flower' | 'stem'; p: P[]; /** The middle of its rim, and the way it looks. */ tip?: { p: P; a: number } };

/** How a flower that is looked at aslant is seen: flattened one way, and its cup opened towards the far side. */
export const seen = (f: Flower, x: number, y: number): P => {
  const s = f.flat ?? 1, a = (f.tilt ?? 0) * RAD, c = Math.cos(a), d = Math.sin(a), n = x * c + y * d, by = (s - 1) * n + 0.42 * (1 - s) * (x * x + y * y) / f.r;
  return [f.x + x + by * c, f.y + y + by * d];
};
/** Where a stem can come out of an open flower: between two petals (radians). */
export const between = (f: Flower): number[] => { const n = f.petals ?? 5; return Array.from({ length: n }, (_, k) => { const t = (f.turn + (k + 0.5) * 360 / n) * RAD, [x, y] = seen(f, Math.cos(t) * f.r * 0.85, Math.sin(t) * f.r * 0.85); return Math.atan2(y - f.y, x - f.x); }); };

type Shape = { half: number; notch: number; full: number; /** One lobe of the rim is higher, by this. */ odd: number; /** Leans to one side towards its rim. */ bend: number; /** At least this wide for its distance from the foot, so that petals close round the heart. */ foot?: number };
/** A petal along x, its foot at 0 and its rim at 1: one easy line all round, drawn in at the middle of its rim to a notch or out to a point. */
const petal = ({ half: w, notch, full, odd, bend, foot = 0 }: Shape): P[] => {
  const N = 26, pow = Math.log(0.5) / Math.log(lerp(0.58, 0.7, full)), tip = lerp(notch < 0 ? 0.95 : 0.8, 0.5, full), mid = (notch < 0 ? 0.05 : 0.15) * w * Math.sign(odd || 1);
  const side = (m: 1 | -1) => Array.from({ length: N + 1 }, (_, i): P => {
    const t = (1 - Math.cos(Math.PI * i / N)) / 2, y = m * Math.max(t < 0.5 ? foot * t : 0, w * Math.sin(Math.PI * t ** pow) ** lerp(1, tip, smooth(0.3, 0.8, t))), off = Math.abs(y - mid * smooth(0.6, 1, t)) / w, x = t * (1 + odd * y / w - notch * smooth(0.6, 1, t) * (notch > 0 ? Math.exp(-((off / 0.5) ** 2)) : Math.exp(-off / 0.4)));
    return [x, y + (mid * smooth(0.8, 1, t) + bend * t * t)];
  });
  return [...side(-1), ...side(1).slice(1, -1).reverse()];
};
const round = (x: number, y: number, r: number, n = 28): P[] => Array.from({ length: n }, (_, i): P => [x + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI)]);

/** The parts of a flower, from the back to the front. Each covers what lies under it. */
export function wildFlower(f: Flower, k: Wild, /** Least radius of a part of the heart. */ least = 0.3, /** The rim cuts through its heart, which is one piece then: a bead cut in half would be a crumb. */ cut = false): Part[] {
  const own = (i: number, j: number) => hash(Math.round(f.x * 97), Math.round(f.y * 97), i * 11 + j) - 0.5, out: Part[] = [];
  const shape = (i: number, half: number): Shape => ({ half: half * (1 + 0.14 * own(i, 1)), notch: (f.kind === 'bud' || f.kind === 'half' ? -0.07 : k.notch) * (1 + 0.5 * own(i, 2)), full: f.kind === 'half' ? Math.min(0.35, k.full) : k.full, odd: 0.045 * (own(i, 3) > 0 ? 1 : -1) * (0.4 + Math.abs(own(i, 3))), bend: 0.16 * own(i, 4) });
  if (f.kind && f.kind !== 'open') {
    // Upright in its own measure: foot at 0, 0, about 1.9 high; then turned the way it looks and set on its stem.
    const a = f.turn * RAD, c = Math.cos(a), s = Math.sin(a), m = own(0, 9) > 0 ? 1 : -1, put = ([x, y]: P): P => [f.x + ((y - 0.95) * c - x * s * m) * f.r, f.y + ((y - 0.95) * s + x * c * m) * f.r];
    const add = (i: number, foot: P, deg: number, long: number, half: number, bend: number) => {
      const o = shape(i, half), at = deg * RAD, C = Math.cos(at), S = Math.sin(at), go = ([x, y]: P): P => put([foot[0] + long * (x * C - y * S), foot[1] + long * (x * S + y * C)]), q = { ...o, bend, foot: 0.4 }, ring = petal(q).map(go), p = go([0.95 - Math.max(0, o.notch), bend * 0.9]), b = go([0.5, bend * 0.25]);
      out.push({ of: 'flower', p: ring, tip: { p, a: Math.atan2(p[1] - b[1], p[0] - b[0]) } });
    };
    // A fan that opens from the cup: the outer petals first, the middle one before them all.
    const w = Math.max(0.85, k.half / 0.5);
    if (f.kind === 'side') { add(1, [0, 0.14], 158, 1.02, 0.36 * w, -0.1); add(2, [0, 0.14], 22, 1.0, 0.36 * w, 0.1); add(3, [0, 0.14], 123, 1.42, 0.31 * w, 0); add(4, [0, 0.14], 57, 1.38, 0.31 * w, 0); add(5, [0, 0.1], 90 + 3 * m, 1.6, 0.31 * w, 0.03 * m); }
    else if (f.kind === 'half') { add(1, [0, 0.12], 119, 1.56, 0.27 * w, 0.08); add(2, [0, 0.12], 61, 1.5, 0.27 * w, -0.08); add(3, [0, 0.08], 90 + 2 * m, 1.72, 0.31 * w, 0.02 * m); }
    else { add(1, [0, 0.1], 98, 1.8, 0.34, -0.05); add(2, [0, 0.1], 74, 1.62, 0.3, 0.2); }
    const b = f.kind === 'bud' ? 1.05 : 0.72;
    out.push({ of: 'stem', p: drawn([[-0.13, -0.1], [-0.3 * b, 0.2], [-0.42 * b, 0.62]], [[-0.42 * b, 0.62], [-0.2 * b, 0.42]], [[-0.2 * b, 0.42], [0, 0.4], [0.2 * b, 0.42]], [[0.2 * b, 0.42], [0.42 * b, 0.62]], [[0.42 * b, 0.62], [0.3 * b, 0.2], [0.13, -0.1]]).map(put) });
    return out;
  }
  const n = f.petals ?? 5, step = 360 / n, half = k.half * (Math.sin(Math.PI / n) / Math.sin(Math.PI / 5)) ** 0.8, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => b % 2 - a % 2 || a - b);
  for (const i of order) {
    const o = { ...shape(i, half), foot: 1.2 * Math.tan(Math.PI / n) }, t = (f.turn + i * step + 5 * own(i, 5)) * RAD, long = f.r * (0.97 + 0.12 * own(i, 6)), c = Math.cos(t), s = Math.sin(t), go = ([x, y]: P): P => seen(f, long * (x * c - y * s), long * (x * s + y * c)), p = go([0.95 - Math.max(0, o.notch), o.bend * 0.9]);
    out.push({ of: 'flower', p: petal(o).map(go), tip: { p, a: Math.atan2(p[1] - f.y, p[0] - f.x) } });
  }
  // The heart: beads close round a button, or one scalloped button where beads would be crumbs.
  const R = Math.max(f.r * 0.23, least * 1.9), beads = R > least * 3.3 && !cut ? 5 : 0, bump = (r: number, m: number, deep: number): P[] => Array.from({ length: 72 }, (_, i): P => { const a = i / 72 * 2 * Math.PI, d = r * (1 + deep * Math.cos(m * a)); return seen(f, d * Math.cos(a + f.turn), d * Math.sin(a + f.turn)); });
  if (beads) { for (let i = 0; i < beads; i++) { const a = i / beads * 2 * Math.PI + f.turn; out.push({ of: 'stem', p: round(R * 0.68 * Math.cos(a), R * 0.68 * Math.sin(a), R * 0.42).map(([x, y]) => seen(f, x, y)) }); } out.push({ of: 'flower', p: bump(Math.max(least * 1.05, R * 0.42), 6, 0) }); }
  else out.push({ of: 'stem', p: bump(R * 1.05, 5, 0.16) });
  return out;
}
