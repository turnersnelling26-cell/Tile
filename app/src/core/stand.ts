// Stands a space in a room that is in the job already: a tub at the end of a bathroom, a shower in its corner, cabinets with a backsplash along a wall
// of the kitchen. The user says which wall and how far along it; the place, the part of the floor that is then not tiled, and what is
// drawn below a backsplash or in front of a tub surround follow from that. Nothing remembers it afterwards, as with every space (`spaces.ts`).
import type { Place } from './build.ts';
import { area, bounds, intersect, poly, rect, ringArea, signedArea, subtract, type Point, type Ring } from './geometry.ts';
import { newId, type Edge, type Job, type Surface, type Thing } from './job.ts';
import { angledFoot, curbRound, openSide, type Shower } from './shower.ts';
import { openSides } from './edges.ts';
import { sidesOf, withEdge, keepDoors } from './sides.ts';
import type { Shape, Steps, WallName } from './spaces.ts';
import { surfaceProblems, toRoom, type Vec3 } from './surface.ts';
import { PRESETS, withThings, type Preset } from './things.ts';
import { formatLength, inches, tidy } from './units.ts';

/** `across` is from the left end of the wall, seen from inside the room, to the left end of the space; null puts a shower or tub in the left corner and anything else in the middle. */
export type Stand = { floor: string; wall: WallName; across: number | null; /** Of a side wall that stands out into the room, with its boards on both sides (mm). Left out: `FREE_WALL`. */ thick?: number };
/** 2 x 4 studs with 1/2 in board on both sides: our own starting value. */
export const FREE_WALL = inches(4.5);
export type Standable = Exclude<Shape, { kind: 'room' | 'steps' }> | ({ kind: 'shower' } & Shower);
export const STANDS: readonly string[] = ['shower', 'tub', 'backsplash', 'fireplace', 'block'];
export const canStand = (shape: { kind: string }): shape is Standable => STANDS.includes(shape.kind);

/** Usual kitchen sizes, our own starting values (in): base cabinets, and how far the floor tile runs under their toe kick. */
const CABINET = 24, TOE_KICK = 3, COUNTER = { deep: 25.5, thick: 1.25 }, RANGES = [48, 36, 30, 24];

const level = (s: Surface) => Math.abs(s.place.tiltDeg) < 0.01, /** Degrees: a patio falls by 1 or 2, a ramp by 5. */ PATIO_TILT = 6;
/** Floors something can stand on: level ones of a room, and a patio that falls as it should. The pan of a shower and the hearth of a fireplace are none. */
export const floorsToStandOn = (job: Job): Surface[] => job.surfaces.filter(s => s.type === 'floor' && !s.wet && (level(s) || s.outdoors && Math.abs(s.place.tiltDeg) < PATIO_TILT) && ringArea(s.outline) > 5e5);

/** What stands on a patio stands out of doors too, whether anyone said so or not: a low wall, a column, a counter. `built` comes back with that put right. */
export function standsOut(job: Job, built: Surface[]): Surface[] {
  if (built.every(s => s.outdoors)) return built;
  const floors = job.surfaces.filter(s => s.type === 'floor' && s.outdoors).map(f => ({ z: Math.min(...f.outline.map(p => toRoom(f, p)[2])), b: bounds([f.outline.map((p): Point => { const [x, y] = toRoom(f, p); return [x, y]; })]) }));
  const all = built.map(s => {
    if (s.outdoors || s.type === 'floor' || s.wet) return s;
    const at = s.outline.map(p => toRoom(s, p)), b = bounds([at.map(([x, y]): Point => [x, y])]), [x, y] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    return floors.some(f => x > f.b.x0 - 5 && x < f.b.x1 + 5 && y > f.b.y0 - 5 && y < f.b.y1 + 5 && Math.min(...at.map(p => p[2])) > f.z - 300) ? { ...s, outdoors: true } : s;
  });
  return all.some((s, i) => s !== built[i]) ? all : built;
}

