// What a drawing of thousands of tiles needs for every one of them: its outline, and where a letter fits on it. A floor of penny rounds has the same tile
// thousands of times, and the same wall is drawn in several papers, so both are worked out once and kept.
import type { Point, Poly, Ring } from '../core/geometry.ts';
import { fixed, path } from '../make/cutfile.ts';
import { labelPoint } from '../make/nest.ts';

/** How far the corners of a ring may lie from a circle to be drawn as one (mm). The layout rounds to thousandths. */
const TRUE = 0.01, /** A ring with fewer corners is a shape of its own. */ CORNERS = 16;
/** The circle a round tile is drawn from, or null for every other outline. */
export function circleOf(r: Ring): { at: Point; radius: number } | null {
  const n = r.length; if (n < CORNERS) return null;
  let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; }
  x /= n; y /= n;
  const radius = Math.hypot(r[0][0] - x, r[0][1] - y), side = 2 * radius * Math.sin(Math.PI / n);
  for (let i = 0; i < n; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % n]; if (Math.abs(Math.hypot(a - x, b - y) - radius) > TRUE || Math.abs(Math.hypot(c - a, d - b) - side) > 4 * TRUE) return null; }
  return { at: [x, y], radius };
}

const outlines = new WeakMap<Ring, string>();
/** A quarter of a circle as one curve: how far its handles reach, as a part of the radius. It is off by less than 0.03 % of it. */
const REACH = 0.5522847;
/** The curves of a round tile from its leftmost point on: the same for every tile of a size. Arcs would say it shorter, but the browser writes each of them into a PDF as a long row of curves. */
const curves = (R: number): string => {
  const f = REACH, quarters = [[0, -f, 1 - f, -1, 1, -1], [f, 0, 1, 1 - f, 1, 1], [0, f, f - 1, 1, -1, 1], [-f, 0, -1, f - 1, -1, -1]];
  return `c${quarters.map(q => q.map(v => fixed(v * R)).join(' ')).join(' ')}Z`;
};
/** An outline for the `d` of a path, like `path`, but a round tile is four curves in place of a long row of corners. */
export function ringPath(r: Ring): string {
  let d = outlines.get(r);
  if (d === undefined) { const c = circleOf(r); outlines.set(r, d = c ? `M${fixed(c.at[0] - c.radius)} ${fixed(-c.at[1])}${curves(c.radius)}` : path(r)); }
  return d;
}
/** A piece with its holes, for the `d` of a path. */
export const shapePath = (p: Poly): string => p.holes.length ? [p.outer, ...p.holes].map(ringPath).join('') : ringPath(p.outer);

type Room = ReturnType<typeof labelPoint>;
/** By the shape itself, and by its form wherever it lies: from its first corner, in thousandths. */
const spots = new WeakMap<Poly, Room>(), forms = new Map<string, Room>(), MOST = 20000;
/** `labelPoint`, worked out once for all tiles of the same form that lie the same way round. */
export function spotOn(shape: Poly): Room {
  const had = spots.get(shape); if (had) return had;
  const [x, y] = shape.outer[0], form = [shape.outer, ...shape.holes].map(r => r.map(([a, b]) => `${Math.round((a - x) * 1000)},${Math.round((b - y) * 1000)}`).join(' ')).join('/');
  let of = forms.get(form);
  if (!of) { const { at, room } = labelPoint(shape); if (forms.size >= MOST) forms.clear(); forms.set(form, of = { at: [at[0] - x, at[1] - y], room }); }
  const out: Room = { at: [of.at[0] + x, of.at[1] + y], room: of.room }; spots.set(shape, out); return out;
}
