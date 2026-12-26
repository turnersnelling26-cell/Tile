// The rooms of a house for the 3D view and pictures only: where a job has several dry floors a wall's thickness apart, or joined by doorways, each floor is a room of its own with painted walls
// along its sides, open where the job has a doorway. As in shell.ts nothing here is measured, bought or listed.
import { doorsOf, isOpen } from '../core/doorways.ts';
import { area, bounds, intersect, poly, rect, signedArea, subtract, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { newSurface } from '../core/starter.ts';
import { toRoom } from '../core/surface.ts';
import { throughs } from '../core/through.ts';
import { CASING, DOOR, intoRoom, pastOf, SMALL, spansOf, WINDOW, type ShellWall } from './shell.ts';

/** mm: two floors no further apart than this have one wall between them; closer than `TOUCH` there is none. Our own choice. */
const WALL = 305, TOUCH = 5, /** And where the tile of a hall runs up to the next floor in a doorway as wide as the hall, the wall over it is taken to be this thick, 4 1/2 in. */ USUAL = 114.3;
/** Drawn thickness of a wall with nothing behind it (mm). */
const OUTER = 120;
/** mm: what a hall past an opening is drawn deep (scene.ts), and with walls. */
const PAST = 2000;

export type HouseRoom = { floor: Surface; /** Seen from above, counterclockwise, in the directions of the shell, without the tile that lies in its doorways. */ ring: Ring };
export type House = { rooms: HouseRoom[]; /** The largest. */ main: HouseRoom; /** The floor in the doorways between them, in the directions of the shell. */ ways: Ring[] };

const level = (s: Surface) => s.type === 'floor' && !s.wet && !s.outdoors && Math.abs(s.place.tiltDeg) < 0.01;
const dot = (p: Point, q: Point) => p[0] * q[0] + p[1] * q[1], less = (p: Point, q: Point): Point => [p[0] - q[0], p[1] - q[1]];
type Line = { a: Point; b: Point; length: number; u: Point; /** Out of the room. */ out: Point };
export const linesOf = (r: Ring): Line[] => r.map((a, i) => { const b = r[(i + 1) % r.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]; return { a, b, length, u, out: [u[1], -u[0]] }; });
/** Without points that lie on each other or in a straight line. */
function tidied(r: Ring): Ring {
  const apart = r.filter((p, i) => Math.hypot(...less(p, r[(i + 1) % r.length])) > 1);
  return apart.filter((p, i) => { const a = apart[(i + apart.length - 1) % apart.length], b = apart[(i + 1) % apart.length], [u, v] = [less(p, a), less(b, p)]; return Math.abs(u[0] * v[1] - u[1] * v[0]) > 1e-4 * Math.hypot(...u) * Math.hypot(...v); });
}
/** The outline of a floor drawn back out of its doorways: tile that runs on lies there under the wall. */
function roomRing(s: Surface, to: (p: readonly number[]) => Point): Ring {
  let ring = s.outline.map(p => to(toRoom(s, p))); if (signedArea(ring) < 0) ring = ring.reverse();
  const doors = doorsOf(s).map(({ side }) => to(toRoom(s, [(side.a[0] + side.b[0]) / 2, (side.a[1] + side.b[1]) / 2])));
  const lines = linesOf(ring), moved = ring.map(p => [...p] as Point), n = ring.length;
  lines.forEach((l, i) => {
    if (!doors.some(m => Math.hypot(m[0] - (l.a[0] + l.b[0]) / 2, m[1] - (l.a[1] + l.b[1]) / 2) < 1)) return;
    // Beside a doorway the outline turns back to the wall, by its thickness, and then the other way.
    const before = lines[(i + n - 1) % n], after = lines[(i + 1) % n], bends = (p: Line, q: Line) => p.u[0] * q.u[1] - p.u[1] * q.u[0] < -0.5;
    const deep = before.length <= WALL && bends(lines[(i + n - 2) % n], before) ? before.length : after.length <= WALL && bends(after, lines[(i + 2) % n]) ? after.length : 0;
    for (const k of deep ? [i, (i + 1) % n] : []) moved[k] = [ring[k][0] - l.out[0] * deep, ring[k][1] - l.out[1] * deep];
  });
  return tidied(moved);
}
/** What lies behind a stretch of a wall: how far off, and from where to where along it. */
const behind = (l: Line, other: Ring): { gap: number; from: number; to: number }[] => linesOf(other).flatMap(o => {
  if (dot(o.out, l.out) > -0.999) return []; const gap = dot(less(o.a, l.a), l.out), ends = [o.a, o.b].map(p => dot(less(p, l.a), l.u)), from = Math.max(0, Math.min(...ends)), to = Math.min(l.length, Math.max(...ends));
  return gap > -1 && gap <= WALL && to - from > 50 ? [{ gap, from, to }] : [];
});

/** The rooms, or null for a job that is one room, or that has a shower, a tub or walls that stand elsewhere: those are drawn as ever. */
export function houseOf(job: Job, turnDeg: number, big: Surface[]): House | null {
  if (job.surfaces.some(s => s.wet || s.outdoors) || job.things.some(t => t.kind === 'tub')) return null;
  const floors = job.surfaces.filter(s => s.type === 'floor'); if (floors.length < 2 || !floors.every(level) || floors.some(s => Math.abs(s.place.z - floors[0].place.z) > 1)) return null;
  if (job.layers.length && !floors.every(s => job.layers.some(l => l.surface === s.id))) return null;
  const { to } = intoRoom(turnDeg), rooms = floors.map(floor => ({ floor, ring: roomRing(floor, to) })), ways = throughs(job);
  // A hall that ends in a doorway of its whole width lies under the wall there as well.
  for (const r of rooms) for (const t of ways) if (t.a === r.floor && t.gap < TOUCH) {
    const other = rooms.find(x => x.floor === t.b)!, hole = holeIn(r, [to(t.from), to(t.to)]); if (!hole || hole.from > TOUCH || hole.to < hole.l.length - TOUCH || !behind(hole.l, other.ring).some(x => x.gap < TOUCH)) continue;
    r.ring = r.ring.map(p => p === hole.l.a || p === hole.l.b ? [p[0] - hole.l.out[0] * USUAL, p[1] - hole.l.out[1] * USUAL] : p);
  }
  if (rooms.some(({ ring }) => { const b = bounds([ring]); return ring.length < 3 || Math.min(b.x1 - b.x0, b.y1 - b.y0) < SMALL; })) return null;
  const joined = (a: HouseRoom, b: HouseRoom) => ways.some(t => t.a === a.floor && t.b === b.floor) || linesOf(a.ring).some(l => behind(l, b.ring).some(x => x.gap > 60 && x.to - x.from > 300));
  const met = [rooms[0]]; for (const a of met) for (const b of rooms) if (!met.includes(b) && joined(a, b)) met.push(b);
  if (met.length < rooms.length) return null;
  // Walls of the job have to be walls of these rooms.
  if (!big.every(s => rooms.some(r => sideAt(r, s, to)))) return null;
  const size = (r: HouseRoom) => area([poly(r.ring)]), main = [...rooms].sort((a, b) => size(b) - size(a))[0];
  const passages = ways.flatMap(t => { const a = rooms.find(r => r.floor === t.a)!, b = rooms.find(r => r.floor === t.b)!; if (rooms.indexOf(a) > rooms.indexOf(b)) return []; const hole = holeIn(a, [to(t.from), to(t.to)]); if (!hole) return []; const { l, from, to: end } = hole, gap = Math.min(...behind(l, b.ring).map(x => x.gap)); if (!(gap > 1)) return []; const at = (x: number, y: number): Point => [l.a[0] + l.u[0] * x + l.out[0] * y, l.a[1] + l.u[1] * x + l.out[1] * y]; return [[at(from, 0), at(from, gap), at(end, gap), at(end, 0)] as Ring]; });
  return { rooms, main, ways: passages.map(r => signedArea(r) < 0 ? [...r].reverse() : r) };
}
/** The side of a room that a wall of the job stands at. */
function sideAt({ ring }: HouseRoom, s: Surface, to: (p: readonly number[]) => Point): Line | null {
  const o = to(toRoom(s, [0, 0])), n = less(to(toRoom(s, [0, 0], 1)), o), b = bounds([s.outline]), mid = to(toRoom(s, [(b.x0 + b.x1) / 2, b.y0]));
  return linesOf(ring).find(l => dot(n, l.out) < -0.99 && Math.abs(dot(less(mid, l.a), l.out)) < 60 && dot(less(mid, l.a), l.u) > 0 && dot(less(mid, l.a), l.u) < l.length) ?? null;
}
/** Where a doorway goes through the wall of a room: its ends may lie as far out as the wall is thick. */
function holeIn({ ring }: HouseRoom, ends: Point[]): { l: Line; from: number; to: number } | null {
  const found = linesOf(ring).flatMap(l => { const off = ends.map(p => dot(less(p, l.a), l.out)), on = ends.map(p => dot(less(p, l.a), l.u)).sort((a, b) => a - b); return Math.abs(off[0] - off[1]) < 2 && off[0] > -TOUCH && off[0] <= WALL && on[0] > -TOUCH && on[1] < l.length + TOUCH ? [{ l, from: Math.max(0, on[0]), to: Math.min(l.length, on[1]), off: off[0] }] : []; });
  return found.sort((a, b) => a.off - b.off)[0] ?? null;
}

/** The painted walls of all rooms, each seen from inside its own, and the paint beside the walls of the job. */
export function houseWalls(job: Job, { rooms, main }: House, turnDeg: number, ceiling: number, big: Surface[]): { walls: ShellWall[]; beside: Map<string, Poly[]> } {
  const { to, from: back } = intoRoom(turnDeg), ways = throughs(job), walls: ShellWall[] = [], beside = new Map<string, Poly[]>(), high = Math.min(DOOR.height, ceiling - 100);
  const bright = to([Math.cos(job.lighting.daylightFromDeg * Math.PI / 180), Math.sin(job.lighting.daylightFromDeg * Math.PI / 180)]);
  for (const [k, room] of rooms.entries()) {
    type Way = { from: number; to: number; through: boolean; open: boolean; floor: string | null }; const holes = new Map<number, Way[]>(), lines = linesOf(room.ring);
    const add = (ends: Point[], through: boolean, open: boolean, floor: string | null) => { const h = holeIn(room, ends); if (!h) return; const i = lines.findIndex(l => l.a === h.l.a), has = holes.get(i) ?? []; if (!has.some(x => x.from < h.to - 50 && x.to > h.from + 50)) holes.set(i, [...has, { from: h.from, to: h.to, through, open, floor }]); };
    for (const t of ways) if (t.a === room.floor) add([to(t.from), to(t.to)], true, true, null);
    for (const { side: x, door: d } of doorsOf(room.floor)) add([d.from, d.from + d.width].map(v => to(toRoom(room.floor, [x.a[0] + (x.b[0] - x.a[0]) * v / x.length, x.a[1] + (x.b[1] - x.a[1]) * v / x.length]))), false, isOpen(d), pastOf(job, room.floor, d));
    lines.forEach((l, i) => {
      // Seen from inside, a wall runs from its left to its right end, against the way round the room.
      const near = rooms.flatMap(r => r === room ? [] : behind(l, r.ring)), gaps = near.filter(x => x.gap > TOUCH).map(x => x.gap), thick = gaps.length ? Math.min(OUTER, Math.min(...gaps) / 2) : OUTER, turned = turnDeg + Math.atan2(-l.u[1], -l.u[0]) * 180 / Math.PI, [x, y] = back(l.b), flip = (h: { from: number; to: number }): [number, number] => [l.length - h.to, l.length - h.from];
      const surface: Surface = { ...newSurface('room', 'Room', 'wall', l.length, ceiling), place: { x, y, z: 0, turnDeg: turned, tiltDeg: 90 } }, all = holes.get(i) ?? [];
      // Two floors that touch without a doorway are one space: no wall stands there.
      const free = near.filter(x => x.gap <= TOUCH && !all.some(h => h.from < x.to && h.to > x.from)).map(flip), rings = all.map(h => { const [a, b] = flip(h); return { h, ring: rect(a, 0, b - a, high) as Ring }; });
      let shapes = free.reduce((left, [a, b]) => subtract(left, [poly(rect(a, -10, b - a, ceiling + 20))]), [poly(rect(0, 0, l.length, ceiling))]);
      const own = big.filter(s => sideAt(room, s, to)?.a === l.a);
      if (own.length) {
        // The job has this wall: only the paint beside its tile is added, in the directions of that wall.
        const s = own[0], o = toRoom(s, [0, 0]), u = toRoom(s, [1, 0]), at = (p: Point) => { const [m, n] = back(p); return (m - o[0]) * (u[0] - o[0]) + (n - o[1]) * (u[1] - o[1]); }, [a, b] = [at(l.b), at(l.a)];
        beside.set(s.id, own.reduce((left, w) => { const p = toRoom(w, [0, 0]), by = (p[0] - o[0]) * (u[0] - o[0]) + (p[1] - o[1]) * (u[1] - o[1]), up = w.place.z - s.place.z, put = (r: Ring): Ring => r.map(([m, n]) => [m + by, n + up]); return [w.outline, ...w.openings.filter(q => q.type === 'door').map(q => { const d = bounds([q.outline]); return rect(d.x0, d.y0, d.x1 - d.x0, Math.max(d.y1, DOOR.height - w.place.z) - d.y0); })].reduce((rest, r) => subtract(rest, [poly(put(r))]), left); }, [poly(rect(a, -s.place.z, b - a, ceiling))]));
        return;
      }
      // A plain hall is drawn past an opening that leads out of the house, unless another room of the job is in its place.
      const roomPast = ({ from, to: end }: Way) => { const at = (p: number, q: number): Point => [l.a[0] + l.u[0] * p + l.out[0] * q, l.a[1] + l.u[1] * p + l.out[1] * q], r: Ring = [at(from - 500, 10), at(from - 500, PAST), at(end + 500, PAST), at(end + 500, 10)]; return !rooms.some(o => intersect([poly(signedArea(r) < 0 ? [...r].reverse() : r)], [poly(o.ring)]).length); };
      const open = rings.filter(({ h }) => !h.through && h.open && roomPast(h)).map(({ h, ring }) => ({ ring, floor: h.floor })), through = rings.filter(({ h }) => h.through).map(r => r.ring);
      shapes = subtract(shapes, [...through, ...open.map(o => o.ring)].map((r): Poly => { const b = bounds([r]); return poly(rect(b.x0 - (b.x0 < 1 ? 5 : 0), -10, b.x1 - b.x0 + (b.x0 < 1 ? 5 : 0) + (b.x1 > l.length - 1 ? 5 : 0), b.y1 + 10)); }));
      // Windows where the largest room has a wall to the outside, one on the longest free stretch of each side that daylight can come from.
      let window: Ring | null = null; const spans = spansOf(0, l.length, rings.map(({ ring: r }): [number, number] => [r[0][0] - 200, r[1][0] + 200])).sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
      if (room === main && !near.length && spans.length && spans[0][1] - spans[0][0] > WINDOW.width + 800 && dot(l.out, bright) > -0.3) { window = rect((spans[0][0] + spans[0][1]) / 2 - WINDOW.width / 2, WINDOW.low, WINDOW.width, Math.min(WINDOW.high, ceiling - 200) - WINDOW.low); shapes = subtract(shapes, [poly(window)]); }
      const doors = rings.map(r => r.ring);
      walls.push({ id: `${k + 1}-${i + 1}`, name: (['back', 'left', 'front', 'right'] as const)[((Math.round(Math.atan2(l.out[1], l.out[0]) / (Math.PI / 2)) + 3) % 4 + 4) % 4], surface, shapes, window, door: doors[0] ?? null, more: doors.slice(1), open, through, thick, lit: room !== main, baseboards: spansOf(0, l.length, [...free, ...doors.map((r): [number, number] => [r[0][0] - CASING.wide, r[1][0] + CASING.wide])]) });
    });
  }
  return { walls, beside };
}

const inRing = (r: Ring, [x, y]: Point) => { let yes = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) yes = !yes; return yes; };
const awayFrom = (r: Ring, p: Point) => Math.min(...linesOf(r).map(l => { const t = Math.max(0, Math.min(l.length, dot(less(p, l.a), l.u))); return Math.hypot(p[0] - l.a[0] - l.u[0] * t, p[1] - l.a[1] - l.u[1] * t); }));
/** The room a place is in, if any. */
export const roomAt = (h: House, p: Point): HouseRoom | null => h.rooms.find(r => inRing(r.ring, p)) ?? null;
/** Whether someone has this much room round them, in a room or on the way through a doorway. In the directions of the shell. */
export function standsIn(h: House, p: Point, room: number): boolean {
  if (h.rooms.some(r => inRing(r.ring, p) && awayFrom(r.ring, p) > room)) return true;
  return h.ways.some(w => { const l = linesOf(w), across = l[0].length > l[1].length ? l[0] : l[1], deep = across === l[0] ? l[1] : l[0], c: Point = [(w[0][0] + w[2][0]) / 2, (w[0][1] + w[2][1]) / 2], q = less(p, c); return Math.abs(dot(q, across.u)) < across.length / 2 - Math.min(room, across.length / 3) && Math.abs(dot(q, deep.u)) < deep.length / 2 + room + 1; });
}