/** Where steps go that lead up to an edge of a floor, such as from the lawn to a patio. `across` counts as in `Stand`. The top of the last riser is then the edge of the floor, so steps and floor are one flight. */
export function leadUp(job: Job, stand: Stand, s: Steps): { place: Place; notes: string[]; problem: null } | { place: null; notes: string[]; problem: string } {
  const no = (problem: string) => ({ place: null, notes: [], problem }), floors = job.surfaces.filter(x => x.type === 'floor' && !x.wet && Math.abs(x.place.tiltDeg) < PATIO_TILT && ringArea(x.outline) > 5e5), floor = floors.find(x => x.id === stand.floor), f = (n: number) => formatLength(n, job.units);
  if (!floor) return no(`There is no floor “${stand.floor}” for the steps to lead up to.`);
  if (s.landing > 0) return no(`${floor.name} is the landing of these steps: leave “landing” out.`);
  const wall = wallOf(floor, stand.wall); if (!wall) return no(`${floor.name} has no straight ${stand.wall} side.`);
  const across = stand.across ?? (wall.length - s.width) / 2;
  if (across < -0.01 || across + s.width > wall.length + 1) return no(`The ${stand.wall} side of ${floor.name} is ${f(wall.length)} long: steps ${f(s.width)} wide do not fit${stand.across === null ? '' : ` from ${f(across)} along`}.`);
  const each = s.rises ?? Array.from({ length: s.count }, () => s.rise), high = each.reduce((a, r) => a + r, 0), at = (d: number) => toRoom(floor, [wall.left[0] + wall.along[0] * d, wall.left[1] + wall.along[1] * d]);
  // Seen from the foot, looking up to the floor, the steps begin at the other end.
  const left = at(across + s.width), right = at(across), long = Math.hypot(right[0] - left[0], right[1] - left[1]), u: Point = [(right[0] - left[0]) / long, (right[1] - left[1]) / long], run = (each.length - 1) * s.tread, off = Math.abs(left[2] - right[2]);
  return { place: { x: tidy(left[0] + u[1] * run), y: tidy(left[1] - u[0] * run), z: tidy((left[2] + right[2]) / 2 - high), turnDeg: tidy(Math.atan2(u[1], u[0]) * 180 / Math.PI) || 0 }, problem: null,
    notes: off > 3 ? [`${floor.name} falls ${f(off)} along these steps, so the last rise is not the same at both ends: from ${f(each.at(-1)! - off / 2)} to ${f(each.at(-1)! + off / 2)}. Put them at the low side, or have a level strip cast there.`] : [] };
}

/** The wall a floor ends at, in the floor's own directions, as seen from inside: its left end, its length, along it and away from the viewer. */
export function wallOf(floor: Surface, wall: WallName): { left: Point; length: number; along: Point; away: Point } | null {
  const ring = signedArea(floor.outline) > 0 ? floor.outline : [...floor.outline].reverse(), want: Point = { back: [0, 1], front: [0, -1], left: [-1, 0], right: [1, 0] }[wall] as Point;
  const found = ring.flatMap((p, i) => {
    const q = ring[(i + 1) % ring.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]); if (length < 1) return [];
    const along: Point = [(p[0] - q[0]) / length, (p[1] - q[1]) / length], away: Point = [-along[1], along[0]];
    return away[0] * want[0] + away[1] * want[1] > 0.9 ? [{ left: q, length, along, away, out: (p[0] + q[0]) / 2 * want[0] + (p[1] + q[1]) / 2 * want[1] }] : [];
  });
  return found.sort((a, b) => Math.abs(b.out - a.out) > 1 ? b.out - a.out : b.length - a.length)[0] ?? null;
}

