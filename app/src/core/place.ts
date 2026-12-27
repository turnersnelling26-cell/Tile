// Where a field of tile starts: the cut it leaves at every edge, starts that look balanced, the start that gives a cut of a wanted size, and tile
// that runs on round the corners of a room.
import { flagCut } from './checks.ts';
import { heightOn, isWall } from './courses.ts';
import { bounds, ringArea, type Box, type Point, type Poly } from './geometry.ts';
import type { FieldLayer, Job, Layer, Opening, Surface } from './job.ts';
import { layerAreas, withoutTongues, type Piece } from './layout.ts';
import { nearestStart, repeatsOf } from './repeats.ts';
import { inDoorways } from './through.ts';
import { repeatOf, type Repeat } from './rows.ts';
import { closedUp, openJoints } from './movement.ts';
import { bothWays, meetings, type Side } from './sides.ts';
import { findSurface } from './surface.ts';
import { formatCut, tidy } from './units.ts';

export { repeatOf, type Repeat };

export type End = 'left' | 'right' | 'bottom' | 'top';
export type Axis = 0 | 1; // side to side, up and down
export const ENDS: [End, End][] = [['left', 'right'], ['bottom', 'top']];
const axisOf = (e: End): Axis => e === 'left' || e === 'right' ? 0 : 1, mod = (n: number, by: number) => ((n % by) + by) % by;
/** mm: closer than this is the same place. */
const SAME = 0.05;
/** mm of a tile lost to the blade when both halves of it are used. Our own choice. */
const KERF = 2;

/** The area the tile of a layer may cover, as a box. Its start does not change it. */
export const roomBox = (room: Poly[]): Box | null => room.length ? bounds(room.map(p => p.outer)) : null;
const spanOf = (b: Box, axis: Axis): [number, number] => axis ? [b.y0, b.y1] : [b.x0, b.x1];

/** The cut at one end of the row that holds the starting point: a whole tile when the edge falls in a joint. */
export function cutAt(r: Repeat, b: Box, end: End): number {
  const i = axisOf(end), [lo, hi] = spanOf(b, i), way = end === 'left' || end === 'bottom' ? r.low[i] + r.tile[i] - lo : hi - r.low[i];
  return Math.min(r.tile[i], mod(way - SAME, r.step[i]) + SAME);
}
/** The starting point moved the shortest way so that a tile has its lower or left edge at `at`. */
function startAt(l: FieldLayer, r: Repeat, axis: Axis, at: number): Point {
  const by = mod(at - r.low[axis], r.step[axis]), move = by > r.step[axis] / 2 ? by - r.step[axis] : by, o: Point = [...l.origin];
  o[axis] = tidy(o[axis] + move);
  return o;
}
/** The start that leaves a cut of this size at one end. */
export const startForCut = (l: FieldLayer, r: Repeat, b: Box, end: End, size: number): Point => {
  const i = axisOf(end), [lo, hi] = spanOf(b, i), cut = Math.max(1, Math.min(size, r.tile[i]));
  return startAt(l, r, i, end === 'left' || end === 'bottom' ? lo + cut - r.tile[i] : hi - cut);
};

