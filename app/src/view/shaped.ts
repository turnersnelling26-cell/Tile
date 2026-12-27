// Tile that is not flat, at its true depth: ribs, waves, beveled, cushion and pyramid faces, and stacked stone. Each face is cut into flat facets by rule, in shapes of our own, and
// every piece is cut out of the facets of its whole tile, so that a cut shows the profile it goes through. `thickness` of a material is its highest point and `relief.height` how
// far the lowest lies below it; `relief.spacing` is how far apart ribs, waves and stones are, or how wide a bevel or rounded edge is. Needs no browser.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import { intersect, signedArea, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isShaped, type Material } from '../core/job.ts';
import { hash, randoms } from './slab.ts';
import { STARTS, type Solid } from './solid.ts';

type Form = Pick<Material, 'bumps' | 'relief' | 'thickness'>;
/** A flat part of a face: how far below the highest point each spot of it lies (mm), and which way it looks there. */
export type Facet = { ring: Ring; below: (p: Point) => number; normal: (p: Point) => [number, number, number]; /** It ends in steps, so it has sides of its own. */ steps: boolean; /** How light its stone is, 1 as the tile. */ tone?: number };

/** How far the lowest point lies below the highest: never so far that less than a third of the tile is left. */
export const depthOf = (m: Form): number => isShaped(m) ? Math.min(m.relief.height, m.thickness * 0.65) : 0;
/** How much lower the face can be at the edge of a tile, where the grout meets it. */
export const edgeBelow = (m: Form): number => depthOf(m);

const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
/** A flat facet through three points given with their depth. */
function plane(ring: Ring, a: [Point, number], b: [Point, number], c: [Point, number]): Facet {
  const [u, v, w] = [b[0][0] - a[0][0], b[0][1] - a[0][1], a[1] - b[1]], [p, q, r] = [c[0][0] - a[0][0], c[0][1] - a[0][1], a[1] - c[1]], n = unit(v * r - w * q, w * p - u * r, u * q - v * p), up = n[2] < 0 ? n.map(x => -x) as typeof n : n;
  return { ring, below: ([x, y]) => a[1] + ((x - a[0][0]) * up[0] + (y - a[0][1]) * up[1]) / up[2], normal: () => up, steps: false };
}