/** Where along its wall a space starts when nobody said: a shower or tub in the left corner, a neo-angle shower in the corner that its two walls make, anything else in the middle. */
const startAt = (s: Standable, long: number): number => s.kind === 'shower' && s.angled && openSide(s) === 'left' ? long - s.width : s.kind === 'shower' || s.kind === 'tub' ? 0 : Math.max(0, (long - s.width) / 2);
/** How far the back of a space lies behind its own zero: a fireplace and a panel are measured from their front. */
const backOf = (s: Standable) => s.kind === 'fireplace' ? s.projection : s.kind === 'block' ? s.depth : 0;
const range = (s: Standable) => s.kind === 'backsplash' && s.range ? RANGES.map(inches).find(w => w <= s.range!.width + 1) ?? null : null;
/** What of the floor it takes up, across and from the wall into the room. */
function takes(s: Standable): { x0: number; x1: number; deep: number; /** When it is not the whole rectangle. */ ring?: Point[] }[] {
  const all = (deep: number) => [{ x0: 0, x1: s.width, deep }];
  if (s.kind === 'tub') return all(s.depth);
  if (s.kind === 'shower') { const { left, right } = curbRound(s); return [{ x0: -left, x1: s.width + right, deep: s.depth + (s.curb?.width ?? 0), ...s.angled ? { ring: angledFoot({ ...s, angled: s.angled }) } : {} }]; }
  if (s.kind === 'block') return s.up > 0 ? [] : all(s.depth);
  if (s.kind === 'fireplace') { const h = s.hearth, x = h ? (s.width - h.width) / 2 : 0; return [...s.projection ? all(s.projection) : [], ...h ? [{ x0: x, x1: x + h.width, deep: s.projection + h.depth }] : []]; }
  return cabinets(s).map(([x0, x1]) => ({ x0, x1, deep: inches(CABINET - TOE_KICK) }));
}
/** Base cabinets run along the wall, up to the range on either side. */
function cabinets(s: Standable & { kind: 'backsplash' }): [number, number][] {
  const r = range(s), middle = s.range ? s.range.across + s.range.width / 2 : 0;
  return (r ? [[0, middle - r / 2], [middle + r / 2, s.width]] as [number, number][] : [[0, s.width]] as [number, number][]).filter(([a, b]) => b - a > 25);
}

/** The side walls of a shower or tub that stand out into the room, away from its corners: what they take of the floor, along the wall and out from it. The tile of the room ends at their
 *  outer face, not at the tile inside. `room`: how far each is from the corner. */
export function freeWalls(job: Job, stand: Stand, s: Standable): { side: 'left' | 'right'; room: number; x0: number; x1: number; deep: number }[] {
  const floor = job.surfaces.find(x => x.id === stand.floor), wall = floor && wallOf(floor, stand.wall); if (!wall || s.kind !== 'tub' && s.kind !== 'shower') return [];
  const from = stand.across ?? startAt(s, wall.length), rest = wall.length - from - s.width, thick = stand.thick ?? FREE_WALL, [{ deep }] = takes(s);
  return [...s.walls.left && from > 10 ? [{ side: 'left' as const, room: from, x0: -Math.min(thick, from), x1: 0, deep }] : [], ...s.walls.right && rest > 10 ? [{ side: 'right' as const, room: rest, x0: s.width, x1: s.width + Math.min(thick, rest), deep }] : []];
}

/** The curb of a shower with an open side, run round to it, unless that side is so near a corner of the room that the wall of the room must be what closes it. */
export function curbTurned(job: Job, stand: Stand | null, s: Shower): Shower['curb'] {
  if (!s.curb || s.angled) return s.curb; // that of a neo-angle shower always goes round
  const floor = stand && job.surfaces.find(x => x.id === stand.floor), wall = floor && wallOf(floor, stand.wall), from = stand?.across ?? 0, room = { left: wall ? from : Infinity, right: wall ? wall.length - from - s.width : Infinity };
  const turns = (w: 'left' | 'right') => !s.walls[w] && s.bench?.along !== w && room[w] > s.curb!.width - 1;
  return { ...s.curb, round: { left: turns('left'), right: turns('right') } };
}

