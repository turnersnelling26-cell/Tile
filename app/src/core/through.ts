// Tile that runs on from room to room. Floors of one level that lie on both sides of a doorway said to have “the same tile runs on” are one floor to a setter: the rows of one go on in the next,
// the tile lies in the doorway too, under the wall, and the length without a movement joint is counted through the opening.
import { followPrints } from './prints.ts';
import { doorsOf, putDoor, type DoorIn } from './doorways.ts';
import { bounds, intersect, poly, signedArea, type Point, type Poly, type Ring } from './geometry.ts';
import type { Doorway, FieldLayer, Job, MovementJoint, Surface } from './job.ts';
import { baysOf, jointsAlong, leadOf } from './movement.ts';
import { onNewFace } from './onFace.ts';
import { evenOffset } from './patterns.ts';
import { repeatOf } from './rows.ts';
import { reshape, sidesOf } from './sides.ts';
import { findSurface } from './surface.ts';
import { formatLength, inches, tidy } from './units.ts';

/** mm: floors on two sides of a wall no thicker than this belong to the same doorway, 12 in. Our own choice. */
const WALL = inches(12);
/** mm: rows closer than this are taken to meet, as round the corners of a room (courses.ts). Our own choice. */
const MEET = 1;
/** mm: a doorway is shared where both floors have at least this much of it, about 4 in. Our own choice. */
const SHARED = 100;

const level = (s: Surface) => s.type === 'floor' && Math.abs(s.place.tiltDeg) < 0.01;
const turned = (s: Surface, [u, v]: Point): Point => { const a = s.place.turnDeg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a); return [u * c - v * n, u * n + v * c]; };
const out = (s: Surface, p: Point): Point => { const [x, y] = turned(s, p); return [x + s.place.x, y + s.place.y]; };
const back = (s: Surface, [x, y]: Point): Point => { const a = -s.place.turnDeg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), [u, v] = [x - s.place.x, y - s.place.y]; return [u * c - v * n, u * n + v * c]; };
const dot = (p: Point, q: Point) => p[0] * q[0] + p[1] * q[1];

/** One way through: from floor `a` into floor `b`. */
export type Through = { a: Surface; b: Surface; door: Doorway; /** Both ends of what they share, on the side of `a`, seen from above. */ from: Point; to: Point; /** Straight out of `a`, length 1. */ way: Point; /** Between the two floors: the thickness of the wall, or 0 (mm). */ gap: number };
/** The doorways through which the tile goes on into another floor of the job, each once from both of its floors. */
export function throughs(job: Job): Through[] {
  const floors = job.surfaces.filter(level), found: Through[] = [];
  for (const a of floors) for (const { side, door } of doorsOf(a)) if (door.next === 'tile') {
    const u: Point = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length], at = (d: number): Point => out(a, [side.a[0] + u[0] * d, side.a[1] + u[1] * d]), p = at(door.from), way = turned(a, [-side.inward[0], -side.inward[1]]), along = turned(a, u);
    let best: (Through & { width: number }) | null = null;
    for (const b of floors) if (b !== a && Math.abs(a.place.z - b.place.z) < 1) for (const y of sidesOf(b)) {
      if (y.opening || dot(turned(b, y.inward), way) < 0.9999) continue;
      const ends = [out(b, y.a), out(b, y.b)], gap = dot([ends[0][0] - p[0], ends[0][1] - p[1]], way); if (gap < -1 || gap > WALL + 1) continue;
      const on = (r: Point) => dot([r[0] - p[0], r[1] - p[1]], along); let [lo, hi] = [Math.max(0, Math.min(...ends.map(on))), Math.min(door.width, Math.max(...ends.map(on)))];
      // Where the other floor has the doorway too, it is as wide as both say.
      const there = doorsOf(b).filter(x => x.side.side === y.side).map(x => { const s = [x.door.from, x.door.from + x.door.width].map(d => on(out(b, [y.a[0] + (y.b[0] - y.a[0]) * d / y.length, y.a[1] + (y.b[1] - y.a[1]) * d / y.length]))); return { next: x.door.next, lo: Math.min(...s), hi: Math.max(...s) }; }).filter(x => Math.min(hi, x.hi) - Math.max(lo, x.lo) >= SHARED);
      if (there.length && !there.some(x => x.next === 'tile' || x.next === 'unknown')) continue;
      const same = there.find(x => x.next === 'tile'); if (same) { lo = Math.max(lo, same.lo); hi = Math.min(hi, same.hi); }
      if (hi - lo < SHARED || best && best.width >= hi - lo) continue;
      best = { a, b, door, from: [p[0] + along[0] * lo, p[1] + along[1] * lo], to: [p[0] + along[0] * hi, p[1] + along[1] * hi], way, gap: Math.max(0, gap), width: hi - lo };
    }
    if (best) { const { width: _, ...t } = best; found.push(t); }
  }
  // A doorway that only one of the two floors names is there for the other as well.
  const mid = (t: Through): Point => [(t.from[0] + t.to[0]) / 2, (t.from[1] + t.to[1]) / 2];
  for (const t of [...found]) if (!found.some(x => x.a === t.b && x.b === t.a && Math.hypot(mid(x)[0] - mid(t)[0], mid(x)[1] - mid(t)[1]) < t.gap + SHARED)) { const over = (p: Point): Point => [p[0] + t.way[0] * t.gap, p[1] + t.way[1] * t.gap]; found.push({ ...t, a: t.b, b: t.a, from: over(t.to), to: over(t.from), way: [-t.way[0], -t.way[1]] }); }
  return found;
}
/** Doorways said to lead to tile that goes on, behind which no floor of the job lies. */
export const nowhere = (job: Job, ways = throughs(job)): { floor: Surface; door: Doorway }[] => job.surfaces.filter(level).flatMap(s => doorsOf(s).filter(x => x.door.next === 'tile' && !ways.some(t => t.a === s && t.door.id === x.door.id)).map(x => ({ floor: s, door: x.door })));

