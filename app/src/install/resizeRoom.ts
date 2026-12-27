// What stands in a room when one of its walls moves (resize.ts). One rule for all of it: the opposite wall is the fixed one, and doorways, drain, machines, fixtures and outlets keep their
// distance from it. Only what stands or hangs at the wall that moves goes with it, together with what stands side by side with that. What cannot be decided so is named, with where it now is.
// Everything here is seen square to the room, as resize.ts turns it.
import { doorsOf } from '../core/doorways.ts';
import type { Job, Opening, Surface, Thing } from '../core/job.ts';
import { keepDoors, type Side } from '../core/sides.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { facesOut } from '../core/tearout.ts';
import { backOf, holeId } from '../core/things.ts';
import { formatLength, tidy } from '../core/units.ts';
import { grouped } from '../core/words.ts';
import type { Point } from '../core/geometry.ts';
import { isFoot } from '../core/wallBase.ts';
import { OUT, planeOf, type Box } from './tape.ts';

export type RoomSide = 'left' | 'right' | 'back' | 'front';
const OPPOSITE: Record<RoomSide, RoomSide> = { left: 'right', right: 'left', back: 'front', front: 'back' };
/** mm, our own choices: things this near each other stand side by side; what is this near a wall is at it, and what has its back to it may stand off it a little more, for hoses and pipes. */
const BESIDE = 155, AT = 80, BACKED = 155;
const APART = 5;

/** A dry room: a level floor and walls, nothing built up from it. Showers, tubs, hearths and steps are none. */
export const isRoom = (own: Surface[]): boolean => own.some(s => s.type === 'floor') && own.every(s => !s.wet && (s.type === 'wall' || s.type === 'floor' && Math.abs(s.place.tiltDeg) < 5));
/** Walls that are nothing but the face of a tile base, so their height is that of the base. */
export const onlyBase = (job: Job, own: Surface[]): boolean => { const walls = own.filter(s => s.type === 'wall'); return walls.length > 0 && walls.every(s => { const on = job.layers.filter(l => l.surface === s.id); return on.length > 0 && on.every(isFoot); }); };

const spot = (x: Side, d: number): Vec3 => toRoom(x.surface, [x.a[0] + (x.b[0] - x.a[0]) * d / x.length, x.a[1] + (x.b[1] - x.a[1]) * d / x.length]);
/** Doorways stay where they are in the room when their floor gets another outline, and go along on a side that moves. `lost` names those that no longer fit on their side. */
export function doorwaysKept(was: Job, next: Job): { job: Job; lost: { door: string; floor: Surface }[] } {
  const old = new Map(was.surfaces.map(s => [s.id, s])), lost: { door: string; floor: Surface }[] = [];
  const surfaces = next.surfaces.map(s => {
    const o = old.get(s.id); if (!o || o === s || o.outline === s.outline) return s; const doors = doorsOf(o); if (!doors.length) return s;
    const now = { ...s, edges: keepDoors(o, s) }, there = doorsOf(now);
    for (const { side, door } of doors) {
      if (door.from + door.width > side.length + 1) continue; // it did not fit before
      const x = there.find(y => y.door.id === door.id), end = (y: Side, d: { from: number; width: number }) => [spot(y, d.from), spot(y, d.from + d.width)], a = end(side, door), b = x && end(x.side, x.door);
      // Along its side it has not moved, or the whole side has with it.
      const along = side.length ? [0, 1].map(i => (spot(side, side.length)[i] - spot(side, 0)[i]) / side.length) : [0, 0], slid = b ? Math.max(...a.map((p, i) => Math.abs((b[i][0] - p[0]) * along[0] + (b[i][1] - p[1]) * along[1]))) : Infinity;
      if (!x || slid > 1 || x.door.from + x.door.width > x.side.length + 1) lost.push({ door: door.name, floor: s });
    }
    return now;
  });
  return { job: { ...next, surfaces }, lost };
}

