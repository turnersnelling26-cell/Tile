// What is put along the sides of a surface, and where tile needs room to move.
import type { Job, MovementJoint, Surface } from './job.ts';
import { area, bounds, intersect, poly, subtract, type Point, type Poly } from './geometry.ts';
import type { SurfaceLayout } from './layout.ts';
import { beside, corners, edgeAt, LEFT_OVER, meetings, metBy, sameSide, sidesOf, standOff, withEdge, type Meeting, type Side } from './sides.ts';
import { isCeiling, movementArea, tileable, toRoom } from './surface.ts';
import { jointProblems } from './movement.ts';
import { longThrough } from './through.ts';
import { formatLength, tidy } from './units.ts';

const tiled = (job: Job, s: Surface) => job.layers.some(l => l.surface === s.id);
/** Doorways take up all of this side, so there is no wall along it. */
export const allDoors = (side: Side): boolean => !!side.surface.edges.length && (edgeAt(side).doors ?? []).reduce((n, d) => n + d.width, 0) > side.length - LEFT_OVER;
/** Whether tile needs room to move here: in every inside corner with another surface, tiled or not, and all round a floor, where a wall, curb or
 *  cabinet may stand even if it is not in the job. An edge the floor turns over, or runs on from, does not count. */
export function needsJoint(job: Job, side: Side, all: Meeting[]): boolean {
  if (standOff(job, side) === null) return false;
  const met = metBy(side, all);
  if (met.some(m => m.corner === 'inside' && m.length > LEFT_OVER) || onTub(job, side)) return true;
  return side.surface.type === 'floor' && !side.opening && !allDoors(side) && met.filter(m => m.corner !== 'inside').reduce((n, m) => n + m.length, 0) < side.length - LEFT_OVER;
}
/** mm: how far the tile may start over or under the rim of a tub and still end at it, the same inch as in `tubGap`; how far the tub may stand off the board of the wall; and how far over the tile one looks to see that it leads away from the tub. */
const AT_RIM = 26.4, OFF_WALL = 40, AWAY = 60;
/** Whether the tile of a wall ends at a tub that is drawn there: its foot on the rim, or the strip that runs down beside the apron. That joint moves most of all, because the tub sinks when it is filled. */
export function onTub(job: Job, side: Side): boolean {
  const s = side.surface; if (side.opening || Math.abs(s.place.tiltDeg - 90) > 10) return false;
  return job.things.some(t => {
    if (t.kind !== 'tub') return false;
    const turn = -t.turnDeg * Math.PI / 180, inTub = (p: Point) => { const [x, y, z] = toRoom(s, p), u = x - t.at.x, v = y - t.at.y, across = u * Math.cos(turn) - v * Math.sin(turn), out = u * Math.sin(turn) + v * Math.cos(turn); return across > -OFF_WALL && across < t.size[0] + OFF_WALL && out < OFF_WALL && out > -t.size[1] - OFF_WALL && z > t.at.z - 1 && z < t.at.z + t.size[2] + AT_RIM; };
    // Half of the side at least has to be beside it.
    let at = 0; for (let i = 0; i < 20; i++) { const k = (i + 0.5) / 20, p: Point = [side.a[0] + (side.b[0] - side.a[0]) * k, side.a[1] + (side.b[1] - side.a[1]) * k]; if (inTub(p) && !inTub([p[0] + side.inward[0] * AWAY, p[1] + side.inward[1] * AWAY])) at++; }
    return at >= 10;
  });
}
/** Sealant in a corner is chosen on one of the two sides, and counts for both. */
export function dealtWith(side: Side, all: Meeting[]): boolean {
  const done = (s: Side) => { const e = edgeAt(s); return e.sealant !== null || e.free; };
  return done(side) || metBy(side, all).filter(m => done(m.other) || m.corner !== 'inside').reduce((n, m) => n + m.length, 0) >= side.length - LEFT_OVER && metBy(side, all).some(m => done(m.other));
}
/** Sides that need a movement joint and have none. */
export const openSides = (job: Job, s: Surface, all = meetings(job)): Side[] => sidesOf(s).filter(x => needsJoint(job, x, all) && !dealtWith(x, all));