/** Where the space goes, or why it cannot go there. */
export function placeIn(job: Job, stand: Stand, s: Standable): { place: Place; problem: null } | { place: null; problem: string } {
  const floor = floorsToStandOn(job).find(f => f.id === stand.floor), no = (problem: string) => ({ place: null, problem });
  if (!floor) return no(`There is no level, dry floor “${stand.floor}” to stand it on.`);
  if (!level(floor) && (s.kind === 'shower' || s.kind === 'tub')) return no(`${floor.name} is not level, and a ${s.kind === 'tub' ? 'tub' : 'shower'} has to stand on a level floor.`);
  const wall = wallOf(floor, stand.wall); if (!wall) return no(`${floor.name} has no straight ${stand.wall} side.`);
  const f = (n: number) => formatLength(n, job.units), across = stand.across ?? startAt(s, wall.length);
  if (s.width > wall.length + 1) return no(`The ${stand.wall} wall of ${floor.name} is ${f(wall.length)} long, and this is ${f(s.width)} wide.`);
  if (across < -0.01 || across + s.width > wall.length + 1) return no(`From ${f(across)} along, ${f(s.width)} runs past the end of the ${stand.wall} wall, which is ${f(wall.length)} long.`);
  if (s.kind === 'shower') { const { left, right } = curbRound(s); if (across - left < -1 || across + s.width + right > wall.length + 1) return no(`There is no room for the curb along the open ${across - left < -1 ? 'left' : 'right'} side: it is ${f(s.curb!.width)} wide, and ${f(across - left < -1 ? across : wall.length - across - s.width)} are left to the corner of the room. Put a wall there, or move the shower.`); }
  const back = backOf(s), [x, y, z] = toRoom(floor, [wall.left[0] + wall.along[0] * across - wall.away[0] * back, wall.left[1] + wall.along[1] * across - wall.away[1] * back]);
  const turn = floor.place.turnDeg + Math.atan2(wall.along[1], wall.along[0]) * 180 / Math.PI;
  // On a floor that falls it stands with its foot at the lowest place, so that nothing hangs in the air.
  const low = level(floor) ? z : Math.min(...takes(s).flatMap(t => [t.x0, t.x1].flatMap(d => [0, t.deep].map(o => toRoom(floor, [wall.left[0] + wall.along[0] * (across + d) - wall.away[0] * o, wall.left[1] + wall.along[1] * (across + d) - wall.away[1] * o])[2]))), z);
  return { place: { x: tidy(x), y: tidy(y), z: tidy(low), turnDeg: tidy(((turn + 180) % 360 + 360) % 360 - 180) || 0 }, problem: null };
}