type Print = { lo: Vec3; hi: Vec3 };
function print(t: Thing): Print {
  const back = backOf(t), p = [0, t.size[0]].flatMap(x => [0, t.size[1]].map(out => toRoom(back, [x, 0], out)));
  return { lo: [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), t.at.z], hi: [Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1])), t.at.z + t.size[2]] };
}
const between = (a: Print, b: Print, i: 0 | 1 | 2) => Math.max(a.lo[i], b.lo[i]) - Math.min(a.hi[i], b.hi[i]);
/** Side by side, or one over the other: not merely corner to corner. */
const beside = (a: Print, b: Print) => { const x = between(a, b, 0), y = between(a, b, 1); return x <= BESIDE && y <= BESIDE && Math.min(x, y) < 0; };
const into = (a: Print, b: Print) => Math.min(...([0, 1, 2] as const).map(i => -between(a, b, i)));
/** Baseboard and the like: it runs along a wall and gets longer with it. */
const isRun = (t: Thing) => t.kind === 'box' && t.size[1] <= 30 && t.size[2] <= 250 && t.size[0] > 300;

/** The room after `next` has its wall `side` moved out by `by` (mm; in when below 0): things that belong together are together again. Says what stayed and what went. */
export function roomKept(was: Job, next: Job, box: Box, side: RoomSide, by: number): { job: Job; notes: string[] } {
  const [axis, sign] = OUT[side], other = axis === 0 ? 1 : 0, shift = by * sign, plane = planeOf(box, side), fixed = planeOf(box, OPPOSITE[side]), len = (n: number) => formatLength(n, was.units), notes: string[] = [];
  const ways = axis === 0 ? [[box.at.x, box.at.x + box.width], [box.at.y - box.depth, box.at.y]] : [[box.at.y - box.depth, box.at.y], [box.at.x, box.at.x + box.width]];
  const prints = was.things.map(print), off = (p: Print) => sign > 0 ? plane - p.hi[axis] : p.lo[axis] - plane, far = (p: Print) => sign > 0 ? p.lo[axis] - fixed : fixed - p.hi[axis];
  // A shower or tub that stands in the room is a space of its own: it stays, with all that is in it.
  const mine = new Set(box.surfaces), spaces = grouped(was.surfaces).flatMap(g => { const own = g.items.map(x => x.item); if (!g.title || own.some(s => mine.has(s.id)) || !own.some(s => s.wet)) return []; const q = own.flatMap(s => s.outline.map(p => toRoom(s, p))), ends = (f: (...n: number[]) => number) => [0, 1, 2].map(i => f(...q.map(p => p[i]))) as Vec3; return [{ name: g.title, lo: ends(Math.min), hi: ends(Math.max) }]; });
  const theirs = (p: Print) => spaces.some(x => [0, 1].every(i => { const c = (p.lo[i] + p.hi[i]) / 2; return c > x.lo[i] - 20 && c < x.hi[i] + 20; }));
  const inside = (p: Print) => [axis, other].every((i, k) => { const c = (p.lo[i] + p.hi[i]) / 2; return c > ways[k][0] - AT && c < ways[k][1] + AT; });
  const facing = was.things.map(t => facesOut(backOf(t))[axis] * sign), all = was.things.map((_, i) => i).filter(i => inside(prints[i]) && !theirs(prints[i])), runs = new Set(all.filter(i => isRun(was.things[i]))), free = all.filter(i => !runs.has(i));
  // A door in a side wall belongs to its doorway, which stays.
  const doorHere = (i: number) => was.things[i].kind === 'door' && Math.abs(facing[i]) < 0.5, movable = free.filter(i => !doorHere(i));
  const went = new Set(movable.filter(i => next.things[i] !== was.things[i] || facing[i] < -0.99 && off(prints[i]) > -AT && off(prints[i]) <= BACKED));
  const holds = (i: number) => !went.has(i) && (far(prints[i]) <= AT || facing[i] > 0.99 && far(prints[i]) <= BACKED), left = new Set(movable), torn: [number, number][] = [];
  while (left.size) {
    const row = [left.values().next().value!]; left.delete(row[0]);
    for (let k = 0; k < row.length; k++) for (const j of [...left]) if (beside(prints[row[k]], prints[j])) { row.push(j); left.delete(j); }
    if (!row.some(i => went.has(i)) || row.every(i => went.has(i))) continue;
    if (!row.some(holds)) { for (const i of row) went.add(i); continue; }
    for (const i of row) if (went.has(i)) for (const j of row) if (!went.has(j) && beside(prints[i], prints[j])) torn.push([i, j]);
  }
  const things = next.things.map((t, i): Thing => {
    const o = was.things[i]; if (!all.includes(i)) return theirs(prints[i]) ? o : t;
    if (runs.has(i)) {
      const p = prints[i]; if (Math.abs(facing[i]) > 0.5 || off(p) > AT || o.size[0] + by < 75) return t;
      const from = o.at[axis === 0 ? 'x' : 'y'], start = Math.abs(from - (sign > 0 ? p.hi[axis] : p.lo[axis])) < 1; return { ...o, size: [tidy(o.size[0] + by), o.size[1], o.size[2]], at: start ? { ...o.at, [axis === 0 ? 'x' : 'y']: tidy(from + shift) } : o.at };
    }
    return went.has(i) ? { ...o, at: { ...o.at, [axis === 0 ? 'x' : 'y']: tidy(o.at[axis === 0 ? 'x' : 'y'] + shift) } } : o;
  });
  // The hole that was cut for a thing goes where the thing goes.
  const holes = new Set([...went].map(i => holeId(was.things[i]))), old = new Map(was.surfaces.map(s => [s.id, s])), surfaces = next.surfaces.map(s => {
    if (!s.openings.some(o => holes.has(o.id))) return s; const o = toRoom(s, [0, 0]), u = toRoom(s, [1, 0])[axis] - o[axis], v = toRoom(s, [0, 1])[axis] - o[axis];
    return { ...s, openings: s.openings.map((x): Opening => { const a = holes.has(x.id) && old.get(s.id)?.openings.find(y => y.id === x.id); if (!a) return x; const more = shift - (toRoom(s, x.outline[0])[axis] - toRoom(old.get(s.id)!, a.outline[0])[axis]); return Math.abs(more * u) + Math.abs(more * v) < 0.01 ? x : { ...x, outline: x.outline.map((p): Point => [tidy(p[0] + u * more), tidy(p[1] + v * more)]) }; }) };
  });
  const job: Job = { ...next, things, surfaces }, now = things.map(print), at = (n: number) => len(Math.max(0, (n - fixed) * sign)), name = (i: number) => was.things[i].name, own = mine;
  const doors = job.surfaces.flatMap(s => s.type === 'floor' && own.has(s.id) ? doorsOf(s) : []).map(({ side: x, door }) => { const a = spot(x, door.from), b = spot(x, door.from + door.width); return { name: door.name, lo: [0, 1].map(i => Math.min(a[i], b[i])), hi: [0, 1].map(i => Math.max(a[i], b[i])), runs: (Math.abs(a[axis] - b[axis]) > 1 ? axis : other) as 0 | 1 }; });
  // What stays, with its distance from the wall that stays: doorways and holes along the side walls, drains by their middle, things.
  const nearest = (lo: number, hi: number) => at(sign > 0 ? lo : hi), cut = job.surfaces.flatMap(s => own.has(s.id) ? s.openings.filter(o => o.type !== 'door' && !o.id.startsWith('for-')).flatMap(o => { const v = o.outline.map(p => toRoom(s, p)[axis]), lo = Math.min(...v), hi = Math.max(...v); return hi - lo < 1 ? [] : [`${o.name} ${o.type === 'drain' ? `${at((lo + hi) / 2)} to its middle` : nearest(lo, hi)}`]; }) : []);
  const stay = [...new Set([...doors.filter(d => d.runs === axis).map(d => `${d.name} ${nearest(d.lo[axis], d.hi[axis])}`), ...cut, ...movable.filter(i => !went.has(i)).map(i => `${name(i)} ${nearest(now[i].lo[axis], now[i].hi[axis])}`)])], gone = [...new Set([...went].map(name))];
  notes.push(`The ${side} side moved ${by > 0 ? 'out' : 'in'} by ${len(Math.abs(by))}, and the ${OPPOSITE[side]} side stayed.${gone.length ? ` With the ${side} side went what stands there: ${gone.join(', ')}.` : ''}${stay.length ? ` ${gone.length ? 'The rest keeps' : 'All of it keeps'} its distance from the ${OPPOSITE[side]} side: ${stay.slice(0, 10).join(', ')}${stay.length > 10 ? ` and ${stay.length - 10} more` : ''}.` : ''}`);
  const where = (i: number) => `${name(i)} is ${nearest(now[i].lo[axis], now[i].hi[axis])} from the ${OPPOSITE[side]} side`, said = new Set<string>(), pair = (i: number, j: number) => [i, j].sort((a, b) => a - b).join();
  for (const [i, j] of torn) { said.add(pair(i, j)); const gap = between(now[i], now[j], axis); notes.push(`NOT DECIDED: ${name(i)} and ${name(j)} stood side by side in a row that reaches both the ${side} and the ${OPPOSITE[side]} side. ${name(i)} went with the ${side} side and ${name(j)} stayed; ${gap < -APART ? `they now stand ${len(-gap)} into each other` : `${len(Math.max(0, gap))} are now open between them`}. ${where(i)}, ${where(j)}: move one of them.`); }
  for (const i of free) for (const j of free) if (went.has(i) && !went.has(j) && !said.has(pair(i, j)) && into(now[i], now[j]) > APART && into(prints[i], prints[j]) <= APART) notes.push(`${name(i)} now stands in the place of ${name(j)}. ${where(i)}, ${where(j)}: move one of them.`);
  for (const i of free) if (!went.has(i)) {
    const gap = off(prints[i]) + by, before = off(prints[i]);
    if (gap < -APART && before >= -APART) notes.push(`${name(i)} stayed, and now reaches ${len(-gap)} past the ${side} side. ${where(i)}: move it, or make it smaller.`);
    else if (before > -AT && before <= AT && gap > before + APART && !doorHere(i)) notes.push(`NOT DECIDED: ${name(i)} reached the ${side} side and kept its size, so it now ends ${len(gap)} short of it.`);
  }
  for (const x of spaces) if (inside(x) && Math.abs(off(x)) <= AT) notes.push(`NOT DECIDED: ${x.name} stands at the ${side} side and stayed as it is, so ${by > 0 ? `${len(off(x) + by)} are now open between it and that side` : `it now reaches ${len(-off(x) - by)} past it`}. Give it another size with resize_space, or move the other side of the room.`);
  const blocks = (p: Print, d: { lo: number[]; hi: number[]; runs: 0 | 1 }) => { const o = d.runs === 0 ? 1 : 0; return Math.min(p.hi[d.runs], d.hi[d.runs]) - Math.max(p.lo[d.runs], d.lo[d.runs]) > 25 && Math.max(p.lo[o] - d.hi[o], d.lo[o] - p.hi[o]) < 300; }, doorsWere = was.surfaces.flatMap(s => s.type === 'floor' && own.has(s.id) ? doorsOf(s) : []).map(({ side: x, door }) => { const a = spot(x, door.from), b = spot(x, door.from + door.width); return { lo: [0, 1].map(i => Math.min(a[i], b[i])), hi: [0, 1].map(i => Math.max(a[i], b[i])), runs: (Math.abs(a[axis] - b[axis]) > 1 ? axis : other) as 0 | 1 }; });
  for (const [k, d] of doors.entries()) for (const i of free) if (!['door', 'mat', 'pendant'].includes(was.things[i].kind) && blocks(now[i], d) && !(doorsWere[k] && blocks(prints[i], doorsWere[k]))) notes.push(`${name(i)} now stands in front of ${d.name}. ${where(i)}: move it.`);
  return { job, notes };
}
