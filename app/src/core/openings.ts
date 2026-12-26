// Moves an opening in a wall with all that belongs to it, and finds the joints of the tile that its sides could meet.
import { area, bounds, intersect, poly, subtract, type Box, type Point, type Ring } from './geometry.ts';
import type { FieldLayer, Job, Opening, Surface } from './job.ts';
import { layerAreas } from './layout.ts';
import { ENDS, repeatOf, toMeet, type Axis } from './place.ts';
import { lowsOf } from './rows.ts';
import { meetings, type Meeting, type Side } from './sides.ts';
import { findSurface, toRoom } from './surface.ts';
import { onSurface } from './things.ts';
import { tidy } from './units.ts';

/** What hangs together with an opening and with no other part of the job, such as the sides and back of a niche: the ids of these surfaces. */
export function insideOf(wall: Surface, o: Opening, all: Meeting[]): string[] {
  const of = (m: Meeting): [Side, Side] | null => m.one.surface === wall ? [m.one, m.other] : m.other.surface === wall ? [m.other, m.one] : null;
  const at = (m: Meeting, q: string) => m.one.surface.id === q ? m.other : m.other.surface.id === q ? m.one : null, group = [...new Set(all.flatMap(m => { const pair = of(m); return pair?.[0].opening === o ? [pair[1].surface.id] : []; }))];
  for (const g of group) for (const m of all) { const q = at(m, g); if (q && q.surface !== wall && !group.includes(q.surface.id)) group.push(q.surface.id); }
  return all.some(m => { const pair = of(m); return pair && pair[0].opening !== o && group.includes(pair[1].surface.id); }) ? [] : group;
}

/** mm: things this far behind the face of the wall, within the opening, stand in it. */
const DEEP = 1000;
/** The job with an opening moved along its wall, and with it its inside and what stands in it. */
export function moveOpening(job: Job, surface: string, id: string, [dx, dy]: Point): Pick<Job, 'surfaces' | 'things'> {
  const wall = findSurface(job, surface), o = wall.openings.find(x => x.id === id)!, group = insideOf(wall, o, meetings(job)), b = bounds([o.outline]);
  const p = toRoom(wall, [0, 0]), q = toRoom(wall, [dx, dy]), shift = <T extends { x: number; y: number; z: number }>(at: T): T => ({ ...at, x: tidy(at.x + q[0] - p[0]), y: tidy(at.y + q[1] - p[1]), z: tidy(at.z + q[2] - p[2]) });
  const within = (t: Job['things'][number]) => { const [u, v, off] = onSurface(wall, [t.at.x, t.at.y, t.at.z]); return off < -10 && off > -DEEP && u > b.x0 - 1 && u < b.x1 + 1 && v > b.y0 - 1 && v < b.y1 + 1; };
  return {
    surfaces: job.surfaces.map(s => s === wall ? { ...s, openings: s.openings.map(x => x === o ? { ...x, outline: x.outline.map(([u, v]): Point => [tidy(u + dx), tidy(v + dy)]) } : x) } : group.includes(s.id) ? { ...s, place: shift(s.place) } : s),
    things: group.length ? job.things.map(t => within(t) ? { ...t, at: shift(t.at) } : t) : job.things,
  };
}
/** How far an outline was moved, when it was only moved and keeps its size. */
export function movedBy(was: Ring, now: Ring): Point | null {
  if (was.length !== now.length) return null;
  const d: Point = [now[0][0] - was[0][0], now[0][1] - was[0][1]];
  return was.every((p, i) => Math.abs(now[i][0] - p[0] - d[0]) < 0.01 && Math.abs(now[i][1] - p[1] - d[1]) < 0.01) ? d : null;
}

/** The shortest way an opening can go, side to side or up and down, so that a joint runs along one of its sides. Null when the tile has no even rows
 *  that way, or when no such place is free on the wall. */
export function toJoint(job: Job, l: FieldLayer, id: string, axis: Axis): number | null {
  const wall = findSurface(job, l.surface), r = repeatOf(job, l), meet = r?.even[axis] && toMeet(wall, l, layerAreas(job, l.surface).get(l)!.room).find(m => m.opening.id === id);
  if (!r || !meet) return null;
  const [lo, hi] = (axis ? ['y0', 'y1'] : ['x0', 'x1']) as [keyof Box, keyof Box], step = r.step[axis], near = (from: number, to: number) => { const by = (((to - from) % step) + step) % step; return [by, by - step]; };
  // Tile ends at its low side, or begins at its high side.
  const lows = axis ? lowsOf(l, r, axis, meet.box.x0, meet.box.x1) : lowsOf(l, r, axis, meet.box.y0, meet.box.y1), ways = lows.flatMap(low => [...near(meet.box[lo], low + r.tile[axis]), ...near(meet.box[hi], low)]).map(n => Math.abs(n) < 0.05 || Math.abs(n - step) < 0.05 ? 0 : n).sort((a, b) => Math.abs(a) - Math.abs(b));
  const free = (n: number) => { const now = [poly(meet.opening.outline.map(([x, y]): Point => axis ? [x, y + n] : [x + n, y]))]; return area(subtract(now, [poly(wall.outline)])) < 1 && wall.openings.every(o => o === meet.opening || area(intersect(now, [poly(o.outline)])) < 1); };
  return ways.find(n => n === 0 || free(n)) ?? null;
}
/** Which ways an opening goes, in words. */
export const wayOf = (axis: Axis, by: number) => ({ left: 'to the left', right: 'to the right', bottom: 'down', top: 'up' })[ENDS[axis][by > 0 ? 1 : 0]];
