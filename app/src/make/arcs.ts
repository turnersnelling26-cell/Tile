// Turns outlines made of many short lines back into a few straight lines and arcs, so a machine follows smooth curves.
// The same method as `fit_arcs` in fabrication/src/opus_sectile/dxf.py.
import type { Point, Ring } from '../core/geometry.ts';

/** Goes from `at` to the next one: straight when `bulge` is 0, otherwise along an arc. The bulge is the tangent of a quarter of the
 *  angle it turns, positive anticlockwise, as in a DXF file. */
export type Segment = { at: Point; bulge: number };

const MOST_POINTS = 400, MOST_RADIUS = 1e5;
const wrap = (a: number) => { const t = (a + Math.PI) % (2 * Math.PI); return (t < 0 ? t + 2 * Math.PI : t) - Math.PI; };
const middle = ([a, b]: Point, [c, d]: Point): Point => [(a + c) / 2, (b + d) / 2];

function isLine(p: Ring, tolerance: number): boolean {
  const [x0, y0] = p[0], [x1, y1] = p[p.length - 1], long = Math.hypot(x1 - x0, y1 - y0), u = (x1 - x0) / long, v = (y1 - y0) / long;
  return long > 1e-9 && p.every(([x, y]) => { const t = (x - x0) * u + (y - y0) * v; return t > -tolerance && t < long + tolerance && Math.abs((x - x0) * v - (y - y0) * u) <= tolerance; });
}

/** The angle turned by the arc through the first, middle and last point, or null when some point is further from it than `tolerance`. */
function arcAngle(p: Ring, tolerance: number): number | null {
  const [a, b, c] = [p[0], p[p.length >> 1], p[p.length - 1]], d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const [q, r, s] = [a, b, c].map(([x, y]) => x * x + y * y), x = (q * (b[1] - c[1]) + r * (c[1] - a[1]) + s * (a[1] - b[1])) / d, y = (q * (c[0] - b[0]) + r * (a[0] - c[0]) + s * (b[0] - a[0])) / d;
  const radius = Math.hypot(a[0] - x, a[1] - y), off = (o: Point) => Math.abs(Math.hypot(o[0] - x, o[1] - y) - radius), at = (o: Point) => Math.atan2(o[1] - y, o[0] - x);
  if (radius > MOST_RADIUS) return null;
  let total = 0;
  for (let i = 1; i < p.length; i++) {
    // The lines of a curve cut its corners a little, so their middles may be further off.
    if (off(p[i]) > tolerance || off(middle(p[i - 1], p[i])) > 2 * tolerance) return null;
    const step = wrap(at(p[i]) - at(p[i - 1]));
    if (!step || (total && Math.sign(step) !== Math.sign(total))) return null; // it turns back
    total += step;
  }
  return Math.abs(total) <= Math.PI + 1e-9 ? total : null;
}

function from(r: Ring, start: number, tolerance: number): Segment[] {
  const p = [...r.slice(start), ...r.slice(0, start), r[start]], out: Segment[] = [];
  for (let i = 0; i < p.length - 1;) {
    let next = i + 1, bulge = 0, line = true, arc = true;
    for (let j = i + 2; j < p.length && j <= i + MOST_POINTS && (line || arc); j++) {
      const run = p.slice(i, j + 1);
      if (line && (line = isLine(run, tolerance))) { next = j; bulge = 0; }
      if (arc && !line) { const angle = arcAngle(run, tolerance); if (angle === null) arc = false; else { next = j; bulge = Math.tan(angle / 4); } }
    }
    out.push({ at: p[i], bulge });
    i = next;
  }
  return out;
}

/** A closed outline as lines and arcs, with every corner of it within `tolerance`. It has no natural start, so the sharpest corner, the place
 *  where a straight side meets a curve, and the end of the first line or arc from the better of those are tried. */
export function fitArcs(r: Ring, tolerance: number): Segment[] {
  const n = r.length, turn = r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n]; return Math.abs(wrap(Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]))); });
  const most = (v: number[]) => v.reduce((best, x, i) => x > v[best] + 1e-9 ? i : best, 0);
  const fewest = (a: Segment[], b: Segment[]) => b.length < a.length ? b : a, [a, b] = [most(turn), most(turn.map((t, i) => Math.abs(t - turn[(i + n - 1) % n])))].map(i => from(r, i, tolerance));
  const best = fewest(a, b);
  return best.length < 3 ? best : fewest(best, from(r, r.indexOf(best[1].at), tolerance));
}