export type MadeRoom = { /** All surfaces of the job, with the new ones. */ surfaces: Surface[]; things: Thing[]; notes: string[]; problems: string[] };
/** Adds the surfaces of a space built at `place`: the floor ends at it, tile of the room behind it goes, and what stands there is drawn (`draw`). `own`: things that were built with it. */
export function standIn(job: Job, stand: Stand, s: Standable, place: Place, built: Surface[], draw: boolean, own: Thing[] = []): MadeRoom {
  const notes: string[] = [], problems: string[] = [], f = (n: number) => formatLength(n, job.units), t = place.turnDeg * Math.PI / 180, back = backOf(s), floor = job.surfaces.find(x => x.id === stand.floor)!;
  const spot = (x: number, y: number): Vec3 => [place.x + x * Math.cos(t) - (y + back) * Math.sin(t), place.y + x * Math.sin(t) + (y + back) * Math.cos(t), place.z];
  const free = freeWalls(job, stand, s);
  let left = [poly(floor.outline)], taken = 0; const parts: ReturnType<typeof takes> = [...takes(s), ...free];
  for (const { x0, x1, deep, ring: shape } of parts) {
    const ring = (shape ?? ([[x0, 0], [x1, 0], [x1, -deep], [x0, -deep]] as Point[])).map(([x, y]) => under(floor, spot(x, y))), gone = area(left);
    // Beside a level hearth the front of the fireplace is counted once.
    const size = area(intersect(left, [poly(ring)])); if (size < ringArea(ring) * 0.98 - 100 && s.kind !== 'fireplace') { problems.push(`There is no room for it there: ${floor.name} does not reach ${f(deep)} out from the wall, or something stands there already.`); break; }
    left = subtract(left, [poly(ring)]); taken += gone - area(left);
  }
  left = left.filter(p => area([p]) > 100);
  if (!problems.length && !left.length) problems.push(`It would take up all of ${floor.name}.`);
  if (left.length > 1 || left[0]?.holes.length) problems.push(`It would cut ${floor.name} in two. Add the two parts of the floor by themselves.`);
  if (problems.length) return { surfaces: job.surfaces, things: job.things, notes, problems };

  let surfaces = job.surfaces;
  if (taken > 100) { const outline = exact(left[0].outer, floor.outline); surfaces = surfaces.map(x => x === floor ? { ...floor, outline, edges: kept(floor, outline) } : x);
    notes.push(`${floor.name} now ends at it: ${s.kind === 'backsplash' ? `no tile under the base cabinets, except ${f(inches(TOE_KICK))} under the toe kick${range(s) ? ', and tile under the range' : ''}. Our own starting value: change the outline of the floor when the tile goes in before the cabinets` : 'no tile under it'}.`); }
  // Tile of the room in the same plane gives way, down to the floor.
  const ids = [...job.surfaces, ...built].map(x => x.id);
  for (const wall of job.surfaces) {
    if (wall === floor || Math.abs(wall.place.tiltDeg - 90) > 0.5) continue;
    const over = built.flatMap(b => { const r = b.type === 'wall' || b.type === 'panel' ? samePlane(wall, b) : null; if (!r) return []; const x = bounds([r]); return [rect(x.x0, -wall.place.z + place.z, x.x1 - x.x0, x.y1 + wall.place.z - place.z)]; });
    const parts = subtract([poly(wall.outline)], over.map(poly)).map(p => p.outer).filter(r => ringArea(r) > 100).sort((a, b) => ringArea(b) - ringArea(a));
    if (!over.length || Math.abs(parts.reduce((n, r) => n + ringArea(r), 0) - ringArea(wall.outline)) < 100) continue;
    if (!parts.length) {
      if (job.layers.some(l => l.surface === wall.id)) problems.push(`It covers all of ${wall.name}, which is tiled already. Remove that surface first.`);
      surfaces = surfaces.filter(x => x.id !== wall.id); notes.push(`${wall.name} lies behind it and is gone.`); continue;
    }
    const made = parts.map((r, i): Surface => { const outline = exact(r, wall.outline); if (!i) return { ...wall, outline, edges: kept(wall, outline) }; const id = newId(`${wall.name}, part ${i + 1}`, ids); ids.push(id); return { ...wall, id, name: `${wall.name}, part ${i + 1}`, outline, openings: [], edges: [] }; });
    for (const x of made) problems.push(...surfaceProblems(x).map(p => `${x.name}: ${p}`));
    surfaces = surfaces.flatMap(x => x.id === wall.id ? made : [x]); notes.push(`${wall.name} now ends at it${parts.length > 1 ? `, in ${parts.length} parts` : ''}.`);
  }
  if (free.length) notes.push(`Its ${free.map(w => w.side).join(' and ')} wall stands out into the room, ${f(free[0].room)} from the corner. Leave it out if there is none, or only glass.`,
    `The floor of the room ends at the outer face of that wall, counted as ${f(stand.thick ?? FREE_WALL)} thick${stand.thick === undefined ? ' (2 x 4 studs with 1/2 in board on both sides, our own starting value)' : ''}.`);

  const things = [...job.things], put = (preset: Preset, name: string, x: number, size: [number, number, number], up = 0, y = 0) => {
    const { kind, color, finish } = PRESETS[preset], [px, py] = spot(x, y);
    things.push({ id: newId(name, things.map(o => o.id)), name, kind, at: { x: tidy(px), y: tidy(py), z: tidy(place.z + up) }, size: size.map(tidy) as [number, number, number], turnDeg: place.turnDeg, color, finish });
  };
  if (draw && s.kind === 'tub') put('tub', 'Bathtub', 0, [s.width, s.depth, s.rim]);
  if (draw && s.kind === 'backsplash' && s.counter > inches(20)) {
    const thick = inches(COUNTER.thick), high = s.counter - thick, r = range(s);
    cabinets(s).forEach(([a, b]) => { put('base-cabinets', 'Base cabinets', a, [b - a, inches(CABINET), high]); if (s.top === null) put('counter', 'Countertop', a, [b - a, inches(COUNTER.deep), thick], high); });
    if (r) put('range', 'Range', s.range!.across + (s.range!.width - r) / 2, [r, inches(26), s.counter]);
  }
  if (things.length > job.things.length) notes.push(`Drawn for the pictures, not on any list: ${things.slice(job.things.length).map(x => x.name.toLowerCase()).filter((n, i, all) => all.indexOf(n) === i).join(', ')}.`);
  if (!level(floor) && s.kind === 'block' && s.up <= 0) { const z = parts.flatMap(({ x0, x1, deep }) => [x0, x1].flatMap(x => [0, -deep].map(y => { const p = spot(x, y), [a, b] = under(floor, p); return toRoom(floor, [a, b])[2]; }))), fall = Math.max(...z) - Math.min(...z);
    if (fall > 3) notes.push(`${floor.name} falls ${f(fall)} under it. Its top is level, ${f(s.height)} above the lowest place and ${f(s.height - fall)} above the highest.`); }
  return { surfaces: [...surfaces, ...floor.outdoors ? built.map(b => ({ ...b, outdoors: true })) : built], things: withThings(things, own), notes, problems };
}