/** The facets of one whole tile. `seed` sets the stones of stacked stone apart from tile to tile, and `turn` (degrees) is how far a tile that comes onto itself was turned, its ribs with it. */
export function facetsOf(m: Form, whole: Ring, seed: string, turn = 0): Facet[] {
  const deep = depthOf(m), r = signedArea(whole) > 0 ? whole : whole.toReversed();
  const sides = r.map((p, i) => { const q = r[(i + 1) % r.length]; return [q[0] - p[0], q[1] - p[1]] as Point; }), long = sides.reduce((a, s) => Math.hypot(...s) > Math.hypot(...a) + 0.01 ? s : a);
  if (m.bumps === 'bevel' || m.bumps === 'cushion' || m.bumps === 'pyramid') {
    // A pyramid rises to the middle from every side; a bevel stops at a flat field.
    const mid = r.reduce((t, p) => [t[0] + p[0] / r.length, t[1] + p[1] / r.length] as Point, [0, 0] as Point), reach = Math.min(...sides.map((s, i) => Math.abs((mid[0] - r[i][0]) * s[1] - (mid[1] - r[i][1]) * s[0]) / Math.hypot(...s)));
    const share = m.bumps === 'pyramid' ? 1 : Math.min(0.8, m.relief.spacing / reach), top = r.map(([x, y]) => [x + (mid[0] - x) * share, y + (mid[1] - y) * share] as Point);
    if (m.bumps === 'cushion') {
      // A quarter round in narrow strips, each lit as part of the curve: steep at the edge, level where it meets the field.
      const steps = [0, 0.06, 0.2, 0.45, 1], ring = (t: number) => r.map(([x, y]) => [x + (mid[0] - x) * share * t, y + (mid[1] - y) * share * t] as Point), down = (t: number) => deep * (1 - Math.sqrt(1 - (1 - t) ** 2)), wide = reach * share;
      return [...steps.slice(1).flatMap((b, k) => { const a = steps[k], [low, high] = [ring(a), ring(b)]; return r.map((p, i): Facet => {
        const j = (i + 1) % r.length, [sx, sy] = sides[i], l = Math.hypot(sx, sy), apart = Math.abs((mid[0] - p[0]) * sy - (mid[1] - p[1]) * sx) / l * share;
        return { ...plane([low[i], low[j], high[j], high[i]], [low[i], down(a)], [low[j], down(a)], [high[j], down(b)]),
          normal: q => { const t = Math.min(1, Math.max(0, -((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / l / apart)), s = Math.min(3, deep / wide * (1 - t) / Math.sqrt(Math.max(0.01, 1 - (1 - t) ** 2))); return unit(sy / l * s, -sx / l * s, 1); } };
      }); }), { ring: top, below: () => 0, normal: () => [0, 0, 1], steps: false }];
    }
    const slopes = r.map((p, i) => { const j = (i + 1) % r.length; return share === 1 ? plane([p, r[j], mid], [p, deep], [r[j], deep], [mid, 0]) : plane([p, r[j], top[j], top[i]], [p, deep], [r[j], deep], [top[j], 0]); });
    return share === 1 ? slopes : [...slopes, { ring: top, below: () => 0, normal: () => [0, 0, 1], steps: false }];
  }
  // The others run along the tile: u along its long side, v across it.
  const l = Math.hypot(...long), by = turn * Math.PI / 180, [cu, su] = turn ? [(long[0] * Math.cos(by) - long[1] * Math.sin(by)) / l, (long[0] * Math.sin(by) + long[1] * Math.cos(by)) / l] : [long[0] / l, long[1] / l], uv = r.map(([x, y]) => [x * cu + y * su, y * cu - x * su]), u0 = Math.min(...uv.map(p => p[0])), u1 = Math.max(...uv.map(p => p[0])), v0 = Math.min(...uv.map(p => p[1])), v1 = Math.max(...uv.map(p => p[1]));
  const at = (u: number, v: number): Point => [u * cu - v * su, u * su + v * cu], across = ([x, y]: Point) => y * cu - x * su, box = (a: number, b: number, c: number, d: number): Ring => [at(a, c), at(b, c), at(b, d), at(a, d)];
  if (m.bumps === 'ledger') {
    const random = randoms(hash(seed)), out: Facet[] = [];
    for (let v = v0; v < v1 - 0.01;) {
      let top = v + m.relief.spacing * (0.7 + 0.7 * random()); if (v1 - top < m.relief.spacing * 0.5) top = v1;
      for (let u = u0; u < u1 - 0.01;) {
        let end = u + m.relief.spacing * (2.5 + 5 * random()); if (u1 - end < m.relief.spacing * 1.5) end = u1;
        // Each stone stands out by its own amount and leans a little.
        const down = deep * (0.2 + 0.55 * random()), lean = 0.2 * deep * random(), tip = 0.2 * deep * random(), ring = box(u, end, v, top);
        out.push({ ...plane(ring, [ring[0], down + lean], [ring[1], down + tip], [ring[2], down]), steps: true, /* no two stones of a panel are of one shade */ tone: 0.72 + 0.28 * (down * 97 % 1) }); u = end;
      }
      v = top;
    }
    return out;
  }
  // Ribs and waves come out whole over the width of the tile, so that they run on from one row to the next.
  const n = Math.max(1, Math.round((v1 - v0) / m.relief.spacing)), one = (v1 - v0) / n, wave = m.bumps === 'waves', cuts = wave ? Array.from({ length: 9 }, (_, i) => i / 8) : [0, 0.03, 0.12, 0.28, 0.5, 0.72, 0.88, 0.97, 1];
  const down = (t: number) => wave ? 0.5 - 0.5 * Math.cos(2 * Math.PI * t) : 1 - Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), slope = (t: number) => wave ? Math.PI * Math.sin(2 * Math.PI * t) : 2 * (2 * t - 1) / Math.sqrt(Math.max(0.03, 1 - (2 * t - 1) ** 2));
  return Array.from({ length: n }, (_, k) => cuts.slice(1).map((b, i): Facet => {
    const a = cuts[i], from = v0 + k * one, da = deep * down(a), db = deep * down(b), t = (p: Point) => Math.min(1, Math.max(0, (across(p) - from) / one));
    return { ring: box(u0, u1, from + a * one, from + b * one), steps: false, below: p => da + (db - da) * Math.min(1, Math.max(0, (t(p) - a) / (b - a))),
      normal: p => { const s = deep * slope(t(p)) / one, v = unit(0, s, 1); return [-v[1] * su, v[1] * cu, v[2]]; } };
  })).flat();
}

/** What of a convex ring lies inside another convex one, both running anticlockwise. */
function clip(ring: Ring, by: Ring): Ring {
  let out = ring;
  for (let i = 0; i < by.length && out.length; i++) {
    const [ax, ay] = by[i], [bx, by_] = by[(i + 1) % by.length], side = ([x, y]: Point) => (bx - ax) * (y - ay) - (by_ - ay) * (x - ax), next: Ring = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length], s = side(p), t = side(q);
      if (s >= 0) next.push(p);
      if (s > 0 && t < 0 || s < 0 && t > 0) next.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]);
    });
    out = next;
  }
  return out;
}
const anticlockwise = (r: Ring): Ring => signedArea(r) > 0 ? r : r.toReversed();
const convex = (r: Ring): boolean => r.every((p, i) => { const q = r[(i + 1) % r.length], s = r[(i + 2) % r.length]; return (q[0] - p[0]) * (s[1] - q[1]) - (q[1] - p[1]) * (s[0] - q[0]) > -1e-3; });