export type Balance = 'first' | 'tile' | 'joint' | 'last';
/** Where the lower or left edge of a tile goes for each balanced start. */
const balanced = (r: Repeat, b: Box, axis: Axis): [Balance, number][] => {
  const [lo, hi] = spanOf(b, axis), mid = (lo + hi) / 2, tile = r.tile[axis];
  return [['first', lo], ['tile', mid - tile / 2], ['joint', mid + (r.step[axis] - tile) / 2], ['last', hi - tile]];
};
export const startFor = (l: FieldLayer, r: Repeat, b: Box, axis: Axis, how: Balance): Point => startAt(l, r, axis, balanced(r, b, axis).find(([n]) => n === how)![1]);
/** An opening with the box that the tile stops at round it: at the edge gap, or further off where a trim or the tile of a niche takes room. */
export type Beside = { opening: Opening; box: Box };
/** Openings that the eye goes to, so that a setter likes a joint along their edges. Outlets and pipes are cut round wherever they fall, unless `outlets` asks for them. */
export const toMeet = (s: Surface, l: FieldLayer, room: Poly[], outlets = false): Beside[] => s.openings.filter(o => outlets && o.type === 'outlet' || o.type === 'niche' || o.type === 'window' || o.type === 'door' || o.type === 'fixture').map(opening => {
  const b = bounds([opening.outline]), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, e = l.edgeJoint;
  const hole = room.flatMap(p => p.holes).find(ring => { const h = bounds([ring]); return h.x0 < x && h.x1 > x && h.y0 < y && h.y1 > y; });
  if (!hole) return { opening, box: { x0: b.x0 - e, y0: b.y0 - e, x1: b.x1 + e, y1: b.y1 + e } }; // one that reaches the edge of the area, such as a door, is no hole in it
  // A trim that runs on past a corner notches the hole, so each side is where its longest edge is.
  const h = bounds([hole]), long: Record<keyof Box, number> = { x0: 0, y0: 0, x1: 0, y1: 0 }, box = { ...h };
  hole.forEach((p, k) => {
    const q = hole[(k + 1) % hole.length], w = Math.abs(q[0] - p[0]), t = Math.abs(q[1] - p[1]), side = w < 0.3 ? p[0] < x ? 'x0' : 'x1' : t < 0.3 ? p[1] < y ? 'y0' : 'y1' : null;
    if (side && Math.max(w, t) > long[side]) { long[side] = Math.max(w, t); box[side] = p[w < 0.3 ? 0 : 1]; }
  });
  return { opening, box };
});
/** The start that has whole tile end at this side of an opening. */
export const startBeside = (l: FieldLayer, r: Repeat, { box: b }: Beside, side: End): Point => startAt(l, r, axisOf(side), side === 'left' ? b.x0 - r.tile[0] : side === 'right' ? b.x1 : side === 'bottom' ? b.y0 - r.tile[1] : b.y1);
/** The balanced starts a layer is at now. */
export const balanceOf = (r: Repeat, b: Box, axis: Axis): Balance[] => balanced(r, b, axis).filter(([, at]) => { const off = mod(at - r.low[axis] + SAME, r.step[axis]); return off < 2 * SAME; }).map(([n]) => n);
/** The start pulled to a balanced one, or to whole tile at the edge of a niche or window, that is closer than `reach`, in each direction by itself. For small tile the pull is weaker, or it could stand nowhere else. */
export function pulled(job: Job, l: FieldLayer, room: Poly[], reach: number): Point {
  const whole = roomBox(room), b = whole && closedUp(job, l, whole);
  let now = l;
  const r = repeatOf(job, l);
  if (r && b) for (const axis of [0, 1] as const) if (r.even[axis]) {
    const meet = toMeet(findSurface(job, l.surface), l, room).flatMap(o => ENDS[axis].map(side => startBeside(l, r, o, side)));
    const near = [...balanced(r, b, axis).map(([n]) => startFor(l, r, b, axis, n)), ...meet].sort((p, q) => Math.abs(p[axis] - l.origin[axis]) - Math.abs(q[axis] - l.origin[axis]))[0];
    if (Math.abs(near[axis] - l.origin[axis]) <= Math.min(reach, r.step[axis] / 12)) { const o: Point = [...now.origin]; o[axis] = near[axis]; now = { ...now, origin: o }; }
  }
  return now.origin;
}

/** What tile is cut to along one straight edge of its area. */
export type EdgeCut = { from: Point; to: Point; /** Straight into the area, length 1. */ inward: Point; end: End;
  /** The different sizes from the edge inwards, the one along most of the edge first (mm). */ sizes: number[]; /** Every tile along it is whole in that direction. */ full: boolean; /** One of them is under the job's limit. */ small: boolean; /** Along an opening, not along the edge of the area. */ opening: boolean };
const ALIKE = 1.6; // mm: sizes this close, 1/16 in, are one size to a setter, such as the rows of a third that is entered as 33%
const SIDE = 150; // mm: the same for the sides of openings, which leaves out outlets
const SHORT = 60; // mm: shorter edges are the returns of an outline, not worth a size