/** The grout a sealant goes with: that of the tile it is on, but where a wall stands on a floor that of the floor, where water and dirt show it first. That is our own choice. */
export function groutBeside(job: Job, side: Side, all: Meeting[]): string | null {
  const of = (s: Surface) => job.layers.find(l => l.surface === s.id && l.type === 'field')?.grout ?? job.layers.find(l => l.surface === s.id)?.grout ?? null, floor = side.surface.type === 'floor' ? null : metBy(side, all).find(m => m.corner === 'inside' && m.other.surface.type === 'floor' && !m.other.opening)?.other.surface;
  return (floor && of(floor)) || of(side.surface);
}
/** Puts a sealant at every side of the job that still needs one, once in each corner: on the tile that stops there, if that is decided. */
export function sealAll(job: Job, sealant: string, alike = false): Surface[] {
  let now = job;
  // With more than one color in the job, a new joint takes the one that goes with its grout already.
  const first = alike ? meetings(job) : [], by = new Map(!alike ? [] : job.surfaces.flatMap(s => sidesOf(s).flatMap(x => { const id = edgeAt(x).sealant, g = id && groutBeside(job, x, first); return id && g ? [[g, id] as const] : []; })));
  for (const stopping of [true, false]) for (const { id } of job.surfaces) for (const { opening, side } of sidesOf(job.surfaces.find(s => s.id === id)!)) {
    const surface = now.surfaces.find(s => s.id === id)!, all = meetings(now), here = sidesOf(surface).find(x => x.side === side && (x.opening?.id ?? null) === (opening?.id ?? null))!;
    if ((!stopping || edgeAt(here).against) && needsJoint(now, here, all) && !dealtWith(here, all)) now = { ...now, surfaces: now.surfaces.map(s => s === surface ? { ...s, edges: withEdge(here, { sealant: by.get(groutBeside(now, here, all) ?? '') ?? sealant }) } : s) };
  }
  return now.surfaces;
}

/** mm over the floor of its room: tile that starts higher than this stands on a counter, a sink or a ledge, and not on a floor that is not drawn. */
const ON_COUNTER = 500;
/** The foot of a tiled wall that stands on a counter gets this sealant where nobody has said how it ends: the counter is in no drawing, and that joint is the first one to crack when it is grouted. */
export function sealCounter(job: Job, sealant: string): { job: Job; on: string[] } {
  const all = meetings(job), low = Math.min(0, ...job.surfaces.map(s => s.place.z)), on: string[] = [];
  const surfaces = job.surfaces.map(s => { if (s.type !== 'wall' || Math.abs(s.place.tiltDeg - 90) > 10) return s; let now = s; for (const x of sidesOf(s)) { if (x.inward[1] < 0.9 || s.place.z + Math.min(x.a[1], x.b[1]) < low + ON_COUNTER || !undecidedEdge(job, x, all)) continue; now = { ...now, edges: withEdge({ ...x, surface: now }, { sealant }) }; if (!on.includes(s.name)) on.push(s.name); } return now; });
  return on.length ? { job: { ...job, surfaces }, on } : { job, on };
}

/** The gaps between the tile and a side, or the tile of the next surface where it stops there: length and width, and how deep each is
 *  to the back of the tile (mm). */