const mod = (n: number, by: number) => ((n % by) + by) % by, spin = (job: Job, l: FieldLayer) => mod(l.rotationDeg + findSurface(job, l.surface).place.turnDeg + 0.001, 360) - 0.001;
/** Whether the tile of two floors is laid alike, so that its rows can run on: the same tile, pattern and joint, in the same direction of the house. */
const alike = (job: Job, l: FieldLayer, m: FieldLayer) => !l.region && !m.region && l.material === m.material && Math.abs(l.joint - m.joint) < 0.01 && JSON.stringify(l.pattern) === JSON.stringify(m.pattern) && Math.abs(spin(job, l) - spin(job, m)) < 0.01;
/** How far the movement joints have moved the tile apart at a place on a floor. */
const apart = (job: Job, l: FieldLayer, p: Point): Point => { const bays = baysOf(job, l); return bays ? [bays[0].find(b => p[0] <= b.to)?.by ?? 0, bays[1].find(b => p[1] <= b.to)?.by ?? 0] : [0, 0]; };
/** Where the tile of the next floor has to start to go on from this one, near the middle of that floor. */
function startIn(job: Job, l: FieldLayer, m: FieldLayer, t: Through): Point {
  const a = findSurface(job, l.surface), b = findSurface(job, m.surface), mid: Point = [(t.from[0] + t.to[0]) / 2, (t.from[1] + t.to[1]) / 2], here = apart(job, l, back(a, mid)), [x, y] = back(b, out(a, [l.origin[0] + here[0], l.origin[1] + here[1]]));
  const there = apart(job, m, back(b, [mid[0] + t.way[0] * t.gap, mid[1] + t.way[1] * t.gap])), o: Point = [x - there[0], y - there[1]], r = repeatOf(job, m); if (!r || !r.even[0] || !r.even[1]) return [tidy(o[0]), tidy(o[1])];
  // The same rows begin again after so many: the start mark is put into the room itself.
  const off = m.pattern.type === 'running-bond' ? evenOffset(m.pattern.offset) : 0, period = [1, 2, 3, 4, 5, 6, 8, 10].find(n => Math.abs(n * off - Math.round(n * off)) < 1e-9); if (!period) return [tidy(o[0]), tidy(o[1])];
  const c = bounds([b.outline]), goal: Point = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2], cross = mod(Math.round(m.rotationDeg / 90), 2) ? 0 : 1;
  for (const axis of [0, 1] as const) { const step = r.step[axis] * (axis === cross ? period : 1); o[axis] += Math.round((goal[axis] - o[axis]) / step) * step; }
  return [tidy(o[0]), tidy(o[1])];
}
/** How far the rows of the next floor are from going on: across and along them (mm), 0 and 0 where they meet. Null for patterns without straight rows. */
function missedBy(job: Job, l: FieldLayer, m: FieldLayer, t: Through): Point | null {
  const r = repeatOf(job, m); if (!r) return null;
  const to = startIn(job, l, m, t), d: Point = [m.origin[0] - to[0], m.origin[1] - to[1]], along = mod(Math.round(m.rotationDeg / 90), 2) as 0 | 1, cross = (1 - along) as 0 | 1, near = (n: number, by: number) => { const v = mod(n, by); return v > by / 2 ? v - by : v; };
  const side = near(d[cross], r.step[cross]), rows = Math.round((d[cross] - side) / r.step[cross]), off = m.pattern.type === 'running-bond' ? evenOffset(m.pattern.offset) * (along ? -1 : 1) : 0;
  return [side, r.even[along] ? near(d[along] - rows * off * r.step[along], r.step[along]) : 0];
}