/** The cuts along the edges of a layer: how far each reaches in from the edge. Along patterns without straight rows there are many sizes. Nothing for pebbles, which are left out or turned instead of cut. */
export function edgeCuts(job: Job, l: FieldLayer, room: Poly[], pieces: Piece[]): EdgeCut[] {
  // Along a movement joint that the tile moves apart at there is nothing to choose.
  const s = findSurface(job, l.surface), open = s.movementJoints.length ? openJoints(job, s) : null, joints = s.movementJoints.filter(j => open!.has(j.id)), atJoint = (a: Point, b: Point) => joints.some(j => { const k = j.runs === 'up' ? 0 : 1; return [a, b].every(p => Math.abs(Math.abs(p[k] - j.at) - j.width / 2) < 0.1); });
  const m = job.materials.find(x => x.id === l.material), goesOn = inDoorways(s);
  if (!m || l.pattern.type === 'pebble') return [];
  const least = flagCut(job, m), main = m.size[0] * m.size[1] / 10; // the dots between large tiles are cut wherever the wall falls
  return room.flatMap(({ outer, holes }) => [outer, ...holes].flatMap(ring => ring.flatMap((a, i): EdgeCut[] => {
    const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]), opening = ring !== outer;
    if (long < (opening ? SIDE : SHORT) || atJoint(a, b) || !opening && goesOn(a, b)) return [];
    const u: Point = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], n: Point = [-u[1], u[0]]; // outlines run left about and holes right about, so the area is on the left
    if (Math.max(Math.abs(n[0]), Math.abs(n[1])) < 0.98) return []; // a slope across the rows cuts every size
    const deep = ([x, y]: Point) => (x - a[0]) * n[0] + (y - a[1]) * n[1], along = ([x, y]: Point) => (x - a[0]) * u[0] + (y - a[1]) * u[1];
    const found: { size: number; full: boolean; own: boolean; over: number }[] = [], touches = (ring: Point[]) => ring.some(q => Math.abs(deep(q)) < 0.3);
    for (const drawn of pieces) {
      const p = touches(drawn.shape.outer) ? withoutTongues(drawn) : drawn, ring = p.shape.outer; if (ringArea(p.whole) < main) continue;
      // By the sides of the tile, not its corners: a whole tile may run past both ends of a niche.
      const over = ring.reduce((sum, q, k) => {
        const next = ring[(k + 1) % ring.length];
        if (Math.abs(deep(q)) >= 0.3 || Math.abs(deep(next)) >= 0.3) return sum;
        const s = along(q), t = along(next); return sum + Math.max(0, Math.min(long, Math.max(s, t)) - Math.max(0, Math.min(s, t)));
      }, 0);
      if (over < 3) continue;
      const size = Math.max(...ring.map(deep)), far = p.whole.map(deep), high = Math.max(...far);
      // Cut on its far side too, by an opening or another tile: that size says nothing of the edge.
      found.push({ size, full: size > high - Math.min(...far) - 0.5, own: size > high - 0.5, over });
    }
    const own = found.some(f => f.own) ? found.filter(f => f.own) : found, sizes: { size: number; over: number }[] = [];
    if (!own.length) return [];
    for (const f of own) { const like = sizes.find(s => Math.abs(s.size - f.size) < ALIKE); if (like) like.over += f.over; else sizes.push({ size: f.size, over: f.over }); }
    const full = own.every(f => f.full);
    return [{ from: a, to: b, inward: n, end: Math.abs(n[0]) > 0.5 ? n[0] > 0 ? 'left' : 'right' : n[1] > 0 ? 'bottom' : 'top', sizes: sizes.sort((p, q) => q.over - p.over).map(s => s.size), full, small: !full && own.some(f => !f.full && f.size < least - SAME), opening }];
  })));
}
/** "Full tile", "4 1/2 in", "4 1/2, 1 1/2 in" for rows that take turns, or "3 to 4 1/8 in" along an edge that is out of square. */
export function cutWords({ sizes, full }: Pick<EdgeCut, 'sizes' | 'full'>, units: Job['units']): string {
  const said = [...new Set(sizes.map(s => formatCut(s, units, false)))], unit = units === 'in' ? ' in' : ' mm';
  return full ? 'Full tile' : said.length <= 3 ? said.join(', ') + unit : `${formatCut(Math.min(...sizes), units, false)} to ${formatCut(Math.max(...sizes), units, false)}${unit}`;
}
/** The same for a whole layer, in one line. */
export function cutsLine(job: Job, cuts: EdgeCut[]): string {
  const order = ENDS.flat(), say = (own: EdgeCut[], name: (e: End) => string) => [...new Set([...own].sort((p, q) => order.indexOf(p.end) - order.indexOf(q.end)).map(c => `${name(c.end)} ${cutWords(c, job.units).toLowerCase()}${c.small ? ' (narrow)' : ''}`))].join(', '), beside = cuts.filter(c => c.opening);
  // The side of an opening that the tile is on is the other way from where it runs to.
  return [say(cuts.filter(c => !c.opening), e => e), ...beside.length ? [`round openings: ${say(beside, e => ({ left: 'right of it', right: 'left of it', bottom: 'above it', top: 'below it' })[e])}`] : []].join('; ');
}

