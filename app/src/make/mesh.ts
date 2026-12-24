// Closed solids for a 3D printer, as binary STL. A solid is made of flat areas at a height and upright walls between two heights. Both are
// built from the very same outlines, so they share every corner and leave no gap. The way of fabrication/src/opus_sectile/mesh.py.
import { ShapeUtils, Vector2 } from 'three';
import { signedArea, type Poly, type Ring } from '../core/geometry.ts';

/** Nine numbers per triangle, in mm, seen anticlockwise from outside. */
export type Mesh = number[];
const turned = (r: Ring, anticlockwise: boolean): Ring => signedArea(r) > 0 === anticlockwise ? r : [...r].reverse();
/** Outside anticlockwise, holes clockwise: the solid is on the left of every line. */
const ringsOf = (p: Poly): Ring[] => [turned(p.outer, true), ...p.holes.map(h => turned(h, false))];

/** Fills a flat area that looks up or down. The library that divides it into triangles passes over corners that lie on a straight line with others,
 *  which would leave a gap beside the walls. So it is given the corners a hair (up to 0.00001 mm) out of place, and its answer is used for the real ones. */
export function flat(out: Mesh, area: Poly[], z: number, up: boolean): void {
  for (const p of area) {
    const rings = ringsOf(p), points = rings.flat(), needed = points.length + 2 * p.holes.length - 2;
    // Rarely it still loses a triangle. Turned another way, it does not.
    for (let turn = 0; turn < 12; turn++) {
      let n = 0;
      const cos = Math.cos(turn), sin = Math.sin(turn), hair = () => ((Math.imul(++n, 2654435761) >>> 0) / 4294967296 - 0.5) * 2e-5;
      const near = rings.map(r => r.map(([x, y]) => new Vector2(x * cos - y * sin + hair(), x * sin + y * cos + hair()))), at = near.flat(), triangles = ShapeUtils.triangulateShape(near[0], near.slice(1));
      if (triangles.length !== needed && turn < 11) continue;
      for (const [i, j, k] of triangles) {
        const [a, b, c] = [at[i], at[j], at[k]], left = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
        for (const q of left === up ? [i, j, k] : [i, k, j]) out.push(...points[q], z);
      }
      break;
    }
  }
}
/** The sides of an area between two heights. With `inside`, the solid is what lies round the area. */
export function upright(out: Mesh, area: Poly[], low: number, high: number, inside = false): void {
  for (const p of area) for (const r of ringsOf(p)) r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], [c, d] = inside ? [b, a] : [a, b];
    out.push(...c, low, ...d, low, ...d, high, ...c, low, ...d, high, ...c, high);
  });
}
/** Areas with others, which lie well inside them, taken out. What lies in a hole of those stays. */
export const without = (area: Poly, parts: Poly[]): Poly[] => [{ outer: area.outer, holes: [...area.holes, ...parts.map(p => p.outer)] }, ...parts.flatMap(p => p.holes.map(h => ({ outer: h, holes: [] })))];

export function moved(m: Mesh, cos: number, sin: number, dx: number, dy: number): Mesh {
  const out = new Array<number>(m.length);
  for (let i = 0; i < m.length; i += 3) { out[i] = m[i] * cos - m[i + 1] * sin + dx; out[i + 1] = m[i] * sin + m[i + 1] * cos + dy; out[i + 2] = m[i + 2]; }
  return out;
}
/** What it holds (mm³). */
export function volume(m: Mesh): number {
  let v = 0;
  for (let i = 0; i < m.length; i += 9) v += m[i] * (m[i + 4] * m[i + 8] - m[i + 5] * m[i + 7]) + m[i + 1] * (m[i + 5] * m[i + 6] - m[i + 3] * m[i + 8]) + m[i + 2] * (m[i + 3] * m[i + 7] - m[i + 4] * m[i + 6]);
  return v / 6;
}
/** Edges that do not belong to exactly two triangles, once each way. A closed solid has none. */
export function openEdges(m: Mesh): number {
  const seen = new Map<string, number>(), at = (i: number) => `${Math.fround(m[i])},${Math.fround(m[i + 1])},${Math.fround(m[i + 2])}`;
  for (let i = 0; i < m.length; i += 9) for (let k = 0; k < 3; k++) { const e = `${at(i + k * 3)} ${at(i + (k + 1) % 3 * 3)}`; seen.set(e, (seen.get(e) ?? 0) + 1); }
  return [...seen].filter(([e, n]) => n !== 1 || seen.get(e.split(' ').reverse().join(' ')) !== 1).length;
}
export function stl(m: Mesh, name: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(84 + m.length / 9 * 50), view = new DataView(out.buffer);
  out.set(new TextEncoder().encode(name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')).slice(0, 80));
  view.setUint32(80, m.length / 9, true);
  for (let i = 0, at = 84; i < m.length; i += 9, at += 50) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = m.slice(i, i + 9), n = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)], long = Math.hypot(...n) || 1;
    [...n.map(v => v / long), ax, ay, az, bx, by, bz, cx, cy, cz].forEach((v, k) => view.setFloat32(at + k * 4, v, true));
  }
  return out;
}