/** The floors whose tile belongs to that of this one, through one doorway after the other, itself first. */
export function floorsWith(job: Job, id: string, ways = throughs(job)): FieldLayer[] {
  const start = job.layers.find((l): l is FieldLayer => l.id === id && l.type === 'field'); if (!start || start.region || leadOf(job, findSurface(job, start.surface)) !== start) return start ? [start] : [];
  const group = [start];
  for (const l of group) for (const t of ways) if (t.a.id === l.surface) { const m = leadOf(job, t.b); if (m && !group.some(x => x.surface === m.surface) && alike(job, l, m)) group.push(m); }
  return group;
}
/** The job with the tile of these floors running on from that of one of them. Where a floor has movement joints of its own, `settle` has to follow. */
export function runThrough(job: Job, id: string, ways = throughs(job)): Job {
  let next = job; const done = new Set([id]), of = (l: string) => next.layers.find(x => x.id === l) as FieldLayer;
  for (const from of done) for (const t of ways) if (t.a.id === of(from)?.surface) {
    const m = leadOf(next, findSurface(next, t.b.id)); if (!m || done.has(m.id) || !alike(next, of(from), m)) continue;
    done.add(m.id); const off = missedBy(next, of(from), m, t);
    if (!off || Math.hypot(...off) > 0.01) { const origin = startIn(next, of(from), m, t); next = { ...next, layers: next.layers.map(x => x === m ? { ...m, origin } : x) }; }
  }
  return next;
}
/** The largest floor of the job that tile runs on from, for each group of rooms with one tile. */
export function leads(job: Job, ways = throughs(job)): string[] {
  const size = (l: FieldLayer) => Math.abs(signedArea(findSurface(job, l.surface).outline)), done = new Set<string>(), list: string[] = [];
  for (const s of job.surfaces) { const l = leadOf(job, s); if (!l || done.has(l.id) || !ways.some(t => t.a.id === s.id)) continue; const own = floorsWith(job, l.id, ways); own.forEach(x => done.add(x.id)); if (own.length > 1) list.push(own.reduce((x, y) => size(y) > size(x) ? y : x).id); }
  return list;
}
/** Rows that do not go on through a doorway, in words for the user. Said once, on the floor that comes later. */
export function throughProblems(job: Job, s: Surface, ways = throughs(job)): string[] {
  const m = leadOf(job, s); if (!m) return [];
  return ways.filter(t => t.b.id === s.id && job.surfaces.findIndex(x => x.id === t.a.id) < job.surfaces.findIndex(x => x.id === s.id)).flatMap(t => {
    const l = leadOf(job, t.a), off = l && alike(job, l, m) ? missedBy(job, l, m, t) : null, len = (n: number) => formatLength(Math.abs(n), job.units); if (!off || Math.abs(off[0]) <= MEET && Math.abs(off[1]) <= MEET) return [];
    return [`${m.name}: its rows do not run on from ${t.a.name} through the doorway (${t.door.name}). They are ${[Math.abs(off[0]) > MEET && `${len(off[0])} beside each other`, Math.abs(off[1]) > MEET && `${len(off[1])} further along`].filter(Boolean).join(' and ')}. Moving the tile of either floor brings both together.`];
  });
}