/** The end of a wall that a side of it is, if it is one. */
function endOf(s: Side): 'left' | 'right' | null {
  const b = bounds([s.surface.outline]), x = (s.a[0] + s.b[0]) / 2;
  return s.opening || Math.abs(s.a[0] - s.b[0]) > 0.1 * s.length ? null : Math.abs(x - b.x0) < 1 ? 'left' : Math.abs(x - b.x1) < 1 ? 'right' : null;
}
/** The layers of the job with the same tile on the walls round this one moved so that it seems to run on round the corners: the next wall begins with
 *  what is left of the tile cut at the end of this one, at the same height. */
export function runOn(job: Job, start: FieldLayer): Layer[] {
  const all = bothWays(meetings(job)), like = (l: Layer): l is FieldLayer => l.type === 'field' && !l.region && l.material === start.material && l.joint === start.joint && l.rotationDeg === start.rotationDeg && JSON.stringify(l.pattern) === JSON.stringify(start.pattern);
  const moved = new Map<string, FieldLayer>([[start.id, start]]), queue = [start], boxes = new Map<string, Box | null>();
  const boxOf = (l: FieldLayer) => { if (!boxes.has(l.id)) boxes.set(l.id, roomBox(layerAreas(job, l.surface).get(job.layers.find(x => x.id === l.id)!)!.room)); return boxes.get(l.id)!; };
  // Herringbone, hexagons, stars and the like have no rows to count from: their whole picture goes on round the corner, as if the walls were folded open.
  const straight = repeatOf(job, start), steps = straight ? null : repeatsOf(job, start); if (!like(start) || (straight ? !straight.even[0] : !steps)) return job.layers;
  for (let here = queue.shift(); here; here = queue.shift()) for (const m of all) {
    const from = m.one.surface, to = m.other.surface, one = endOf(m.one), other = endOf(m.other);
    if (from.id !== here.surface || !isWall(from) || !isWall(to) || !one || !other || one === other) continue;
    const next = job.layers.find((l): l is FieldLayer => l.surface === to.id && like(l) && !moved.has(l.id)), a = boxOf(here);
    if (!next || !a) continue;
    if (steps) {
      const b = boxOf(next); if (!b) continue; const over = one === 'right' ? b.x0 - a.x1 - KERF : b.x1 - a.x0 + KERF, done = { ...next, origin: nearestStart([here.origin[0] + over, heightOn(from, to, here.origin[1])], next.origin, steps) };
      moved.set(next.id, done); queue.push(done); continue;
    }
    const b = boxOf(next), r = repeatOf(job, here)!, cut = cutAt(r, a, one), rest = cut > r.tile[0] - 1 ? r.tile[0] : r.tile[0] - cut - KERF;
    if (!b) continue;
    const level: FieldLayer = { ...next, origin: [next.origin[0], heightOn(from, to, here.origin[1])] }, done = { ...level, origin: startForCut(level, repeatOf(job, level)!, b, other, rest < 1 ? r.tile[0] : rest) };
    moved.set(next.id, done); queue.push(done);
  }
  return job.layers.map(l => moved.get(l.id) ?? l);
}
/** Whether there is a wall for the tile to run on to. */
export const canRunOn = (job: Job, l: FieldLayer): boolean => isWall(findSurface(job, l.surface)) && !l.region && runOn(job, l).some((x, i) => x !== job.layers[i]);