export function gapsAt(job: Job, side: Side, layout: SurfaceLayout): { length: number; width: number; depth: number }[] {
  // A transition stands in a doorway in place of the sealant.
  const own = edgeAt(side), shut = (own.doors ?? []).filter(d => d.profile);
  const stops = own.against ? corners(job).filter(c => sameSide(c.one, side)).sort((a, b) => a.from - b.from) : [], parts: [number, number, number][] = [];
  let done = 0;
  for (const c of stops) { if (c.from > done + 1) parts.push([done, c.from, 0]); parts.push([c.from, c.from + c.length, c.clear]); done = c.from + c.length; }
  if (side.length > done + 1) parts.push([done, side.length, 0]);
  for (const { from, width } of shut) parts.splice(0, parts.length, ...parts.flatMap(([a, b, c]): [number, number, number][] => from + width <= a || from >= b ? [[a, b, c]] : ([[a, from, c], [from + width, b, c]] as [number, number, number][]).filter(([p, q]) => q > p + 1)));
  return layout.layers.flatMap(({ layer, depth, grouted }) => parts.flatMap(([from, to, clear]) => {
    // Whether the tile starts right behind the gap: a thin line there, as far as it lies on this layer.
    const near = clear + layer.edgeJoint + 0.25, run = area(intersect([beside(side, near, near + 0.5, from, to)], grouted)) / 0.5;
    if (run < 1) return [];
    // The gap also turns the corner at each end, where tile further along the side is not behind it.
    return [{ length: run + 2 * near > to - from - 2 ? to - from : run, width: layer.edgeJoint, depth }];
  }));
}
/** Sealant for one side (cm³), filled to the back of the tile. */
export const sealantAt = (job: Job, side: Side, layout: SurfaceLayout): number => gapsAt(job, side, layout).reduce((n, g) => n + g.length * g.width * g.depth, 0) / 1000;
/** Sealant for the movement joints that run through the tile (cm³), by material. Null is one with none chosen. */
export function sealantThrough(s: Surface, layout: SurfaceLayout): { id: string | null; name: string; cm3: number }[] {
  const depth = Math.max(0, ...layout.layers.map(l => l.depth));
  return s.movementJoints.filter(j => !j.profile).map(j => ({ id: j.sealant, name: j.id, cm3: area(intersect(movementArea({ ...s, movementJoints: [j] }), tileable(s))) * depth / 1000 }));
}

/** The profiles in the movement joints: how long each piece runs through the tile (mm). */
export function profilesThrough(s: Surface, layout: SurfaceLayout): { id: string; runs: number[] }[] {
  const room = layout.layers.length ? tileable(s) : [];
  return s.movementJoints.flatMap(j => j.profile ? [{ id: j.profile, runs: intersect(movementArea({ ...s, movementJoints: [j] }), room).map(p => { const b = bounds([p.outer]); return j.runs === 'across' ? b.x1 - b.x0 : b.y1 - b.y0; }).filter(n => n > 1) }] : []);
}

/** The parts of the tile between movement joints that run further than the limit, as the longer side of each. */
export function longRuns(s: Surface, limit: number): number[] {
  return subtract([poly(s.outline)], movementArea(s)).map((p: Poly) => { const b = bounds([p.outer]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); }).filter(n => n > limit + 1);
}
export const spacingFor = (job: Job, s: Surface): number => s.wet || s.outdoors ? job.rules.jointSpacingExposed : job.rules.jointSpacing;

/** What is still open about movement on a surface, in words for the user. */
export function movementProblems(job: Job, s: Surface, layout: SurfaceLayout | null, all = meetings(job)): string[] {
  if (!tiled(job, s)) return [];
  const out: string[] = [], open = openSides(job, s, all), limit = spacingFor(job, s), long = longRuns(s, limit), len = (n: number) => formatLength(n, job.units);
  if (open.length) out.push(`No movement joint at: ${open.map(x => x.name.replace(/^Side/, 'side')).join('; ')}. Choose a sealant or mark the edge as free, under Setting.`);
  if (long.length) out.push(`Tile runs ${len(Math.max(...long))} without a movement joint. Your limit here is ${len(limit)}.`);
  // Tile that goes on into the next room is one length, unless a joint is in the way. Said on the floor it leads into, which takes the joint, and not twice where one of the floors is too long by itself.
  for (const { t, length } of longThrough(job, x => spacingFor(job, x))) if (t.b.id === s.id && !longRuns(t.a, spacingFor(job, t.a)).length && !long.length) out.push(`Tile runs ${len(length)} without a movement joint, from ${t.a.name} on through the doorway (${t.door.name}). Your limit here is ${len(limit)}. A joint in the doorway parts it.`);
  const none = s.movementJoints.filter(j => !j.sealant && !j.profile).length;
  if (none) out.push(`${none === 1 ? 'A movement joint has' : `${none} movement joints have`} no sealant chosen.`);
  out.push(...jointProblems(job, s));
  if (layout) for (const x of sidesOf(s)) if (edgeAt(x).sealant && gapsAt(job, x, layout).some(g => g.width < 0.01)) out.push(`${x.name}: sealant is chosen, but the edge gap there is 0, so there is no room for it.`);
  return out;
}

