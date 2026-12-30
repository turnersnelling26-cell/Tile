// The room a job stands in, for the 3D view and pictures only: painted walls, a ceiling, a floor, baseboards, a window and a door that are not part of
// the job. Nothing here is measured, bought or listed. It is worked out from the job itself, so it always fits: a tiled wall runs on in paint, a
// shower open at the front becomes an alcove in the wall of a larger room, and a side with nothing on it gets a plain wall further out.
import { area, bounds, intersect, poly, rect, subtract, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { BARE, cutFrom, USUAL_PAINT, type Doorway, type Job, type RoomLook, type Surface } from '../core/job.ts';
import { newSurface } from '../core/starter.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { backOf } from '../core/things.ts';
import { doorsOf, isOpen } from '../core/doorways.ts';
import { standsOut } from '../core/stand.ts';
import { baseRuns } from '../core/wallBase.ts';
import { houseOf, houseWalls, roomAt, standsIn, type House } from './house.ts';

/** Usual heights in a house (mm): an 8 ft ceiling, and how much of a wall a tall tiled wall has to be before the ceiling is taken to be at its top. */
export const CEILING = 2440, TALL = 2300;
/** A gap between two walls that is no wider than this is a recess in a room, not the room itself (mm). */
const RECESS = 2300;
/** A wall that ends below this need not be one of the house (mm). */
const LOW = 1400;
/** Large enough to be a wall of the room (mm²): a curb or the side of a niche is not. */
const BIG = 5e5;
/** A floor less deep than this is a hearth or a threshold, which one means to tile, and not the floor of a room (mm). */
const HEARTH = 800;
/** The least room round a job (mm): wide enough to stand back in. */
const ROOM = 3400, STEP_BACK = 1900, BESIDE = 900;
/** A tiled floor that is at least this long and wide is the floor of a whole room (mm). In a smaller one a camera has no room to stand back. */
const ROOMY = 2400, /** A floor with doorways of its own is a room for sure, down to a powder room under the stairs. */ SMALL = 850;
export { SMALL };
/** A floor named for a small room is all of that room, also before its door is drawn. */
const WHOLE = /\b(powder|laundry|utility|mud ?room|pantry|closet|half bath|water closet|entry|entryway|entrance|foyer|vestibule|hall|hallway)\b/i;
const BASE = { high: 110, deep: 14 };
const CASING = { wide: 75, deep: 18 };
export const WINDOW = { width: 1000, low: 950, high: 2050 }, DOOR = { width: 810, height: 2030 };

/** The wall whose right end meets each wall, seen from inside. */
const LEFT_OF = { back: 'left', right: 'back', front: 'right', left: 'front' } as const;
const SIDES = ['back', 'right', 'front', 'left'] as const;
export type SideName = typeof SIDES[number];
export type RoomBox = { p0: number; p1: number; q0: number; q1: number };
/** One painted wall of its own, drawn from its lower left corner as seen from inside the room. */
export type ShellWall = { name: SideName; surface: Surface; shapes: Poly[]; baseboards: [from: number, to: number][]; window: Ring | null; door: Ring | null; /** More doors than one, where the floor of the job has several ways out on this side. */ more: Ring[]; /** Those of them that are openings without a door: the wall is cut there. With the color of the floor past it, null for the floor of the room. */ open: { ring: Ring; floor: string | null }[];
  /** In a house of several rooms (house.ts): which wall it is, as there are more than four, those of its doorways that lead into another room of the job, its thickness, and whether it is of a side room, which gets some light of its own. */ id?: string; through?: Ring[]; thick?: number; lit?: boolean };
/** What the parts of a wall are called in the scene. */
export const wallId = (w: ShellWall): string => `room-${w.id ?? w.name}`;
/** What the floor past an opening looks like, as far as the job says; the colors are our own. */
const PAST: Partial<Record<Doorway['next'], string>> = { vinyl: '#a89a86', carpet: '#b9b2a7', concrete: '#a9a7a2', 'other tile': '#c4c0b8', outside: '#a7a294' };
export const pastOf = (job: Job, s: Surface, d: Doorway): string | null => { const l = d.next === 'tile' && job.layers.find(x => x.surface === s.id && x.type === 'field'); return l ? job.materials.find(m => m.id === cutFrom(l)[0])?.color ?? null : PAST[d.next] ?? null; };
export type Shell = {
  /** Which way the room is turned: that of its largest wall. */ turnDeg: number;
  /** The room in its own directions, `p` along the largest wall and `q` towards it. A recess lies outside it. */ box: RoomBox;
  /** What the job itself takes up, in the same directions. */ held: RoomBox;
  recess: { side: SideName; from: number; to: number } | null;
  ceiling: number; walls: ShellWall[]; /** Several rooms with walls between them, in place of one room round everything. */ house?: House;
  /** The job's own walls that stand at an edge of the room; any other stands in it, as the side of a shower can. */ outer: Set<string>;
  /** The job's own walls that are walls of the room, and what of the plane beside them is painted. */ beside: Map<string, Poly[]>;
  /** Floor of the room, in its own directions, without what the job lays. */ floor: Poly[]; /** Dry floors of the job that nothing is laid on while something else is tiled: they show the floor of the room. */ plain: { id: string; ring: Ring }[];
};

export const lookOf = (job: Job): RoomLook => ({ paint: USUAL_PAINT, floor: job.surfaces.some(s => s.wet) ? 'stone' : 'oak', ceiling: null, ...job.room });
/** A job out of doors stands on the ground under the sky, not in a room. */
export const outdoors = (job: Job): boolean => job.surfaces.length > 0 && standsOut(job, job.surfaces).every(s => s.outdoors);

const RAD = Math.PI / 180;
export const intoRoom = (turnDeg: number) => { const c = Math.cos(turnDeg * RAD), n = Math.sin(turnDeg * RAD); return { to: ([x, y]: readonly number[]): Point => [x * c + y * n, y * c - x * n], from: ([p, q]: Point): Point => [p * c - q * n, p * n + q * c] }; };
const upright = (s: Surface) => Math.sin(s.place.tiltDeg * RAD) >= 0.9;
const sizeOf = (s: Surface) => area([poly(s.outline)]);

/** The part of a convex ring where `ahead`, which changes evenly across the plane, is positive. */
export const keep = (r: Ring, ahead: (p: Point) => number): Ring => r.flatMap((p, i) => {
  const q = r[(i + 1) % r.length], a = ahead(p), b = ahead(q), cut: Ring = a >= 0 ? [p] : [];
  if (a >= 0 !== b >= 0) cut.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
  return cut;
});
/** `other`'s outline in `s`'s own directions, when both lie in the same plane. */
function inPlaneOf(s: Surface, other: Surface): Point[] | null {
  const o = toRoom(s, [0, 0]), dot = (a: Vec3, b: Vec3) => a.reduce((t, v, i) => t + (v - o[i]) * (b[i] - o[i]), 0);
  const [u, v, n] = [toRoom(s, [1, 0]), toRoom(s, [0, 1]), toRoom(s, [0, 0], 1)], points = other.outline.map(p => toRoom(other, p));
  return points.every(p => Math.abs(dot(p, n)) < 5) ? points.map(p => [dot(p, u), dot(p, v)]) : null;
}
/** A door in a wall as it is seen. In a wainscot the tile ends below its top, but the door goes on up through the paint. */
export function doorRing(s: Surface, o: Surface['openings'][number]): Ring {
  if (o.type !== 'door' || !upright(s)) return o.outline;
  const b = bounds([o.outline]), top = bounds([s.outline]).y1, high = DOOR.height - s.place.z;
  return b.y1 < top - 2 || b.y1 >= high ? o.outline : rect(b.x0, b.y0, b.x1 - b.x0, high - b.y0);
}
/** Whether a door of a wall is only an opening: the floor says so, whose doorway it is. */
export const doorless = (job: Job, s: Surface, o: Surface['openings'][number]): boolean => {
  const b = bounds([o.outline]), [x, y] = toRoom(s, [(b.x0 + b.x1) / 2, b.y0]);
  return job.surfaces.some(f => f.type === 'floor' && doorsOf(f).some(({ side, door: d }) => { const t = (d.from + d.width / 2) / side.length, [p, q] = toRoom(f, [side.a[0] + (side.b[0] - side.a[0]) * t, side.a[1] + (side.b[1] - side.a[1]) * t]); return isOpen(d) && Math.hypot(p - x, q - y) < 200; }));
};
/** Takes stretches out of a stretch, and leaves out what is too short to see. */
const without = (from: number, to: number, holes: [number, number][]): [number, number][] =>
  holes.reduce<[number, number][]>((parts, [a, b]) => parts.flatMap(([p, q]): [number, number][] => b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]]), [[from, to]]).filter(([p, q]) => q - p > 30);

