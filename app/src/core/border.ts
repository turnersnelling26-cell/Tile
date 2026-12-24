// Where a border runs: its band, its sides and its corners. Works for any outline, square or not.
import type { BorderLayer } from './job.ts';
import { crossesItself, signedArea, type Point, type Poly, type Ring } from './geometry.ts';
import { designSize } from './inlayDesign.ts';
import { MM_PER_IN } from './units.ts';

export type Side = {
  /** Where the band's outer edge starts, and the way it runs (degrees). The room is on its left. */ from: Point; deg: number;
  /** The first and last point along the side that the band reaches, corners cut on the diagonal included. */ start: number; end: number;
  /** The part of the band that belongs to this side, without the joints at its corners. */ area: Ring;
  /** It ends on a diagonal cut, so its pieces have to be trimmed. */ diagonal: boolean;
  /** Inlay: how many whole repeats, and how much longer each is than drawn (1 is as drawn). For tile, 0 and 1. */ repeats: number; stretch: number;
};
export type Corner = { /** Lower left of the block, when the border comes in from the left. */ at: Point; deg: number; /** Points into the room. */ inward: boolean; area: Ring };
export type BorderPlan = { band: Poly; sides: Side[]; blocks: Corner[]; /** Corners that are not square, so are cut on the diagonal although blocks were asked for. */ skewed: number };

/** A block is square, so it only fits a corner that is, within this many degrees: 1/5 mm on a 100 mm block. */
const SQUARE = 0.1;

export const inlayFill = (l: BorderLayer) => l.fill.type === 'inlay' ? l.fill : null;
export const isMitred = (l: BorderLayer): boolean => l.fill.type === 'inlay' ? l.fill.miter : l.fill.corner === null;
/** How much the drawing is enlarged so its height is the width of the band. */
export const borderScale = (l: BorderLayer): number => { const f = inlayFill(l); return f ? l.width / (designSize(f.design.repeat)[1] * MM_PER_IN) : 1; };

/** Anticlockwise, without points that do not turn. */
function tidyRing(outline: Ring): Ring {
  let r = signedArea(outline) < 0 ? [...outline].reverse() : outline;
  r = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.01; });
  return r.filter((_, i) => Math.abs(turnAt(r, i)) > 0.01);
}
function turnAt(r: Ring, i: number): number {
  const o = r[(i + r.length - 1) % r.length], p = r[i], q = r[(i + 1) % r.length], a = [p[0] - o[0], p[1] - o[1]], b = [q[0] - p[0], q[1] - p[1]];
  return Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI;
}

/** `outline` is the line the border follows: the edge of the surface, or an outline of its own. */
export function planBorder(layer: BorderLayer, outline: Ring): BorderPlan {
  const ring = tidyRing(outline), n = ring.length, w = layer.width, rad = Math.PI / 180, wide = new Error(`${layer.name}: the band is too wide, or too far in, for the shape it follows.`);
  if (n < 3) throw new Error(`${layer.name}: the outline it follows has no area.`);
  const turns = ring.map((_, i) => turnAt(ring, i)), slope = turns.map(t => Math.tan(t / 2 * rad));
  const dirs = ring.map((p, i): Point => { const q = ring[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / len, (q[1] - p[1]) / len]; });
  /** The outline moved in by `t`, corner by corner. */
  const inside = (t: number): Ring => {
    const r = ring.map((p, i): Point => { const [x, y] = dirs[i], k = t * slope[i]; return [p[0] + x * k - y * t, p[1] + y * k + x * t]; });
    const gone = r.some((p, i) => { const q = r[(i + 1) % n], [x, y] = dirs[i]; return (q[0] - p[0]) * x + (q[1] - p[1]) * y < 0.1; });
    if (gone || crossesItself(r)) throw wide;
    return r;
  };
  const outer = inside(layer.inset), inner = inside(layer.inset + w), fill = inlayFill(layer), miter = isMitred(layer);
  const square = turns.map(t => !miter && Math.abs(Math.abs(t) - 90) < SQUARE);
  // Tile blocks stand a joint away from the runs. Inlay pieces already carry half a joint on every side.
  const gap = fill ? 0 : layer.joint;
  const blocks: Corner[] = [];
  const sides = outer.map((p, i): Side => {
    const e = (i + 1) % n, q = outer[e], [x, y] = dirs[i], len = (q[0] - p[0]) * x + (q[1] - p[1]) * y;
    const at = (u: number, v: number): Point => [p[0] + x * u - y * v, p[1] + y * u + x * v];
    /** How far from the corner the side stops, at its outer and its inner edge. */
    const stop = (c: number): [number, number] => square[c] ? turns[c] > 0 ? [w, w] : [0, 0] : [0, w * slope[c]];
    const joint = (c: number) => square[c] ? gap : layer.joint / 2 / Math.cos(turns[c] / 2 * rad);
    const [a0, b0] = stop(i), [a1, b1] = stop(e), j0 = joint(i), j1 = joint(e), start = Math.min(a0, b0), end = len - Math.min(a1, b1);
    if (len - a0 - a1 - j0 - j1 < 0.1 || len - b0 - b1 - j0 - j1 < 0.1) throw wide;
    if (square[e]) {
      const from = turns[e] > 0 ? len - w : len;
      blocks.push({ at: at(from, 0), deg: Math.atan2(y, x) / rad, inward: turns[e] < 0, area: [at(from, 0), at(from + w, 0), at(from + w, w), at(from, w)] });
    }
    const drawn = fill ? designSize(fill.design.repeat)[0] * MM_PER_IN * borderScale(layer) : 0, repeats = fill ? Math.max(1, Math.round((end - start) / drawn)) : 0;
    return {
      from: p, deg: Math.atan2(y, x) / rad, start, end, diagonal: !square[i] || !square[e], repeats, stretch: fill ? (end - start) / repeats / drawn : 1,
      area: [at(a0 + j0, 0), at(len - a1 - j1, 0), at(len - b1 - j1, w), at(b0 + j0, w)],
    };
  });
  return { band: { outer, holes: [inner] }, sides, blocks, skewed: miter ? 0 : square.filter(s => !s).length };
}
