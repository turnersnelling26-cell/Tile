// Stands a space in a room that is in the job already: a tub at the end of a bathroom, a shower in its corner, cabinets with a backsplash along a wall
// of the kitchen. The user says which wall and how far along it; the place, the part of the floor that is then not tiled, and what is
// drawn below a backsplash or in front of a tub surround follow from that. Nothing remembers it afterwards, as with every space (`spaces.ts`).
import type { Place } from './build.ts';
import { area, bounds, intersect, poly, rect, ringArea, signedArea, subtract, type Point, type Ring } from './geometry.ts';
import { newId, type Edge, type Job, type Surface, type Thing } from './job.ts';
import type { Shower } from './shower.ts';
import type { Shape, WallName } from './spaces.ts';
import { surfaceProblems, toRoom, type Vec3 } from './surface.ts';
import { PRESETS, withThings, type Preset } from './things.ts';
import { formatLength, inches, tidy } from './units.ts';

/** `across` is from the left end of the wall, seen from inside the room, to the left end of the space; null puts a shower or tub in the left corner and anything else in the middle. */
export type Stand = { floor: string; wall: WallName; across: number | null };
export type Standable = Exclude<Shape, { kind: 'room' | 'steps' }> | ({ kind: 'shower' } & Shower);
export const STANDS: readonly string[] = ['shower', 'tub', 'backsplash', 'fireplace', 'block'];
export const canStand = (shape: { kind: string }): shape is Standable => STANDS.includes(shape.kind);

/** Usual kitchen sizes, our own starting values (in): base cabinets, and how far the floor tile runs under their toe kick. */
const CABINET = 24, TOE_KICK = 3, COUNTER = { deep: 25.5, thick: 1.25 }, RANGES = [48, 36, 30, 24];

/** Level floors of a room something can stand on. The pan of a shower and the hearth of a fireplace are none. */
export const floorsToStandOn = (job: Job): Surface[] => job.surfaces.filter(s => s.type === 'floor' && !s.wet && Math.abs(s.place.tiltDeg) < 0.01 && ringArea(s.outline) > 5e5);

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

/** How far the back of a space lies behind its own zero: a fireplace and a panel are measured from their front. */
const backOf = (s: Standable) => s.kind === 'fireplace' ? s.projection : s.kind === 'block' ? s.depth : 0;
const range = (s: Standable) => s.kind === 'backsplash' && s.range ? RANGES.map(inches).find(w => w <= s.range!.width + 1) ?? null : null;
/** What of the floor it takes up, across and from the wall into the room. */
function takes(s: Standable): { x0: number; x1: number; deep: number }[] {
  const all = (deep: number) => [{ x0: 0, x1: s.width, deep }];
  if (s.kind === 'tub') return all(s.depth);
  if (s.kind === 'shower') return all(s.depth + (s.curb?.width ?? 0));
  if (s.kind === 'block') return s.up > 0 ? [] : all(s.depth);
  if (s.kind === 'fireplace') { const h = s.hearth, x = h ? (s.width - h.width) / 2 : 0; return [...s.projection ? all(s.projection) : [], ...h ? [{ x0: x, x1: x + h.width, deep: s.projection + h.depth }] : []]; }
  return cabinets(s).map(([x0, x1]) => ({ x0, x1, deep: inches(CABINET - TOE_KICK) }));
}
/** Base cabinets run along the wall, up to the range on either side. */
function cabinets(s: Standable & { kind: 'backsplash' }): [number, number][] {
  const r = range(s), middle = s.range ? s.range.across + s.range.width / 2 : 0;
  return (r ? [[0, middle - r / 2], [middle + r / 2, s.width]] as [number, number][] : [[0, s.width]] as [number, number][]).filter(([a, b]) => b - a > 25);
}