export { without as spansOf };

export function shellOf(job: Job): Shell | null {
  const shell = wholeShell(job), feet = shell ? baseRuns(job).map(r => { const b = bounds([r.surface.outline]); return [b.x0, b.x1].map(x => toRoom(r.surface, [x, 0])); }) : [];
  if (!shell || !feet.length) return shell;
  // Where the job has tile base there is no painted baseboard in front of it.
  return { ...shell, walls: shell.walls.map(w => {
    const o = toRoom(w.surface, [0, 0]), into = (p: Vec3, a: Vec3) => p.reduce((t, v, i) => t + (v - o[i]) * (a[i] - o[i]), 0), u = toRoom(w.surface, [1, 0]), n = toRoom(w.surface, [0, 0], 1);
    const behind = feet.filter(ends => ends.every(p => Math.abs(into(p, n)) < 60)).map(ends => ends.map(p => into(p, u)).sort((a, b) => a - b) as [number, number]);
    return behind.length ? { ...w, baseboards: w.baseboards.flatMap(([from, to]) => without(from, to, behind)) } : w;
  }) };
}
function wholeShell(job: Job): Shell | null {
  const bare = shellFor(job, []); if (!bare || !job.things.length) return bare;
  // What stands at a wall of the room or away from the job, such as a toilet across from the shower, has found its place in it: the room does not grow for it.
  const { box: b, held: h, turnDeg } = bare, { to } = intoRoom(turnDeg), reach = job.things.filter(t => {
    const f = bounds([[0, t.size[0]].flatMap(x => [0, t.size[1]].map(d => to(toRoom(backOf(t), [x, 0], d))))]), [bx, by] = to([t.at.x, t.at.y]), at = (n: number, m: number) => Math.abs(n - m) < 60, within = f.x0 > b.p0 - 5 && f.x1 < b.p1 + 5 && f.y0 > b.q0 - 5 && f.y1 < b.q1 + 5;
    return !within || !(at(bx, b.p0) || at(bx, b.p1) || at(by, b.q0) || at(by, b.q1)) && f.x0 < h.p1 + 5 && f.x1 > h.p0 - 5 && f.y0 < h.q1 + 5 && f.y1 > h.q0 - 5;
  });
  return shellFor(job, reach);
}
/** `round`: the things the room has to go round. */
function shellFor(job: Job, round: Job['things']): Shell | null {
  if (!job.surfaces.length || outdoors(job)) return null;
  const big = job.surfaces.filter(s => s.type === 'wall' && upright(s) && sizeOf(s) >= BIG);
  const lead = [...big].sort((a, b) => sizeOf(b) - sizeOf(a))[0] ?? [...job.surfaces].sort((a, b) => sizeOf(b) - sizeOf(a))[0], turnDeg = lead.place.turnDeg, turn = intoRoom(turnDeg);
  const plan = (s: Surface) => s.outline.map(p => turn.to(toRoom(s, p)));
  // A niche or a firebox lies behind its wall, so only what is large or lies flat says how far the job reaches.
  const solid = job.surfaces.filter(s => sizeOf(s) >= BIG || s.type === 'floor' || s.type === 'countertop' || s.type === 'panel');
  const around = (rings: Ring[]): RoomBox => { const b = bounds(rings); return { p0: b.x0, p1: b.x1, q0: b.y0, q1: b.y1 }; };
  const held = around((solid.length ? solid : job.surfaces).map(plan)), feet = round.map(t => [[0, 0], [t.size[0], 0]].flatMap(p => [0, t.size[1]].map(d => turn.to(toRoom(backOf(t), p as Point, d)))));
  const full = around([[[held.p0, held.q0], [held.p1, held.q1]], ...feet]);

  // Inward directions of the four sides, and the job's wall that stands there, if one does.
  const inward: Record<SideName, Point> = { back: [0, -1], right: [-1, 0], front: [0, 1], left: [1, 0] }, edge = (b: RoomBox, side: SideName) => ({ back: b.q1, right: b.p1, front: b.q0, left: b.p0 })[side], axis = (side: SideName) => side === 'left' || side === 'right' ? 0 : 1;
  // The side of a shower that ends far below the other walls of it is a half wall: it stands in the room, and no wall of the house goes on above it. A wainscot is dry, or as high all round.
  const headOf = (s: Surface) => Math.max(...s.outline.map(p => toRoom(s, p)[2])), half = new Set(big.filter(s => s.wet && headOf(s) < LOW && big.some(o => o !== s && o.wet && headOf(o) > headOf(s) + LOW / 2)));
  const closed = {} as Record<SideName, { wall: Surface; at: number; from: number; to: number } | null>;
  for (const side of SIDES) {
    const found = big.flatMap(s => {
      if (half.has(s)) return [];
      const o = turn.to(toRoom(s, [0, 0])), n = turn.to(toRoom(s, [0, 0], 1)), facing = (n[0] - o[0]) * inward[side][0] + (n[1] - o[1]) * inward[side][1];
      if (facing < 0.9) return [];
      const points = plan(s), at = points.reduce((t, p) => t + p[axis(side)], 0) / points.length, other = points.map(p => p[1 - axis(side)]);
      return Math.abs(at - edge(held, side)) < 260 ? [{ wall: s, at, from: Math.min(...other), to: Math.max(...other) }] : [];
    }).sort((a, b) => sizeOf(b.wall) - sizeOf(a.wall));
    closed[side] = found[0] ?? null;
  }

  // Three walls with nothing in front of them: a recess in the wall of a larger room.
  let recess: Shell['recess'] = null, box: RoomBox = { ...held };
  const opposite: Record<SideName, SideName> = { back: 'front', front: 'back', left: 'right', right: 'left' };
  for (const open of SIDES) {
    const back = opposite[open], [a, b]: [SideName, SideName] = axis(open) ? ['left', 'right'] : ['front', 'back'], low = closed[a], high = closed[b];
    if (closed[open] || !closed[back] || !low || !high || high.at - low.at > RECESS) continue;
    const out = open === 'front' || open === 'left' ? -1 : 1, mouth = out < 0 ? Math.min(low.from, high.from) : Math.max(low.to, high.to);
    if ((edge(full, open) - mouth) * out > 300) continue;
    recess = { side: back, from: low.at, to: high.at };
    const beside = Math.max(BESIDE, (ROOM - (high.at - low.at)) / 2), far = mouth + out * ROOM;
    box = axis(open) ? { p0: low.at - beside, p1: high.at + beside, q0: Math.min(mouth, far), q1: Math.max(mouth, far) } : { q0: low.at - beside, q1: high.at + beside, p0: Math.min(mouth, far), p1: Math.max(mouth, far) };
  }
  const dry = !job.surfaces.some(s => s.wet) && !job.things.some(t => t.kind === 'tub');
  const wide = job.surfaces.filter(s => s.type === 'floor' && !s.wet && !s.outdoors && Math.abs(s.place.tiltDeg) < 0.5 && s.place.z < 60).map(s => ({ b: around([plan(s)]), least: doorsOf(s).length || dry && WHOLE.test(s.name) ? SMALL : ROOMY })).find(({ b, least }) => Math.min(b.p1 - b.p0, b.q1 - b.q0) >= least)?.b;
  const snug = !!lookOf(job).snug && !!closed.back;
  if (!recess) for (const [a, b] of [['left', 'right'], ['front', 'back']] as const) {
    const lowKey = a === 'left' ? 'p0' : 'q0', highKey = a === 'left' ? 'p1' : 'q1', low = closed[a], high = closed[b], from = full[lowKey], to = full[highKey];
    if (a === 'front' && !low && !high && !wide) { box.q0 = from - ROOM + BESIDE; box.q1 = to + BESIDE; continue; } // a panel that stands free, with room to stand back before it
    box[lowKey] = low?.at ?? (high ? Math.min(from - BESIDE, high.at - ROOM, from - (a === 'front' ? STEP_BACK : 0)) : Math.min(from - BESIDE, (from + to - ROOM) / 2));
    box[highKey] = high?.at ?? (low ? Math.max(to + BESIDE, low.at + ROOM, a === 'front' ? to + STEP_BACK : 0) : Math.max(to + BESIDE, (from + to + ROOM) / 2));
    if (a === 'left' && snug) { box.p0 = low?.at ?? held.p0; box.p1 = high?.at ?? held.p1; continue; } // tiled from corner to corner
    // A floor as large as a room is the room's own: the walls stand at its edge, not further out on a floor nobody lays.
    if (wide && !low && Math.abs(wide[lowKey] - held[lowKey]) < 30 && from > wide[lowKey] - 30) box[lowKey] = wide[lowKey];
    if (wide && !high && Math.abs(wide[highKey] - held[highKey]) < 30 && to < wide[highKey] + 30) box[highKey] = wide[highKey];
  }

  const tops = big.map(s => Math.max(...s.outline.map(p => toRoom(s, p)[2]))), top = Math.max(0, ...tops), stands = Math.max(0, ...job.things.map(t => t.at.z + t.size[2]));
  const ceiling = Math.max(lookOf(job).ceiling ?? (top >= TALL ? top : CEILING), top, stands);

  const house = houseOf(job, turnDeg, big);
  if (house) {
    const all = around(house.rooms.map(r => r.ring)), laid = job.surfaces.filter(s => s.type === 'floor').map(plan);
    return { turnDeg, box: all, held, recess: null, ceiling, ...houseWalls(job, house, turnDeg, ceiling, big), house, floor: laid.reduce((left, r) => subtract(left, [poly(r)]), house.ways.map(r => poly(r))), plain: [], outer: new Set(big.map(s => s.id)) };
  }

  // The plane beside the job's own walls. A wall that is not a wall of the room only fills up to the ceiling over itself.
  const beside = new Map<string, Poly[]>(), outer = new Set(Object.values(closed).filter(c => c !== null).map(c => c.wall)), done: Surface[] = [];
  const reach: RoomBox = recess ? { p0: Math.min(held.p0, box.p0), p1: Math.max(held.p1, box.p1), q0: Math.min(held.q0, box.q0), q1: Math.max(held.q1, box.q1) } : box;
  for (const s of big) {
    if (done.some(o => inPlaneOf(o, s))) continue; // the plane is painted once
    const isOuter = outer.has(s), b = bounds([s.outline]), rise = Math.sin(s.place.tiltDeg * RAD), points = s.outline.map(p => toRoom(s, p)[2]);
    if (!isOuter && Math.max(...points) < LOW) continue; // the front of a bench, a low wall, an island
    const low = Math.min(b.y0, -s.place.z / rise), high = Math.max(b.y1, (ceiling - s.place.z) / rise), more = isOuter ? 2e4 : 0;
    let wall: Ring = rect(b.x0 - more, low, b.x1 - b.x0 + 2 * more, high - low);
    for (const o of big.filter(x => x !== s && !half.has(x))) { // stop at the corner with another wall
      const from = toRoom(o, [0, 0]), out = toRoom(o, [0, 0], 1), ahead = (p: Point) => toRoom(s, p).reduce((t, v, i) => t + (v - from[i]) * (out[i] - from[i]), 0), side = s.outline.map(ahead);
      // The same plane, or a wall that ends short of this one, as on the far side of an L.
      // Or one that stands into the room, as the side of a shower beside a bathroom floor: the wall behind both runs on past it.
      if (side.every(d => Math.abs(d) < 5) || isOuter && !outer.has(o) && (gapTo(s, o) > 300 || floorPast(job, s, ahead))) continue;
      if (side.every(d => d > -5)) wall = keep(wall, ahead); else if (side.every(d => d < 5)) wall = keep(wall, p => -ahead(p));
    }
    const own = Object.entries(closed).find(([, c]) => c?.wall === s)?.[0] as SideName | undefined;
    for (const side of SIDES) { // and at the walls of the room, or at the mouth of the recess
      if (side === own) continue;
      const limit = recess && side === opposite[recess.side] ? edge(box, recess.side) : edge(reach, side);
      if (recess && side === recess.side) continue;
      wall = keep(wall, p => { const at = turn.to(toRoom(s, p)); return (at[axis(side)] - limit) * inward[side][axis(side)]; });
    }
    const others = job.surfaces.map(o => inPlaneOf(s, o)).filter(r => r !== null);
    if (wall.length > 2) beside.set(s.id, [...others, ...s.openings.filter(o => o.type === 'door').map(o => doorRing(s, o))].reduce((left, r) => subtract(left, [poly(r)]), [poly(wall)]));
    done.push(s);
  }

  // Walls of the room's own, seen from inside from left to right.
  const walls: ShellWall[] = [], start: Record<SideName, [Point, number, number]> = { back: [[box.p0, box.q1], 0, box.p1 - box.p0], right: [[box.p1, box.q1], -90, box.q1 - box.q0], front: [[box.p1, box.q0], 180, box.p1 - box.p0], left: [[box.p0, box.q0], 90, box.q1 - box.q0] };
  const bright = turn.to([Math.cos(job.lighting.daylightFromDeg * RAD), Math.sin(job.lighting.daylightFromDeg * RAD)]), free = SIDES.filter(s => recess ? s !== recess.side : !closed[s]);
  const view = recess?.side ?? opposite[free.find(s => closed[opposite[s]]) ?? 'front'];
  // Daylight comes in beside what is looked at, on the side it shines from, so it is in the picture and rakes over the tile.
  const lit = free.filter(s => axis(s) !== axis(view)).sort((a, b) => (inward[a][0] - inward[b][0]) * bright[0] + (inward[a][1] - inward[b][1]) * bright[1])[0], exit = free.find(s => s === opposite[view]);
  // Doorways of the job's own floors stand where they are, and then no other door is made up.
  const doorways = job.surfaces.filter(s => s.type === 'floor').flatMap(s => doorsOf(s).map(({ side: x, door: d }) => ({ ends: [d.from, d.from + d.width].map(v => toRoom(s, [x.a[0] + (x.b[0] - x.a[0]) * v / x.length, x.a[1] + (x.b[1] - x.a[1]) * v / x.length])), open: isOpen(d), floor: pastOf(job, s, d) })));
  for (const name of SIDES) {
    if (!recess && closed[name] || recess && !free.includes(name) && name !== recess.side) continue;
    const [at, turned, length] = start[name], [x, y] = turn.from(at), surface: Surface = { ...newSurface('room', 'Room', 'wall', length, ceiling), place: { x, y, z: 0, turnDeg: turnDeg + turned, tiltDeg: 90 } };
    let shapes = [poly(rect(0, 0, length, ceiling))], gaps: [number, number][] = [], window: Ring | null = null, door: Ring | null = null;
    if (recess?.side === name) {
      // The mouth of the recess, measured along this wall from its left end. The wall stands a hair proud, over the ends of the side walls.
      const along = [recess.from, recess.to].map(v => Math.abs(v - at[1 - axis(name)])).sort((a, b) => a - b) as [number, number], n = inward[name], o = turn.from([at[0] + n[0], at[1] + n[1]]);
      surface.place.x = o[0]; surface.place.y = o[1]; gaps = [along]; shapes = subtract(shapes, [poly(rect(along[0], -10, along[1] - along[0], ceiling + 20))]);
    }
    const o = toRoom(surface, [0, 0]), u = toRoom(surface, [1, 0]), v = toRoom(surface, [0, 0], 1), into = (p: Vec3, a: Vec3) => (p[0] - o[0]) * (a[0] - o[0]) + (p[1] - o[1]) * (a[1] - o[1]);
    const open: ShellWall['open'] = [], ways = doorways.flatMap(({ ends, open: bare, floor }): Ring[] => { const at = ends.map(p => into(p, u)).sort((a, b) => a - b); if (!(ends.every(p => Math.abs(into(p, v)) < 60) && at[0] > -30 && at[1] < length + 30)) return []; const r = rect(at[0], 0, at[1] - at[0], Math.min(DOOR.height, ceiling - 100)); if (bare) open.push({ ring: r, floor }); return [r]; });
    if (open.length) shapes = subtract(shapes, open.map(({ ring: r }) => { const b = bounds([r]); return poly(rect(b.x0, -10, b.x1 - b.x0, b.y1 + 10)); }));
    const beside = Math.min(length / 2, 550 + WINDOW.width / 2), middle = name === LEFT_OF[view] ? length - beside : beside; // near what is looked at
    if (name === lit && length > WINDOW.width + 2 * 400 && !ways.some(r => r[0][0] < middle + WINDOW.width / 2 + 200 && r[1][0] > middle - WINDOW.width / 2 - 200)) {
      window = rect(middle - WINDOW.width / 2, WINDOW.low, WINDOW.width, Math.min(WINDOW.high, ceiling - 200) - WINDOW.low);
      shapes = subtract(shapes, [poly(window)]);
    }
    if (ways.length) door = ways[0]; else if (!doorways.length && name === exit && length > DOOR.width + 2 * 300) door = rect(length - DOOR.width - 300, 0, DOOR.width, DOOR.height);
    walls.push({ name, surface, shapes, window, door, more: ways.slice(1), open, baseboards: without(0, length, [...gaps, ...[...door ? [door] : [], ...ways.slice(1)].map((r): [number, number] => [r[0][0] - CASING.wide, r[1][0] + CASING.wide])]) });
  }

  // The floor of the room, up to what the job lays and into the recess where the job leaves it bare.
  const laid = job.surfaces.filter(s => Math.cos(s.place.tiltDeg * RAD) > 0.7 && (s.type === 'floor' || s.wet) && Math.min(...s.outline.map(p => toRoom(s, p)[2])) < 60).map(plan);
  const whole = rect(reach.p0, reach.q0, reach.p1 - reach.p0, reach.q1 - reach.q0), floor = laid.reduce((left, r) => subtract(left, [poly(r)]), recess ? [poly(rect(box.p0, box.q0, box.p1 - box.p0, box.q1 - box.q0))] : [poly(whole)]);
  const plain = !job.layers.length ? [] : job.surfaces.filter(s => s.type === 'floor' && !s.wet && s.color === BARE && Math.abs(s.place.tiltDeg) < 0.01 && Math.abs(s.place.z) < 1 && !job.layers.some(l => l.surface === s.id)).map(s => ({ id: s.id, ring: plan(s) })).filter(({ ring }) => { const b = bounds([ring]); return Math.min(b.x1 - b.x0, b.y1 - b.y0) > HEARTH; });
  return { turnDeg, box, held, recess, ceiling, walls, beside, floor, plain, outer: new Set([...outer].map(s => s.id)) };
}