// ---- One tile on two floors ----
/** The doorways out of a floor with no wall between, behind which its tile goes on row by row: to a setter there is no edge there, and no joint. */
export function onward(job: Job, s: Surface, ways = throughs(job)): { t: Through; l: FieldLayer; m: FieldLayer }[] {
  const l = leadOf(job, s); if (!l || l.region) return [];
  return ways.flatMap(t => {
    const m = t.a.id === s.id && t.gap <= 1 ? leadOf(job, t.b) : undefined; if (!m || !alike(job, l, m)) return [];
    const to = startIn(job, l, m, t), off = missedBy(job, l, m, t) ?? [m.origin[0] - to[0], m.origin[1] - to[1]]; return Math.abs(off[0]) <= MEET && Math.abs(off[1]) <= MEET ? [{ t, l, m }] : [];
  });
}
/** The strips along the line between two floors in a doorway, where the tile of a layer does not keep its edge gap because it goes on. */
export function openStrips(job: Job, s: Surface, layer: FieldLayer): Poly[] {
  if (!level(s) || job.surfaces.length < 2 || leadOf(job, s) !== layer) return [];
  return onward(job, s).flatMap(({ t }) => {
    const [p, q] = [back(s, t.from), back(s, t.to)], long = Math.hypot(q[0] - p[0], q[1] - p[1]), e = layer.edgeJoint, u: Point = [(q[0] - p[0]) / long, (q[1] - p[1]) / long], o = back(s, [t.from[0] - t.way[0], t.from[1] - t.way[1]]), n: Point = [o[0] - p[0], o[1] - p[1]];
    if (long < 2 * e + 1 || e <= 0) return [];
    const at = (d: number, deep: number): Point => [p[0] + u[0] * d + n[0] * deep, p[1] + u[1] * d + n[1] * deep], ring = [at(e, 0), at(long - e, 0), at(long - e, e + 0.5), at(e, e + 0.5)]; return [poly(signedArea(ring) > 0 ? ring : ring.reverse())];
  });
}
/** Places of the house on a floor, and places of one floor on another. */
export const onFloor = (s: Surface, r: Ring): Ring => r.map(p => back(s, p));
export const seenFrom = (from: Surface, to: Surface, r: Ring): Ring => r.map(p => back(to, out(from, p)));