/** How many pieces of a given length to buy for these runs. A run longer than a piece is joined; other runs are cut from one piece each. */
export function stripsNeeded(runs: number[], piece: number, waste = 1): { pieces: number; joined: number } {
  let full = 0;
  const rest: number[] = [], left: number[] = [];
  for (const r of runs) { const n = Math.floor(r / piece + 1e-9); full += n; if (r - n * piece > 0.01) rest.push(r - n * piece); }
  for (const r of rest.sort((a, b) => b - a)) { const i = left.findIndex(l => l >= r - 1e-6); if (i < 0) left.push(piece - r); else left[i] -= r; }
  const total = runs.reduce((a, b) => a + b, 0);
  return { pieces: Math.max(full + left.length, Math.ceil(+(total * waste / piece).toFixed(6))), joined: runs.filter(r => r > piece + 0.01).length };
}

/** The middle of the grout joint nearest to a place, where a movement joint cuts no tile. Null when the pattern has no straight joint that way. */
export function groutLine(job: Job, s: Surface, runs: MovementJoint['runs'], near: number): { at: number; width: number } | null {
  let best: { at: number; width: number } | null = null;
  for (const l of job.layers) {
    if (l.surface !== s.id || l.type !== 'field' || !['grid', 'running-bond', 'random-bond'].includes(l.pattern.type) || l.rotationDeg % 90) continue;
    const turn = ((l.rotationDeg / 90) % 4 + 4) % 4, alongX = (runs === 'up') === (turn % 2 === 0), m = job.materials.find(x => x.id === l.material)!;
    if (alongX && (l.pattern.type === 'random-bond' || (l.pattern.type === 'running-bond' && l.pattern.offset % 1))) continue; // each row's joints are somewhere else
    // Which way the tile lies from its starting corner, along the axis the joint is measured on.
    const way = runs === 'up' ? turn === 0 || turn === 3 ? 1 : -1 : turn < 2 ? 1 : -1, step = m.size[alongX ? 0 : 1] + l.joint, first = l.origin[runs === 'up' ? 0 : 1] - way * l.joint / 2;
    const at = first + Math.round((near - first) / step) * step;
    if (!best || Math.abs(at - near) < Math.abs(best.at - near)) best = { at: tidy(at), width: Math.max(0.5, l.joint) };
  }
  return best;
}

/** An edge of the tile that meets nothing in the drawing, and of which nobody has said how it ends. Null when that is settled. */
export function undecidedEdge(job: Job, x: Side, all: Meeting[]): string | null {
  const own = edgeAt(x), [, up] = x.inward;
  if (x.opening || x.length < 25 || own.sealant || own.strips.length || own.free || own.against || own.laps !== null || allDoors(x) || !job.layers.some(l => l.surface === x.surface.id && l.type === 'field' && !l.region)) return null;
  if (metBy(x, all).reduce((t, m) => t + m.length, 0) > x.length / 2) return null;
  if (isCeiling(x.surface)) return 'not decided: how the ceiling tile ends here, with a joint or a profile';
  if (Math.abs(x.surface.place.tiltDeg) < 45) return 'not decided: how the floor ends here, with a joint, a profile or a threshold';
  return up < -0.9 ? 'not decided: sealant to the ceiling, or trim where the tile stops below it' : up > 0.9 ? 'not decided: what the tile stands on here, and the joint to it' : 'not decided: the tile ends here and its edge shows. Choose a trim or tile with a finished edge';
}
/** All of them, for the list of what is still open. */
export const undecidedEdges = (job: Job, list: { surface: Surface }[], all = meetings(job)): string[] => list.flatMap(({ surface: s }) => sidesOf(s).flatMap(x => { const why = undecidedEdge(job, x, all); return why ? [`${s.name}, ${x.name}: ${why}.`] : []; }));