/** Whether a floor of the job lies along the foot of a wall on the far side of another one, which `ahead` measures from: then that one is no wall of the room. */
function floorPast(job: Job, s: Surface, ahead: (p: Point) => number): boolean {
  const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 0], 1)], NEAR = 300;
  return job.surfaces.filter(f => f.type === 'floor' && Math.cos(f.place.tiltDeg * RAD) > 0.7).some(f => intersect([poly(f.outline.map(p => { const at = toRoom(f, p); return axes.map(a => at.reduce((t, v, i) => t + (v - o[i]) * (a[i] - o[i]), 0)) as Point; }))], [poly(rect(-1e5, 20, 2e5, NEAR))]).some(x => x.outer.some(([u]) => ahead([u, 0]) < -NEAR)));
}
/** How far a wall ends from the plane of another, seen from above (mm). */
function gapTo(s: Surface, o: Surface): number {
  const from = toRoom(s, [0, 0]), out = toRoom(s, [0, 0], 1);
  return Math.min(...o.outline.map(p => Math.abs(toRoom(o, p).reduce((t, v, i) => t + (v - from[i]) * (out[i] - from[i]), 0))));
}

/** Where paint of the job's own walls meets the floor, along the wall, without what stands in front of it. */
export function besideFeet(job: Job, s: Surface, painted: Poly[]): [number, number][] {
  const foot = -s.place.z, strip = intersect(painted, [poly(rect(-1e5, foot - 1, 2e5, BASE.high))]).map(p => bounds([p.outer])).filter(b => b.y1 - b.y0 > BASE.high * 0.9);
  // Only where paint reaches from the floor to its top: under a shower that stands on its tray a strip of paint runs on below the tile.
  const tiled = (b: Box): [number, number][] => subtract([poly(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0))], painted).map(p => bounds([p.outer])).filter(h => h.y1 - h.y0 > BASE.high * 0.1 && h.x1 - h.x0 > 1).map(h => [h.x0, h.x1]);
  const o = toRoom(s, [0, 0]), axes = [toRoom(s, [1, 0]), toRoom(s, [0, 0], 1)], at = (p: Vec3) => axes.map(a => p.reduce((t, v, i) => t + (v - o[i]) * (a[i] - o[i]), 0));
  const before = job.things.filter(t => t.at.z < BASE.high).flatMap((t): [number, number][] => {
    const points = [[0, 0], [t.size[0], 0]].flatMap(p => [0, t.size[1]].map(d => at(toRoom(backOf(t), p as Point, d))));
    return Math.min(...points.map(p => p[1])) < 60 ? [[Math.min(...points.map(p => p[0])), Math.max(...points.map(p => p[0]))]] : [];
  });
  return strip.flatMap(b => without(b.x0, b.x1, [...tiled(b), ...before]));
}
export { BASE, CASING };