// ---- How far tile runs through doorways ----
/** How far it is from a place straight on over a floor to a movement joint or the end of the tile, and on through the next doorway (mm). */
function ahead(job: Job, s: Surface, p: Point, way: Point, ways: Through[], seen: Set<string>): number {
  seen.add(s.id);
  const o = back(s, p), q = back(s, [p[0] + way[0], p[1] + way[1]]), d: Point = [q[0] - o[0], q[1] - o[1]], hits = s.outline.flatMap((a, i) => {
    const b = s.outline[(i + 1) % s.outline.length], e: Point = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-9 * Math.hypot(...e)) return [];
    const t = ((a[0] - o[0]) * e[1] - (a[1] - o[1]) * e[0]) / den, u = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / den; return t > 1 && u >= 0 && u <= 1 ? [t] : [];
  }), end = Math.min(...hits), stop = Math.min(...s.movementJoints.flatMap(j => { const axis = j.runs === 'up' ? 0 : 1; if (Math.abs(d[axis]) < 0.01) return []; const t = (j.at - o[axis]) / d[axis]; return t > -j.width ? [Math.max(0, t - j.width / 2)] : []; }));
  if (stop < end || !Number.isFinite(end)) return Number.isFinite(stop) ? stop : 0;
  const at: Point = [p[0] + way[0] * end, p[1] + way[1] * end], on = ways.find(t => t.a.id === s.id && !seen.has(t.b.id) && dot(t.way, way) > 0.9999 && Math.abs(dot([at[0] - t.from[0], at[1] - t.from[1]], way)) < 2 && (at[0] - t.from[0]) * (at[0] - t.to[0]) + (at[1] - t.from[1]) * (at[1] - t.to[1]) <= 0 && leadOf(job, t.b));
  return end + (on ? on.gap + ahead(job, findSurface(job, on.b.id), [at[0] + way[0] * on.gap, at[1] + way[1] * on.gap], way, ways, seen) : 0);
}
/** The stretch of tile that goes through a doorway, from movement joint or wall to movement joint or wall (mm). */
export function runOf(job: Job, t: Through, ways = throughs(job)): number {
  const mid: Point = [(t.from[0] + t.to[0]) / 2, (t.from[1] + t.to[1]) / 2];
  return ahead(job, findSurface(job, t.a.id), mid, [-t.way[0], -t.way[1]], ways, new Set([t.b.id])) + t.gap + ahead(job, findSurface(job, t.b.id), [mid[0] + t.way[0] * t.gap, mid[1] + t.way[1] * t.gap], t.way, ways, new Set([t.a.id]));
}
/** The doorways through which tile runs further than `limit` says for its floor, each once, from the larger floor into the smaller. Where it is too long in one of the floors by itself already, that floor says so. */
export function longThrough(job: Job, limit: (s: Surface) => number, ways = throughs(job)): { t: Through; length: number }[] {
  const size = (s: Surface) => Math.abs(signedArea(s.outline)), first = (t: Through) => size(t.a) > size(t.b) || size(t.a) === size(t.b) && t.a.id < t.b.id;
  return ways.flatMap(t => { if (!first(t) || !leadOf(job, t.a) || !leadOf(job, t.b)) return []; const length = runOf(job, t, ways); return length > Math.min(limit(t.a), limit(t.b)) + 1 ? [{ t, length }] : []; });
}
/** Where a movement joint in the doorway lies on the floor it leads into. Null when that floor is turned at an angle to it. */
export function jointAt(t: Through): Pick<MovementJoint, 'runs' | 'at'> & { inward: 1 | -1 } | null {
  const p = back(t.b, [t.from[0] + t.way[0] * t.gap, t.from[1] + t.way[1] * t.gap]), q = back(t.b, [t.from[0] + t.way[0] * (t.gap + 1), t.from[1] + t.way[1] * (t.gap + 1)]), d: Point = [q[0] - p[0], q[1] - p[1]], axis = Math.abs(d[0]) > 0.999 ? 0 : Math.abs(d[1]) > 0.999 ? 1 : null;
  return axis === null ? null : { runs: axis ? 'across' : 'up', at: p[axis], inward: d[axis] > 0 ? 1 : -1 };
}

