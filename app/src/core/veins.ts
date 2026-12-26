// Which way the veins run in each piece of an inlay, and which part of a slab it shows. The drawing, the 3D view, the pictures, the arrows on the shop's
// papers and the cutting files all ask here, so that the shop can cut what was shown.
import type { Point, Ring } from './geometry.ts';
import type { Material } from './job.ts';

/** Same text, same number, every time. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ h >>> 15, 2246822507);
  return (h ^ h >>> 13) >>> 0;
}
type Laid = { /** Its name in the layer. */ tile: string; /** The smallest box round it, a long side first. */ whole: Ring };
/** A piece nearly as wide as long has no direction of its own, so it takes any. */
const LONG = 1.3, /** Two petals side by side do not run quite alike: up to this many degrees off their length. */ LEAN = 14;
/** The way the veins run in a piece as it lies on the surface: degrees from level, counterclockwise, 0 to 180. Null where the shop may turn it as it likes. */
export function veinRun(m: Pick<Material, 'grain'>, { tile, whole: [a, b, c] }: Laid): number | null {
  if (m.grain === 'any') return null;
  if (m.grain !== 'drawn') return m.grain === 'level' ? 0 : 90;
  const one = Math.hypot(b[0] - a[0], b[1] - a[1]), two = c ? Math.hypot(c[0] - b[0], c[1] - b[1]) : 0, [u, v] = c && two > one + 0.01 ? [b, c] : [a, b], chance = hash(`${tile}:veins`) % 1000 / 999;
  const own = Math.atan2(v[1] - u[1], v[0] - u[0]) * 180 / Math.PI, lean = Math.max(one, two) < LONG * Math.min(one, two) ? chance * 180 : (chance * 2 - 1) * LEAN;
  return (Math.round(own + lean) % 180 + 180) % 180;
}
/** The same as a direction one unit long. */
export const alongRun = (deg: number): Point => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
