// Turns flat shapes into solid geometry, in metres: x across, y up the surface and z off its face.
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from 'three';
import { signedArea, type Point, type Poly, type Ring } from '../core/geometry.ts';

/** Drops points closer than a hundredth of a millimetre and makes the ring run the way asked. */
function clean(r: Ring, anticlockwise: boolean): Ring {
  const out = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; });
  return signedArea(out) > 0 === anticlockwise ? out : out.reverse();
}

/** For each edge, the direction pointing away from the solid. */
const outward = (r: Ring): Point[] => r.map((p, i) => {
  const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
});

/** Moves every edge into the solid by `d`; null when the shape is too small or sharp for that. */
function inset(r: Ring, normals: Point[], d: number): Ring | null {
  const out: Ring = [];
  for (let i = 0; i < r.length; i++) {
    const a = normals[(i + r.length - 1) % r.length], b = normals[i], k = 1 + a[0] * b[0] + a[1] * b[1];
    if (k < 0.2) return null;
    out.push([r[i][0] - d * (a[0] + b[0]) / k, r[i][1] - d * (a[1] + b[1]) / k]);
  }
  for (let i = 0; i < r.length; i++) {
    const j = (i + 1) % r.length;
    // An edge that shrank a lot or turned round means the two sides are about to meet.
    const before = Math.hypot(r[j][0] - r[i][0], r[j][1] - r[i][1]);
    if ((out[j][0] - out[i][0]) * (r[j][0] - r[i][0]) + (out[j][1] - out[i][1]) * (r[j][1] - r[i][1]) < 0.2 * before * before) return null;
  }
  return out;
}

export type Solid = {
  shape: Poly;
  /** Red, green and blue, as light and not as sRGB. Give it to all the shapes of a mesh or to none. */
  color?: [number, number, number];
  /** The color along the front edge, and how far in it has given way to `color` (mm). Only where the front is eased and the shape is wide enough. */
  rim?: { color: [number, number, number]; wide: number };
  /** Where a point (mm) falls on the material's slab (metres), and the direction in which the slab runs there. */
  slab?: { at: (p: Point) => Point; along: Point };
  /** How much the face leans, as a slope each way. Only the light sees it: nothing is moved. */
  tip?: Point;
};

/** The first corner of each shape in a mesh, for what moves them one by one (arrive.ts). Not in its userData, which would go into an exported model. */
export const STARTS = new WeakMap<BufferGeometry, number[]>();

/** Prisms from `low` to `high` (mm off the face), joined in one mesh. `ease` rounds the front edges by that much. `lean` says where a point goes at
 *  a height, for ends that are beveled. */