// ---- The floor in the doorway itself ----
/** The floors just added, each with the piece of floor that lies in its doorways, under the wall between two rooms: tile that goes on covers it too. */
export function intoDoorways(job: Job, added: string[]): { job: Job; filled: { floor: string; door: string; next: string; deep: number; area: number }[] } {
  let next = job; const filled: ReturnType<typeof intoDoorways>['filled'] = [];
  for (let round = 0; round < 50; round++) {
    // Of two floors that are both new, the later one takes it.
    const t = throughs(next).find(t => added.includes(t.a.id) && t.gap > 1 && doorsOf(t.a).some(x => x.door.id === t.door.id && x.door === t.door)); if (!t) break;
    const s = t.a, x = doorsOf(s).find(y => y.door === t.door)!, side = x.side, ring = s.outline, i = side.side, u: Point = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length], o: Point = [-side.inward[0], -side.inward[1]];
    const spot = (p: Point): Point => [tidy(p[0]), tidy(p[1])], on = (p: Point) => { const l = back(s, p); return (l[0] - side.a[0]) * u[0] + (l[1] - side.a[1]) * u[1]; }, ends = [on(t.from), on(t.to)].sort((p, q) => p - q), lo = ends[0] < 1 ? 0 : ends[0], hi = ends[1] > side.length - 1 ? side.length : ends[1], at = (d: number, deep: number): Point => spot([side.a[0] + u[0] * d + o[0] * deep, side.a[1] + u[1] * d + o[1] * deep]);
    const jut = [at(lo, 0), at(lo, t.gap), at(hi, t.gap), at(hi, 0)], all = [...ring.slice(0, i + 1), ...jut, ...ring.slice(i + 1)], same = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
    const once = all.filter((p, k) => !same(p, all[(k + 1) % all.length])), outline = once.filter((p, k) => { const a = once[(k + once.length - 1) % once.length], b = once[(k + 1) % once.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.01 * Math.hypot(b[0] - a[0], b[1] - a[1]); });
    const bare = reshape(putDoor(s, x, null), { outline }), end = sidesOf(bare).find(y => !y.opening && same([y.a[0] + (y.b[0] - y.a[0]) / 2, y.a[1] + (y.b[1] - y.a[1]) / 2], [(jut[1][0] + jut[2][0]) / 2, (jut[1][1] + jut[2][1]) / 2])); if (!end) break;
    const made = putDoor(bare, null, { side: end.side, door: { ...t.door, from: 0, width: tidy(end.length) } });
    next = { ...next, surfaces: next.surfaces.map(y => y === s ? made : y) }; filled.push({ floor: s.name, door: t.door.name, next: t.b.name, deep: t.gap, area: t.gap * (hi - lo) });
  }
  return { job: next, filled };
}

/** Where a room has to be moved so that one of its doorways lies behind a doorway of a floor that is there, with the wall between them (mm). In words what is missing when it cannot. */
export function behindDoor(floor: Surface, door: string, made: Surface[], wall: number): Point | string {
  const x = doorsOf(floor).find(d => d.door.id === door); if (!x) return `${floor.name} has no doorway “${door}”.`;
  const middle = (s: Surface, d: typeof x): Point => { const at = (d.door.from + d.door.width / 2) / d.side.length; return out(s, [d.side.a[0] + (d.side.b[0] - d.side.a[0]) * at, d.side.a[1] + (d.side.b[1] - d.side.a[1]) * at]); };
  const way = turned(floor, [-x.side.inward[0], -x.side.inward[1]]), own = made.filter(level).flatMap(s => doorsOf(s).filter(d => dot(turned(s, d.side.inward), way) > 0.9999).map(d => ({ s, d }))), one = own.find(y => y.d.door.next === 'tile') ?? own[0];
  if (!one) return `The new room has no doorway on the side towards ${floor.name}. Give it among its “holes”, on the ${way[1] > 0.7 ? 'front' : way[1] < -0.7 ? 'back' : way[0] > 0.7 ? 'left' : 'right'} wall, with “next”: "tile" when the tile runs on.`;
  const p = middle(floor, x), q = middle(one.s, one.d); return [tidy(p[0] + way[0] * wall - q[0]), tidy(p[1] + way[1] * wall - q[1])];
}

/** Whether an edge of the tile lies in a doorway that the same tile goes on through: at its far side, where nothing is cut because the next floor goes on, or with `jambs` also along the short sides of the wall there. */
export function inDoorways(s: Surface, jambs = false): (a: Point, b: Point) => boolean {
  if (!s.edges.some(e => e.doors?.some(d => d.next === 'tile'))) return () => false;
  const all = sidesOf(s).filter(x => !x.opening), n = all.length, ends = doorsOf(s).filter(x => x.door.next === 'tile' && x.door.width > x.side.length - 1).map(x => x.side);
  const skip = [...ends, ...jambs ? ends.flatMap(x => [all[(x.side + n - 1) % n], all[(x.side + 1) % n]]).filter(x => x.length < WALL + 1) : []];
  // The tile keeps off the outline by its edge gap.
  return (a, b) => skip.some(x => { const m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], off = (p: Point) => dot([p[0] - x.a[0], p[1] - x.a[1]], x.inward), on = dot([m[0] - x.a[0], m[1] - x.a[1]], [(x.b[0] - x.a[0]) / x.length, (x.b[1] - x.a[1]) / x.length]); return [a, b].every(p => Math.abs(off(p)) < 25) && on > 0 && on < x.length; });
}

