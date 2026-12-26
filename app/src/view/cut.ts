// What shows where a wall is left out so that one can look in: the foot of the wall, cut off low as on a floor plan, and the solid body of a curb or bench that stood against it.
import { bounds, intersect, poly, rect, signedArea, subtract, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import type { Meeting } from '../core/sides.ts';
import { toRoom } from '../core/surface.ts';
import { spansOf } from './shell.ts';

/** How high the foot of a wall is left standing (mm): over the floor of the room, and over the lowest tile of a wall that starts above it, such as at a pan. Our own choice: enough to cover the edges of the tile beside it. */
const STANDS = 50, OVER = 40;
/** A wall whose tile begins higher than this (mm) stands on something else, as over a tub or a counter. */
const LOW = 200;
/** Thinner than this (mm) no wall is; one thicker than `THICK` is only cut where its own drawn thickness ends. */
const THIN = 60, THICK = 260;

export type Foot = { /** In the plan of the room (mm). */ shapes: Poly[]; from: number; to: number; /** Of the wall itself, up to where it is cut: what its tile covers there. */ tiled: Poly[] };
/** The foot of a wall, `thick` drawn, but as far back as the floor on its other side, so that nothing is left bare between them. Null for a wall that does not come down to a floor. */
export function footOf(job: Job, s: Surface, own: Poly[], painted: Poly[], ways: Ring[], indoors: boolean, thick: number): Foot | null {
  const zs = s.outline.map(p => toRoom(s, p)[2]), low = Math.min(...zs), climb = Math.sin(s.place.tiltDeg * Math.PI / 180);
  if (climb < 0.9 || !indoors && low > LOW) return null;
  const base = indoors ? Math.min(0, low) : low, to = Math.max(base + STANDS, low < LOW ? low + OVER : 0), up = (to - s.place.z) / climb, floor = (base - s.place.z) / climb;
  const band = (shapes: Poly[]) => { const b = bounds(shapes.map(p => p.outer)); return shapes.length ? intersect(shapes, [poly(rect(b.x0 - 1, Math.min(b.y0, floor) - 1, b.x1 - b.x0 + 2, up - Math.min(b.y0, floor) + 1))]) : []; };
  // The wall stands behind a curb as well, where its tile is notched, and on the floor under tile that begins higher up; only a doorway goes through it.
  const b = bounds([s.outline]), doors = ways.map(o => bounds([o])).filter(o => o.y0 < up).map((o): [number, number] => [o.x0, o.x1]);
  const spans = [...spansOf(b.x0, b.x1, doors), ...band(painted).map((p): [number, number] => { const q = bounds([p.outer]); return [q.x0, q.x1]; })].sort((p, q) => p[0] - q[0]), runs: [number, number][] = [];
  for (const [x0, x1] of spans) { const last = runs.at(-1); if (last && x0 <= last[1] + 1) last[1] = Math.max(last[1], x1); else runs.push([x0, x1]); }
  const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 0], 1)], floors = job.surfaces.filter(f => f !== s && f.type === 'floor').map(f => f.outline.map((p): Point => { const [x, y] = toRoom(f, p); return [x, y]; }));
  const shapes = runs.flatMap(([x0, x1]) => {
    let back = Infinity;
    for (const f of floors) f.forEach((p, i) => {
      const [m, n] = [p, f[(i + 1) % f.length]].map(q => axes.map(a => (q[0] - o[0]) * (a[0] - o[0]) + (q[1] - o[1]) * (a[1] - o[1])));
      if (Math.abs(m[1] - n[1]) < 2 && -m[1] > THIN && -m[1] < THICK && Math.min(x1, Math.max(m[0], n[0])) - Math.max(x0, Math.min(m[0], n[0])) > 100) back = Math.min(back, -m[1]);
    });
    const deep = back < Infinity ? back : thick, ring = ([[x0, 0], [x1, 0], [x1, -deep], [x0, -deep]] as const).map(([x, out]): Point => { const [p, q] = toRoom(s, [x, 0], out); return [p, q]; });
    // One floor after the other: two of them may share an edge.
    return floors.reduce((left, f) => subtract(left, [poly(signedArea(f) < 0 ? [...f].reverse() : f)]), [poly(signedArea(ring) < 0 ? ring.reverse() : ring)]);
  });
  return { shapes, from: base, to, tiled: band(own) };
}

/** How far down the body goes under a tiled top, such as that of a curb, a bench or a raised hearth (mm): to the foot of the sides that fall away from it. Null for what is not solid, or where a side has something let into it. */
export function bodyUnder(s: Surface, met: Meeting[]): number | null {
  if (s.type !== 'other' || Math.cos(s.place.tiltDeg * Math.PI / 180) < 0.9) return null;
  const sides = met.filter(m => m.corner === 'outside').flatMap(m => m.one.surface === s ? [m.other.surface] : m.other.surface === s ? [m.one.surface] : []).filter(x => x.type === 'other' && Math.abs(Math.cos(x.place.tiltDeg * Math.PI / 180)) < 0.1);
  if (!sides.length || sides.some(x => x.openings.length)) return null;
  const zs = (x: Surface) => x.outline.map(p => toRoom(x, p)[2]), deep = Math.min(...zs(s)) - Math.min(...sides.flatMap(zs));
  return deep > 1 ? deep : null;
}
