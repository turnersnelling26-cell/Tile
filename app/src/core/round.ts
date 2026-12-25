// Holes for pipes and valves. Such an opening is of the type `pipe`; its outline is a circle drawn with many corners, like every other outline, or a level square for a valve
// whose square guard has to come through the tile. Both are placed by their middle and have one size.
import type { Point, Ring } from './geometry.ts';
import type { Opening } from './job.ts';

const CORNERS = 48; // within 0.1 mm of a true circle up to 90 mm across
export type Round = { /** Middle. */ at: Point; /** Diameter, or the side of a square (mm). */ d: number; square?: true };

export const circle = ([x, y]: Point, d: number): Ring => Array.from({ length: CORNERS }, (_, i) => { const a = i * 2 * Math.PI / CORNERS; return [+(x + d / 2 * Math.cos(a)).toFixed(4), +(y + d / 2 * Math.sin(a)).toFixed(4)]; });

/** The outline of such a hole. */
export const holeRing = ({ at: [x, y], d, square }: Round): Ring => square ? ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Point => [+(x + i * d / 2).toFixed(4), +(y + j * d / 2).toFixed(4)]) : circle([x, y], d);
/** The circle or square of an opening made for a pipe; null for every other opening, and when its outline is neither any more. */
export function roundOf(o: Pick<Opening, 'type' | 'outline'>): Round | null {
  const r = o.outline, n = r.length;
  if (o.type === 'pipe' && n === 4) {
    const [x, y] = [0, 1].map(i => r.map(p => p[i])), [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)], d = x1 - x0, level = r.every(([a, b]) => Math.min(a - x0, x1 - a) < 0.01 && Math.min(b - y0, y1 - b) < 0.01);
    return level && d > 0 && Math.abs(d - (y1 - y0)) < 0.1 ? { at: [+((x0 + x1) / 2).toFixed(3), +((y0 + y1) / 2).toFixed(3)], d: +d.toFixed(3), square: true } : null;
  }
  if (o.type !== 'pipe' || n < 16) return null;
  const at = [0, 1].map(i => r.reduce((s, p) => s + p[i], 0) / n) as Point, far = r.map(p => Math.hypot(p[0] - at[0], p[1] - at[1])), d = 2 * Math.max(...far);
  return d - 2 * Math.min(...far) < Math.max(0.1, d * 0.002) ? { at: [+at[0].toFixed(3), +at[1].toFixed(3)], d: +d.toFixed(3) } : null;
}
export const newHole = (id: string, name: string, at: Point, d: number): Opening => ({ id, name, type: 'pipe', outline: circle(at, d) });