/** The facets of a piece that is cut from a tile, each cut to the piece. */
export function pieceFacets(m: Form, whole: Ring, shape: Poly, seed: string, turn = 0): { ring: Ring; /** Where a hole is drilled right through it. */ holes: Ring[]; facet: Facet }[] {
  const outer = anticlockwise(shape.outer), easy = !shape.holes.length && convex(outer);
  return facetsOf(m, whole, seed, turn).flatMap(facet => {
    const own = anticlockwise(facet.ring), parts = easy ? [{ outer: clip(own, outer), holes: [] }] : intersect([{ outer: own, holes: [] }], [shape]);
    return parts.map(p => ({ ring: anticlockwise(p.outer), holes: p.holes.map(h => anticlockwise(h).toReversed()), facet })).filter(p => p.ring.length > 2 && signedArea(p.ring) > 0.01);
  });
}

/** One mesh of all pieces of a material, from `low` up to its highest points at `high` (mm off the wall). The front is not eased: its form catches the light. */
export function shapedSolids(m: Form, items: (Solid & { whole: Ring; seed: string; turn?: number })[], low: number, high: number, lean?: (p: Point, z: number) => Point): BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], colors: number[] = [], tangent: number[] = [], index: number[] = [], starts: number[] = [];
  for (const { shape, whole, seed, turn, color, slab } of items) {
    starts.push(position.length / 3);
    const vertex = (p: Point, z: number, n: readonly number[], tone = 1, along = slab?.along) => {
      const [x, y] = lean ? lean(p, z) : p; position.push(x / 1000, y / 1000, z / 1000); normal.push(n[0], n[1], n[2]);
      if (color) colors.push(...color.map(v => v * tone)); if (slab) { uv.push(...slab.at(p)); tangent.push(...along!, 0, 1); }
      return position.length / 3 - 1;
    };
    const edges = [shape.outer, ...shape.holes].flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as const)), on = (p: Point, [a, b]: readonly [Point, Point]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l < 0.02; };
    for (const { ring, holes, facet } of pieceFacets(m, whole, shape, seed, turn)) {
      const front = [ring, ...holes].flat().map(p => vertex(p, high - facet.below(p), facet.normal(p), facet.tone));
      if (!holes.length && convex(ring)) for (let i = 1; i < front.length - 1; i++) index.push(front[0], front[i], front[i + 1]);
      else {
        const flat = [ring, ...holes].flat(), points = (r: Ring) => r.map(p => new Vector2(...p));
        for (const [a, b, c] of ShapeUtils.triangulateShape(points(ring), holes.map(points))) index.push(...signedArea([flat[a], flat[b], flat[c]]) > 0 ? [front[a], front[b], front[c]] : [front[a], front[c], front[b]]);
      }
      for (const side of [ring, ...holes]) side.forEach((p, i) => {
        const q = side[(i + 1) % side.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.01 || !facet.steps && !edges.some(e => on(p, e) && on(q, e))) return;
        // On a side the markings run along it: a direction straight into the side would leave its light undefined, which shows as black.
        const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, 0], way: Point = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], t = facet.tone, a = vertex(p, low, n, t, way), b = vertex(q, low, n, t, way), c = vertex(q, high - facet.below(q), n, t, way), d = vertex(p, high - facet.below(p), n, t, way);
        index.push(a, b, c, a, c, d);
      });
    }
  }
  const g = new BufferGeometry(), put = (name: string, all: number[], n: number) => { if (all.length) g.setAttribute(name, new BufferAttribute(new Float32Array(all), n)); }; STARTS.set(g, starts);
  put('position', position, 3); put('normal', normal, 3); put('color', colors, 3); put('uv', uv, 2); put('tangent', tangent, 4);
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return g;
}

/** Light in the flat pictures: low from the upper left. One step for each `STEPS`th of full light or shade, so that a wall is a handful of paths. */
const STEPS = 12;
export function shadeOf(facet: Facet, ring: Ring): number {
  const mid = ring.reduce((t, p) => [t[0] + p[0] / ring.length, t[1] + p[1] / ring.length] as Point, [0, 0] as Point), [x, y, z] = facet.normal(mid), l = (-0.5 * x + 0.62 * y + 0.6 * z) / 0.6 - 1;
  return Math.round(Math.max(-1, Math.min(1, l * 0.75)) * STEPS) / STEPS;
}