/** The place of a floor straight under or over a place in the room, in the directions of the floor. */
function under(s: Surface, p: Vec3): Point {
  if (level(s)) return onto(s, p);
  const o = toRoom(s, [0, 0]), a = toRoom(s, [1, 0]), b = toRoom(s, [0, 1]), [ax, ay, bx, by, x, y] = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], p[0] - o[0], p[1] - o[1]], d = ax * by - ay * bx;
  return [(x * by - y * bx) / d, (ax * y - ay * x) / d];
}

/** A place in the room in the directions of a surface, which lies in the same plane or near it. */
function onto(s: Surface, p: Vec3): Point {
  const o = toRoom(s, [0, 0]), at = (q: Vec3) => p.reduce((n, v, i) => n + (v - o[i]) * (q[i] - o[i]), 0);
  return [at(toRoom(s, [1, 0])), at(toRoom(s, [0, 1]))];
}
/** The outline of `other` in the directions of `s`, when they lie in one plane and are seen from the same side. */
function samePlane(s: Surface, other: Surface): Ring | null {
  const o = toRoom(s, [0, 0]), n = toRoom(s, [0, 0], 1), a = toRoom(other, [0, 0]), m = toRoom(other, [0, 0], 1), dot = (u: Vec3) => u.reduce((t, v, i) => t + v * (n[i] - o[i]), 0);
  if (dot([m[0] - a[0], m[1] - a[1], m[2] - a[2]]) < 0.999) return null;
  const points = other.outline.map(p => toRoom(other, p));
  return points.every(p => Math.abs(dot([p[0] - o[0], p[1] - o[1], p[2] - o[2]])) < 5) ? points.map(p => onto(s, p)) : null;
}
/** Clipper works in steps of a micron, so corners go back to the exact place they came from. */
const exact = (r: Ring, was: Ring): Ring => r.map(p => was.find(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01) ?? [tidy(p[0]), tidy(p[1])]);
/** What was settled along the sides of an outline, for the sides that are still there in whole or in part. */
function kept(s: Surface, outline: Ring): Edge[] {
  const turned = signedArea(s.outline) * signedArea(outline) < 0; if (turned) outline.reverse();
  const edges = [...s.edges.filter(e => e.opening !== null), ...outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length], mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const side = s.outline.findIndex((a, k) => { const b = s.outline[(k + 1) % s.outline.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const along = (mid[0] - a[0]) * u[0] + (mid[1] - a[1]) * u[1]; return Math.abs((mid[0] - a[0]) * u[1] - (mid[1] - a[1]) * u[0]) < 0.1 && along > 0 && along < long && (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1] > 0; });
    const e = s.edges.find(x => x.opening === null && x.side === side); return e ? [{ ...e, side: i }] : [];
  })];
  return keepDoors(s, { ...s, outline, edges });
}

/** Walls that stand between a tiled space and a floor of the room, and have no thickness on that floor: its tile would be cut to the face of the tile inside. Showers that were stood in a
 *  room before the app took off their side walls are drawn so, and so can be what was measured or drawn by hand. */