/** Where the space goes, or why it cannot go there. */
export function placeIn(job: Job, stand: Stand, s: Standable): { place: Place; problem: null } | { place: null; problem: string } {
  const floor = floorsToStandOn(job).find(f => f.id === stand.floor), no = (problem: string) => ({ place: null, problem });
  if (!floor) return no(`There is no level, dry floor “${stand.floor}” to stand it on.`);
  const wall = wallOf(floor, stand.wall); if (!wall) return no(`${floor.name} has no straight ${stand.wall} side.`);
  const f = (n: number) => formatLength(n, job.units), across = stand.across ?? (s.kind === 'shower' || s.kind === 'tub' ? 0 : Math.max(0, (wall.length - s.width) / 2));
  if (s.width > wall.length + 1) return no(`The ${stand.wall} wall of ${floor.name} is ${f(wall.length)} long, and this is ${f(s.width)} wide.`);
  if (across < -0.01 || across + s.width > wall.length + 1) return no(`From ${f(across)} along, ${f(s.width)} runs past the end of the ${stand.wall} wall, which is ${f(wall.length)} long.`);
  const back = backOf(s), [x, y, z] = toRoom(floor, [wall.left[0] + wall.along[0] * across - wall.away[0] * back, wall.left[1] + wall.along[1] * across - wall.away[1] * back]);
  const turn = floor.place.turnDeg + Math.atan2(wall.along[1], wall.along[0]) * 180 / Math.PI;
  return { place: { x: tidy(x), y: tidy(y), z: tidy(z), turnDeg: tidy(((turn + 180) % 360 + 360) % 360 - 180) || 0 }, problem: null };
}

export type MadeRoom = { /** All surfaces of the job, with the new ones. */ surfaces: Surface[]; things: Thing[]; notes: string[]; problems: string[] };
/** Adds the surfaces of a space built at `place`: the floor ends at it, tile of the room behind it goes, and what stands there is drawn (`draw`). `own`: things that were built with it. */
export function standIn(job: Job, stand: Stand, s: Standable, place: Place, built: Surface[], draw: boolean, own: Thing[] = []): MadeRoom {
  const notes: string[] = [], problems: string[] = [], f = (n: number) => formatLength(n, job.units), t = place.turnDeg * Math.PI / 180, back = backOf(s), floor = job.surfaces.find(x => x.id === stand.floor)!;
  const spot = (x: number, y: number): Vec3 => [place.x + x * Math.cos(t) - (y + back) * Math.sin(t), place.y + x * Math.sin(t) + (y + back) * Math.cos(t), place.z];
  let left = [poly(floor.outline)], taken = 0;
  for (const { x0, x1, deep } of takes(s)) {
    const ring = ([[x0, 0], [x1, 0], [x1, -deep], [x0, -deep]] as Point[]).map(([x, y]) => onto(floor, spot(x, y))), gone = area(left);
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
  if (s.kind === 'tub' || s.kind === 'shower') {
    const wall = wallOf(floor, stand.wall)!, from = stand.across ?? 0, free = [...s.walls.left && from > 10 ? ['left'] : [], ...s.walls.right && wall.length - from - s.width > 10 ? ['right'] : []];
    if (free.length) notes.push(`Its ${free.join(' and ')} wall stands out into the room, ${f(free[0] === 'left' ? from : wall.length - from - s.width)} from the corner. Leave it out if there is none, or only glass.`);
  }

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
  return { surfaces: [...surfaces, ...built], things: withThings(things, own), notes, problems };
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
  return [...s.edges.filter(e => e.opening !== null), ...outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length], mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const side = s.outline.findIndex((a, k) => { const b = s.outline[(k + 1) % s.outline.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const along = (mid[0] - a[0]) * u[0] + (mid[1] - a[1]) * u[1]; return Math.abs((mid[0] - a[0]) * u[1] - (mid[1] - a[1]) * u[0]) < 0.1 && along > 0 && along < long && (q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1] > 0; });
    const e = s.edges.find(x => x.opening === null && x.side === side); return e ? [{ ...e, side: i }] : [];
  })];
}
