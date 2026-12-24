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
  /** Where a point (mm) falls on the material's slab (metres), and the direction in which the slab runs there. */
  slab?: { at: (p: Point) => Point; along: Point };
};

/** Prisms from `low` to `high` (mm off the face), joined in one mesh. `ease` rounds the front edges by that much. `lean` says where a point goes at
 *  a height, for ends that are beveled. */
export function solids(items: Solid[], low: number, high: number, ease = 0, lean?: (p: Point, z: number) => Point): BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], colors: number[] = [], tangent: number[] = [], index: number[] = [];
  for (const { shape, color, slab } of items) {
    const rings = [clean(shape.outer, true), ...shape.holes.map(h => clean(h, false))].filter(r => r.length >= 3);
    if (!rings.length || signedArea(rings[0]) <= 0) continue;
    const vertex = (p: Point, z: number, nx: number, ny: number, nz: number) => {
      const [x, y] = lean ? lean(p, z) : p;
      position.push(x / 1000, y / 1000, z / 1000); normal.push(nx, ny, nz);
      if (color) colors.push(...color);
      if (slab) { uv.push(...slab.at(p)); tangent.push(...slab.along, 0, 1); }
      return position.length / 3 - 1;
    };
    const normals = rings.map(outward), cap = Math.min(ease, (high - low) / 2);
    const small = cap > 0 ? rings.map((r, i) => inset(r, normals[i], cap)) : [];
    const eased = small.length && small.every(r => r) ? small as Ring[] : null;
    const shoulder = eased ? high - cap : high, face = eased ?? rings;

    // Front and back.
    const flat = face.map(r => r.map(p => new Vector2(p[0], p[1])));
    const triangles = ShapeUtils.triangulateShape(flat[0], flat.slice(1));
    const front = face.flat().map(p => vertex(p, high, 0, 0, 1));
    for (const [a, b, c] of triangles) index.push(front[a], front[b], front[c]);
    const under = ShapeUtils.triangulateShape(rings[0].map(p => new Vector2(p[0], p[1])), rings.slice(1).map(r => r.map(p => new Vector2(p[0], p[1]))));
    const back = rings.flat().map(p => vertex(p, low, 0, 0, -1));
    for (const [a, b, c] of under) index.push(back[a], back[c], back[b]);

    // Sides, and the eased edge, which shades smoothly from the side to the face.
    rings.forEach((r, k) => r.forEach((p, i) => {
      const j = (i + 1) % r.length, q = r[j], [nx, ny] = normals[k][i];
      const a = vertex(p, low, nx, ny, 0), b = vertex(q, low, nx, ny, 0), c = vertex(q, shoulder, nx, ny, 0), d = vertex(p, shoulder, nx, ny, 0);
      index.push(a, b, c, a, c, d);
      if (eased) {
        const e = vertex(eased[k][j], high, 0, 0, 1), f = vertex(eased[k][i], high, 0, 0, 1);
        index.push(d, c, e, d, e, f);
      }
    }));
  }
  const g = new BufferGeometry();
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