/** Tiles that lie across the line between two floors in a doorway, and were counted on both: how many of each tile. `laid`: what lies on each floor, by the id of its layer. */
export function countedTwice(job: Job, laid: Map<string, { whole: Point[]; material: { id: string } }[]>, ways = throughs(job)): Map<string, number> {
  const twice = new Map<string, number>(), done = new Set<string>();
  for (const t of ways) {
    const l = leadOf(job, t.a), m = leadOf(job, t.b), pair = [t.a.id, t.b.id].sort().join(' '); if (!l || !m || done.has(pair) || t.gap > 1 || !alike(job, l, m)) continue; done.add(pair);
    const middle = (s: Surface, whole: Point[]) => { const p = out(s, [whole.reduce((n, q) => n + q[0], 0) / whole.length, whole.reduce((n, q) => n + q[1], 0) / whole.length]); return p; }, there = (laid.get(m.id) ?? []).map(p => middle(t.b, p.whole)), seen = new Set<string>();
    for (const p of laid.get(l.id) ?? []) { const c = middle(t.a, p.whole), key = c.map(v => Math.round(v)).join(); if (seen.has(key) || !there.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < MEET)) continue; seen.add(key); twice.set(p.material.id, (twice.get(p.material.id) ?? 0) + 1); }
  }
  return twice;
}

/** After the tile was changed or moved: fittings hang on its new face, movement joints that lay at its rows go along, and where that changes how far the tile is moved apart, the next floors follow again, so that rows which ran on still do. */
export function settle(before: Job, after: Job): Job {
  after = onNewFace(before, after); let next = followPrints(before, jointsAlong(before, after)); if (before.layers === after.layers && before.surfaces === after.surfaces) return next;
  const ways = throughs(next), old = throughs(before), meets = (job: Job, id: string, by: Through[]) => job.layers.some(l => l.id === id) && floorsWith(job, id, by).every(l => !throughProblems(job, findSurface(job, l.surface), by).length), there = (id: string) => before.layers.some(l => l.id === id);
  // Tile just laid in one more room follows the rooms that have it already, also when it is the largest.
  const met = leads(after, ways).map(id => there(id) ? id : floorsWith(after, id, ways).find(l => there(l.id))?.id ?? id).filter(id => meets(after, id, ways) || meets(before, id, old));
  // A floor that was moved apart by its own joint may have to go once more after the joint went along.
  for (let round = 0; round < 6 && met.some(id => !meets(next, id, ways)); round++) { const was = next, moved = met.reduce((j, id) => runThrough(j, id, ways), next); next = jointsAlong(was, moved); }
  return next;
}

/** The floors before this one in the job whose rows run on into it, with the doorway. */
export const runsOnFrom = (job: Job, s: Surface, ways = throughs(job)): Through[] => {
  const m = leadOf(job, s), at = (id: string) => job.surfaces.findIndex(x => x.id === id); if (!m || !ways.length) return [];
  return ways.filter(t => { const l = leadOf(job, t.a), off = t.b.id === s.id && at(t.a.id) < at(s.id) && l && alike(job, l, m) ? missedBy(job, l, m, t) : null; return !!off && Math.abs(off[0]) <= MEET && Math.abs(off[1]) <= MEET; });
};