export type ThinWall = { wall: Surface; floor: Surface; /** Along the wall, and from its face away from it, in the directions of the floor. */ from: Point; to: Point; out: Point };
export function thinWalls(job: Job): ThinWall[] {
  return floorsToStandOn(job).filter(level).flatMap(floor => {
    const sides = sidesOf(floor).filter(x => !x.opening), z = floor.place.z;
    return job.surfaces.flatMap((wall): ThinWall[] => {
      if (wall.type !== 'wall' || Math.abs(wall.place.tiltDeg - 90) > 5) return [];
      const up = wall.outline.map(p => toRoom(wall, p)), high = up.map(p => p[2]); if (Math.min(...high) > z + 300 || Math.max(...high) < z + 1000) return [];
      // What the floor shows of it from above: a line. The room side of the wall looks at the shower, so the floor lies behind it.
      const o = onto(floor, toRoom(wall, [0, 0])), n = onto(floor, toRoom(wall, [0, 0], 1)), face: Point = [n[0] - o[0], n[1] - o[1]], foot = up.map(p => onto(floor, p));
      return sides.flatMap((x): ThinWall[] => {
        if (x.inward[0] * face[0] + x.inward[1] * face[1] > -0.99) return [];
        const u: Point = [(x.b[0] - x.a[0]) / x.length, (x.b[1] - x.a[1]) / x.length], along = (p: Point) => (p[0] - x.a[0]) * u[0] + (p[1] - x.a[1]) * u[1], away = (p: Point) => (p[0] - x.a[0]) * x.inward[0] + (p[1] - x.a[1]) * x.inward[1];
        if (foot.some(p => Math.abs(away(p)) > 12)) return [];
        const t = foot.map(along), from = Math.max(0, Math.min(...t)), to = Math.min(x.length, Math.max(...t)), at = (d: number): Point => [x.a[0] + u[0] * d, x.a[1] + u[1] * d];
        return to - from < 100 ? [] : [{ wall, floor, from: at(from), to: at(to), out: x.inward }];
      });
    });
  });
}
export const thinProblems = (job: Job, s: Surface): string[] => s.type !== 'floor' ? [] : thinWalls(job).filter(t => t.floor === s).map(t => `${t.wall.name} has no thickness here: this floor runs to the face of the tile inside, so its cuts along that wall come out too wide. Give the wall its thickness, under Setting.`);
/** Whether a side of an outline runs along a line, for at least most of it. */
const lies = (r: Ring, i: number, { from, to }: { from: Point; to: Point }): boolean => { const a = r[i], b = r[(i + 1) % r.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], mid = [(from[0] + to[0]) / 2 - a[0], (from[1] + to[1]) / 2 - a[1]], along = mid[0] * u[0] + mid[1] * u[1];
  return [from, to].every(p => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) < 1) && along > 0 && along < long; };
/** The floors end at the outer face of those walls. */
export function thicken(job: Job, thick = FREE_WALL): Job {
  if (!(thick > 0)) return job;
  return thinWalls(job).reduce((was, t) => { const sealed = !openSides(was, was.surfaces.find(s => s.id === t.floor.id)!).length, now = { ...was, surfaces: was.surfaces.map(s => {
    if (s.id !== t.floor.id) return s;
    const by = ([x, y]: Point): Point => [x + t.out[0] * thick, y + t.out[1] * thick], left = subtract([poly(s.outline)], [poly([t.from, t.to, by(t.to), by(t.from)])]).filter(p => area([p]) > 100);
    if (left.length !== 1 || left[0].holes.length) return s;
    // The side along the wall takes what was settled for it to its new place.
    const outline = exact(left[0].outer, s.outline), edges = kept(s, outline), moved = s.edges.find(e => e.opening === null && lies(s.outline, e.side, t)), side = outline.findIndex((_, i) => lies(outline, i, { from: by(t.from), to: by(t.to) }));
    return { ...s, outline, edges: moved && side >= 0 && !edges.some(e => e.opening === null && e.side === side) ? [...edges, { ...moved, side }] : edges };
  }) };
    // The end of the wall is new along the floor: where every joint had its sealant, so has this one.
    const floor = now.surfaces.find(s => s.id === t.floor.id)!, sealant = floor.edges.find(e => e.sealant)?.sealant ?? null; if (!sealed || !sealant) return now;
    return { ...now, surfaces: now.surfaces.map(s => s === floor ? { ...s, edges: openSides(now, floor).reduce((edges, x) => withEdge({ ...x, surface: { ...floor, edges } }, { sealant }), floor.edges) } : s) };
  }, job);
}
