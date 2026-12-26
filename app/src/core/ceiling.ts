// The tiled ceiling of a shower or tub: level, or rising from one side, with the tops of the walls cut to it. Seen from below, looking up, so what is at the
// low side stands at the bottom of its drawing. Worked out in the directions of the space (build.ts): x right, y away, z up.
import type { builder } from './build.ts';
import type { Job, Surface } from './job.ts';
import type { Point } from './geometry.ts';
import { bounds, rect, signedArea, type Ring } from './geometry.ts';
import { meetings } from './sides.ts';

export type LowSide = 'back' | 'front' | 'left' | 'right';
/** `towards`: the side it falls to, null for a level one. `perFoot`: by how many inches in each foot. */
export type Ceiling = { towards: LowSide | null; perFoot: number };
/** in per foot to start from, once it slopes: what Schluter asks for in a steam shower (STEAM). */
export const CEILING_FALL = 2;
export const STEAM = 'Schluter’s Shower System Installation Handbook (page 17) asks for at least 2 in per foot in a steam shower, so that drops do not fall on people.';

const rightWay = (r: Ring): Ring => signedArea(r) < 0 ? r.reverse() : r;
/** The ceiling over a rectangle of the floor plan, its low side at the height `low`. `at` is its height over a spot, for the tops of the walls. */
export function overhead(c: Ceiling, plan: { x0: number; x1: number; y0: number; y1: number }, low: number) {
  const { x0, x1, y0, y1 } = plan, k = c.towards ? c.perFoot / 12 : 0, side = c.towards ?? 'back', W = x1 - x0, D = y1 - y0;
  const from = ([x, y]: Point) => ({ back: y1 - y, front: y - y0, left: x - x0, right: x1 - x })[side], at = (x: number, y: number) => low + k * from([x, y]);
  // The left end of the low side, seen by someone who stands with the back to it and looks up.
  const [corner, turnDeg, wide, deep] = ({ back: [[x0, y1], 0, W, D], front: [[x1, y0], 180, W, D], left: [[x0, y0], 90, D, W], right: [[x1, y1], -90, D, W] } as Record<LowSide, [Point, number, number, number]>)[side];
  const problems = c.towards && !(c.perFoot > 0 && c.perFoot <= 12) ? ['The ceiling must fall by more than 0 and at most 12 in per foot.'] : [];
  const notes = c.towards ? ['The height entered is that of the low side of the ceiling. The walls beside it are cut to its slope.', ...c.perFoot < CEILING_FALL ? [STEAM] : []] : [`The ceiling is level. ${STEAM}`];
  /** `edge`: the outline seen in plan, when it is not the whole rectangle. */
  const t = (turnDeg as number) * Math.PI / 180, onto = ([x, y]: Point): Point => [(x - corner[0]) * Math.cos(t) + (y - corner[1]) * Math.sin(t), ((x - corner[0]) * Math.sin(t) - (y - corner[1]) * Math.cos(t)) * Math.hypot(1, k)];
  const add = (put: ReturnType<typeof builder>['put'], edge?: Point[]): Surface => put('ceiling', 'other', [...corner, low], turnDeg, 180 - Math.atan(k) * 180 / Math.PI, edge ? rightWay(edge.map(onto)) : rect(0, 0, wide, deep * Math.hypot(1, k)));
  return { at, add, problems, notes };
}

/** What stands at the bottom of the drawing of a ceiling, so that nobody holds it the wrong way round. */
export function lookingUp(job: Job, s: Surface): string {
  const { y0 } = bounds([s.outline]), at = meetings(job).flatMap(m => m.corner !== 'inside' ? [] : m.one.surface === s ? [[m.one, m.other.surface] as const] : m.other.surface === s ? [[m.other, m.one.surface] as const] : []).find(([x]) => !x.opening && Math.abs(x.a[1] - y0) < 1 && Math.abs(x.b[1] - y0) < 1)?.[1];
  return at ? `Seen from below, looking up, with ${at.name} at the bottom.` : 'Seen from below, looking up.';
}