export function solids(items: Solid[], low: number, high: number, ease = 0, lean?: (p: Point, z: number) => Point): BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], colors: number[] = [], tangent: number[] = [], index: number[] = [], starts: number[] = [];
  for (const { shape, color, slab, rim, tip } of items) {
    starts.push(position.length / 3);
    const long = tip ? Math.hypot(tip[0], tip[1], 1) : 1, [fx, fy, fz] = tip ? [tip[0] / long, tip[1] / long, 1 / long] : [0, 0, 1];
    const rings = [clean(shape.outer, true), ...shape.holes.map(h => clean(h, false))].filter(r => r.length >= 3);
    if (!rings.length || signedArea(rings[0]) <= 0) continue;
    const vertex = (p: Point, z: number, nx: number, ny: number, nz: number, tone = color, down = 0) => {
      const [x, y] = lean ? lean(p, z) : p;
      position.push(x / 1000, y / 1000, z / 1000); normal.push(nx, ny, nz);
      if (color) colors.push(...tone!);
      if (slab) { uv.push(...slab.at(down ? [p[0] + nx * down, p[1] + ny * down] : p)); /* the markings of the face go on down its sides, as in a sawn slab: with those of the edge alone they were smeared into stripes */ tangent.push(...Math.abs(nx * slab.along[0] + ny * slab.along[1]) > 0.99 ? [0, 0, 1] : [...slab.along, 0], 1); } // a side that faces the way the slab runs: with both the same, its light came out black
      return position.length / 3 - 1;
    };
    const normals = rings.map(outward), cap = Math.min(ease, (high - low) / 2);
    const small = cap > 0 ? rings.map((r, i) => inset(r, normals[i], cap)) : [];
    const eased = small.length && small.every(r => r) ? small as Ring[] : null;
    const shoulder = eased ? high - cap : high, face = eased ?? rings;
    // Inside the rim lies a second ring, with the plain color from there on.
    const within = rim && eased ? eased.map((r, i) => inset(r, normals[i], rim.wide)) : [], field = within.length && within.every(r => r) ? within as Ring[] : null, edge = field ? rim!.color : color;

    // Front and back.
    const flat = (field ?? face).map(r => r.map(p => new Vector2(p[0], p[1])));
    const triangles = ShapeUtils.triangulateShape(flat[0], flat.slice(1));
    const front = (field ?? face).flat().map(p => vertex(p, high, fx, fy, fz));
    for (const [a, b, c] of triangles) index.push(front[a], front[b], front[c]);
    const under = ShapeUtils.triangulateShape(rings[0].map(p => new Vector2(p[0], p[1])), rings.slice(1).map(r => r.map(p => new Vector2(p[0], p[1]))));
    const back = rings.flat().map(p => vertex(p, low, 0, 0, -1));
    for (const [a, b, c] of under) index.push(back[a], back[c], back[b]);

    // Sides, and the eased edge, which shades smoothly from the side to the face.
    rings.forEach((r, k) => r.forEach((p, i) => {
      const j = (i + 1) % r.length, q = r[j], [nx, ny] = normals[k][i];
      const a = vertex(p, low, nx, ny, 0, color, high - low), b = vertex(q, low, nx, ny, 0, color, high - low), c = vertex(q, shoulder, nx, ny, 0), d = vertex(p, shoulder, nx, ny, 0);
      index.push(a, b, c, a, c, d);
      if (eased) {
        const e = vertex(eased[k][j], high, fx, fy, fz, edge), f = vertex(eased[k][i], high, fx, fy, fz, edge);
        index.push(d, c, e, d, e, f);
        if (field) { const g = vertex(field[k][j], high, fx, fy, fz), h = vertex(field[k][i], high, fx, fy, fz); index.push(f, e, g, f, g, h); }
      }
    }));
  }
  const g = new BufferGeometry(); STARTS.set(g, starts);
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  if (colors.length) g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  if (uv.length) {
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setAttribute('tangent', new BufferAttribute(new Float32Array(tangent), 4));
  }
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return g;
}

/** What fills a joint sinks between two tiles and rises to meet each: a narrow slope round every piece, from its side at `high` down to `low` at `wide` (mm) from it. `on` says where one may be. */
export function rises(shapes: Poly[], low: number, high: number, wide: number, on: (p: Point) => boolean, lean?: (p: Point, z: number) => Point): BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], tangent: number[] = [], index: number[] = [], tip = 0.2; // how far it leans at the tile, about as far as it truly does: any further, one side of every joint is a thin white line and the other a black one
  for (const shape of shapes) for (const [ring, way] of [[shape.outer, true] as const, ...shape.holes.map(h => [h, false] as const)]) {
    const r = clean(ring, way); if (r.length < 3) continue;
    const out = outward(r), far = inset(r, out, -wide); if (!far) continue;
    r.forEach((p, i) => {
      const j = (i + 1) % r.length, q = r[j], a = far[i], b = far[j], [nx, ny] = out[i]; if (!on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) return;
      const at = position.length / 3;
      for (const [k, z, t] of [[p, high, tip], [q, high, tip], [b, low, 0], [a, low, 0]] as const) { const [x, y] = lean ? lean(k, z) : k, l = Math.hypot(1, t); position.push(x / 1000, y / 1000, z / 1000); normal.push(nx * t / l, ny * t / l, 1 / l); uv.push(k[0] / 1000, k[1] / 1000); tangent.push(1, 0, 0, 1); }
      index.push(at, at + 3, at + 2, at, at + 2, at + 1);
    });
  }
  const g = new BufferGeometry(), put = (name: string, all: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(all), n));
  put('position', position, 3); put('normal', normal, 3); put('uv', uv, 2); put('tangent', tangent, 4); g.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return g;
}