/** After a doorway was said to lead to tile that goes on: the doorway behind it in the next room, where nobody has said anything of it yet, says the same, and the floor under the wall between is filled in. */
export function joinRooms(job: Job, floor: string, door: string): ReturnType<typeof intoDoorways> {
  let next = job;
  for (const t of throughs(job)) if (t.a.id === floor && t.door.id === door) {
    const b = findSurface(next, t.b.id), x = doorsOf(b).find(y => y.door.next === 'unknown' && throughs({ ...next, surfaces: next.surfaces.map(s => s === b ? putDoor(b, y, { side: y.side.side, door: { ...y.door, next: 'tile' } }) : s) }).some(u => u.a.id === b.id && u.door.id === y.door.id && u.b.id === floor));
    if (x) next = { ...next, surfaces: next.surfaces.map(s => s === b ? putDoor(b, x, { side: x.side.side, door: { ...x.door, next: 'tile', lower: null, profile: null, plain: false } }) : s) };
  }
  return intoDoorways(next, [floor]);
}

// ---- A new room behind a doorway ----
const said = (s: Surface, x: DoorIn, next: Doorway['next']): Surface => putDoor(s, x, { side: x.side.side, door: { ...x.door, next, lower: null, profile: null, plain: false } });
/** Doorways behind which no floor of the job lies yet, where a room can be added: those the same tile is said to go on through come first. */
export function openDoors(job: Job): { floor: Surface; door: Doorway }[] {
  const free = job.surfaces.filter(level).flatMap(s => doorsOf(s).filter(x => x.door.next !== 'outside' && !throughs({ ...job, surfaces: job.surfaces.map(y => y === s ? said(s, x, 'tile') : y) }).some(t => t.a.id === s.id && t.door.id === x.door.id)).map(x => ({ floor: s, door: x.door })));
  return [...free.filter(x => x.door.next === 'tile'), ...free.filter(x => x.door.next !== 'tile')];
}
/** The job with a room just built added behind a doorway. With `same` both sides say that the tile goes on, and the floor under the wall is filled in. `made` are the new surfaces as they are then. */
export function addBehind(job: Job, at: { floor: string; door: string; wall: number; same: boolean }, built: Surface[]): { surfaces: Surface[]; made: Surface[] } | string {
  const floor = findSurface(job, at.floor), by = behindDoor(floor, at.door, built, at.wall); if (typeof by === 'string') return by;
  const x = doorsOf(floor).find(d => d.door.id === at.door)!, ids = built.map(s => s.id), here = at.same && x.door.next !== 'tile' ? said(floor, x, 'tile') : floor;
  const all = [...job.surfaces.map(s => s === floor ? here : s), ...built.map(s => ({ ...s, place: { ...s.place, x: tidy(s.place.x + by[0]), y: tidy(s.place.y + by[1]), z: tidy(s.place.z + floor.place.z) } }))];
  const { surfaces } = intoDoorways({ ...job, surfaces: all }, ids).job; return { surfaces, made: surfaces.filter(s => ids.includes(s.id)) };
}

/** mm: floors that lie over each other by less than this are taken to touch, 1 in. Our own choice. */
const OVER = inches(1);
/** Floors of one height that lie over each other: a size or the place of a room is wrong, and the tile there would be bought twice. Said of the later one. */
export function overlapProblems(job: Job, s: Surface): string[] {
  if (!level(s)) return [];
  const own = poly(s.outline.map(p => out(s, p))), box = bounds([own.outer]);
  return job.surfaces.slice(0, job.surfaces.findIndex(x => x.id === s.id)).filter(x => level(x) && Math.abs(x.place.z - s.place.z) < 1).flatMap(x => {
    const ring = x.outline.map(p => out(x, p)), b = bounds([ring]); if (b.x0 > box.x1 || b.x1 < box.x0 || b.y0 > box.y1 || b.y1 < box.y0) return [];
    const most = intersect([own], [poly(ring)]).map(p => { const c = bounds([p.outer]); return [c.x1 - c.x0, c.y1 - c.y0].sort((m, n) => n - m); }).filter(([, w]) => w > OVER).sort((p, q) => q[0] * q[1] - p[0] * p[1])[0];
    return most ? [`${s.name} and ${x.name} lie over each other, by up to ${most.map(v => formatLength(v, job.units)).join(' x ')}. Check their sizes, or where the doorways between the rooms are; tile there is counted twice.`] : [];
  });
}
