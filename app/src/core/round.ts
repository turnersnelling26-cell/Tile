// Round holes for pipes and valves. Such an opening is of the type `pipe`; its outline is a circle drawn with many corners, like every other outline.
import type { Point, Ring } from './geometry.ts';
import type { Opening } from './job.ts';

const CORNERS = 48; // within 0.1 mm of a true circle up to 90 mm across
export type Round = { /** Middle. */ at: Point; /** Diameter (mm). */ d: number };

export const circle = ([x, y]: Point, d: number): Ring => Array.from({ length: CORNERS }, (_, i) => { const a = i * 2 * Math.PI / CORNERS; return [+(x + d / 2 * Math.cos(a)).toFixed(4), +(y + d / 2 * Math.sin(a)).toFixed(4)]; });

/** The circle of an opening made for a pipe; null for every other opening, and when its outline is no longer round. */
export function roundOf(o: Pick<Opening, 'type' | 'outline'>): Round | null {
  const r = o.outline, n = r.length;
  if (o.type !== 'pipe' || n < 16) return null;
  const at = [0, 1].map(i => r.reduce((s, p) => s + p[i], 0) / n) as Point, far = r.map(p => Math.hypot(p[0] - at[0], p[1] - at[1])), d = 2 * Math.max(...far);
  return d - 2 * Math.min(...far) < Math.max(0.1, d * 0.002) ? { at: [+at[0].toFixed(3), +at[1].toFixed(3)], d: +d.toFixed(3) } : null;
}
export const newHole = (id: string, name: string, at: Point, d: number): Opening => ({ id, name, type: 'pipe', outline: circle(at, d) });