/** Nobody walks nearer to a wall than this, nor through what is higher than this (mm). */
const SHOULDER = 230, STEP_OVER = 350;
/** Things that open, so they can be walked through. */
const OPENS = new Set(['door', 'glass-door', 'glass-slider']);
/** Whether someone can stand there: in the room or its recess, and not in a wall, a cabinet or a fixture. Room millimetres. `room` is what they need round them. */
export function standsAt(job: Job, shell: Shell, spot: Point, room = SHOULDER): boolean {
  const turn = intoRoom(shell.turnDeg), [p, q] = turn.to(spot), { box, held, recess } = shell, within = (b: RoomBox, m: number) => p > b.p0 + m && p < b.p1 - m && q > b.q0 + m && q < b.q1 - m;
  if (shell.house) { if (!standsIn(shell.house, [p, q], room)) return false; }
  else if (!within(box, room)) {
    // Through the mouth of the recess, between its side walls.
    const sideways = recess && (recess.side === 'back' || recess.side === 'front') ? p : q;
    if (!recess || sideways < recess.from + room || sideways > recess.to - room) return false;
    const both: RoomBox = { p0: Math.min(box.p0, held.p0), p1: Math.max(box.p1, held.p1), q0: Math.min(box.q0, held.q0), q1: Math.max(box.q1, held.q1) };
    if (!within(both, room)) return false;
  }
  const near = (s: Surface, width: number, deep: number): boolean => {
    const o = toRoom(s, [0, 0]), u = toRoom(s, [1, 0]), n = toRoom(s, [0, 0], 1), at = (a: Vec3) => (spot[0] - o[0]) * (a[0] - o[0]) + (spot[1] - o[1]) * (a[1] - o[1]), across = at(u), out = at(n);
    return across > -room && across < width + room && out > -room && out < deep + room;
  };
  // A wall in the middle of the room: the walls at its sides are dealt with above.
  if (job.surfaces.some(s => { if (!upright(s) || s.type === 'other' && sizeOf(s) < BIG) return false; const z = s.outline.map(v => toRoom(s, v)[2]), b = bounds([s.outline]); return Math.max(...z) > STEP_OVER && Math.min(...z) < 1500 && near({ ...s, place: { ...s.place, x: toRoom(s, [b.x0, 0])[0], y: toRoom(s, [b.x0, 0])[1] } }, b.x1 - b.x0, 0); })) return false;
  return !job.things.some(t => !OPENS.has(t.kind) && t.at.z < 1500 && t.at.z + t.size[2] > STEP_OVER && t.size[1] * t.size[0] > 2e4 && near(backOf(t), t.size[0], t.size[1]) || t.kind === 'glass' && near(backOf(t), t.size[0], t.size[1]));
}
/** Where a step ends: along the wall when it would go into one. */
export function walkTo(job: Job, shell: Shell | null, from: Point, to: Point): Point {
  if (!shell || standsAt(job, shell, to) || !standsAt(job, shell, from)) return to;
  const turn = intoRoom(shell.turnDeg), a = turn.to(from), b = turn.to(to);
  for (const slid of [[b[0], a[1]], [a[0], b[1]]] as Point[]) { const s = turn.from(slid); if (standsAt(job, shell, s)) return s; }
  return from;
}
/** The nearest place to stand on the way from a camera to what it looks at. */
export function standingFrom(job: Job, shell: Shell | null, from: Point, to: Point): Point {
  if (!shell) return from;
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
  for (let d = 0; d <= far; d += 60) { const p: Point = [from[0] + (to[0] - from[0]) * d / (far || 1), from[1] + (to[1] - from[1]) * d / (far || 1)]; if (standsAt(job, shell, p)) return p; }
  if (shell.house) { const turn = intoRoom(shell.turnDeg), { rooms, main } = shell.house, b = bounds([(roomAt(shell.house, turn.to(to)) ?? main ?? rooms[0]).ring]); return turn.from([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); }
  const { box } = shell; return intoRoom(shell.turnDeg).from([(box.p0 + box.p1) / 2, (box.q0 + box.q1) / 2]);
}
