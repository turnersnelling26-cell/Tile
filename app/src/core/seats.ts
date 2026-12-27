// A corner seat or a footrest put into a shower that is drawn already, and taken out again. It stands on the floor or hangs between two walls, and the walls,
// the floor and their tile give way to it. The sizes to start from are ours; what holds it up is for the installer to build.
import { suggestStarts } from './checks.ts';
import { isWall } from './courses.ts';
import { finished, lined, tileAt, type Role } from './fitted.ts';
import { area, bounds, intersect, poly, signedArea, subtract, union, type Point, type Poly, type Ring } from './geometry.ts';
import { lengthMm, type Item, type Product } from './catalog.ts';
import { newId, siteWithout, type Edge, type FieldLayer, type Job, type Surface } from './job.ts';
import { asPart, type Catalog } from './products.ts';
import { builder } from './build.ts';
import { contains } from './layout.ts';
import { meetings, sidesOf, type Meeting } from './sides.ts';
import { findSurface, toRoom } from './surface.ts';
import { onSurface } from './things.ts';
import { formatLength, inches, tidy, type Units } from './units.ts';
import { grouped } from './words.ts';

export const SEAT_KINDS = ['seat', 'footrest'] as const;
export type SeatKind = typeof SEAT_KINDS[number];
export type End = 'left' | 'right';
/** `leg`: along each of the two walls. `up`: of its front edge over the floor before it. `thick`: how high its front is when it hangs; 0 when it stands on the floor. */
export type SeatSize = { leg: number; up: number; thick: number };
export const SEAT_WORDS: Record<SeatKind, string> = { seat: 'Corner seat', footrest: 'Footrest' };
/** Ours to start from. Shaving footrests are sold for 12 to 18 in above the floor, and ready corner seats have sides of 16 to 24 in. */
export type ReadySeat = NonNullable<Surface['ready']>;
type SeatRule = { /** Inches: high when it stands on the floor. */ stands: number; fix: string; /** In its place for one that hangs. */ hangs?: string; seal: string; note: string; source: string };
/** How each maker wants its corner seat fixed and sealed. Read on 2026-12-25. */
export const READY_SEATS: Record<string, SeatRule> = {
  'schluter-kerdi-board-sb': {
    stands: 20, fix: 'Comb thin-set (ALL-SET, FAST-SET, SET or an unmodified one) onto floor and walls with a notched trowel, press it in firmly, and lift it once to see that all of it is covered.',
    seal: 'Set KERDI-BAND over all its joints to the walls and the floor, and the ready corners from its box where they meet.', note: 'Two inside and two outside corners come with it. The thin-set under it is not counted.', source: 'Schluter Shower System Installation Handbook, 04/2026, pages 29 and 33',
  },
  'laticrete-hydro-ban-bench': {
    stands: 20, fix: 'Level the place first. Set it in a medium-bed polymer fortified mortar on floor and walls with a 1/2 x 1/2 in notch, with its back and bottom skim-coated.',
    seal: 'Seal its joints to the walls and the floor with the membrane.', note: 'Its top has no fall: give it a slight one with the tile. LATICRETE prints no item number in what we read; ask the shop. The mortar under it is not counted.', source: 'LATICRETE data sheet DS-32',
  },
  'wedi-bench': {
    stands: 20, fix: 'Set it in thin-set on floor and walls.', hangs: 'Screw its brackets through the panel into the studs. By the word of its maker it carries up to 350 lb there and needs no further blocking.',
    seal: 'Set wedi Joint Sealant in its joints to the walls and the floor. Under the membrane of another maker, ask that maker how it joins.', note: 'Joint sealant and mesh tape come with those that hang; for the one that stands they are not counted.', source: 'wedi Technical Handbook, September 2024, pages 54, 57, 105',
  },
};
/** How it is fixed, by whether it hangs. */
export const seatFix = (product: string, hangs: boolean): string => { const r = READY_SEATS[product]; return r ? hangs && r.hangs || r.fix : ''; };
export type SeatChoice = { p: Product; i: Item; ready: ReadySeat; /** Its sizes; one that hangs may hang at any height. */ leg: number; thick: number; up: number | null };
const itemOf = (i: Item) => i.sku ?? i.name;
/** Every ready-made seat with two equal sides for a corner, by maker and from small to large. */
export function seatChoices(c: Catalog): SeatChoice[] {
  return c.products.filter(p => p.kind === 'bench' && READY_SEATS[p.id]).flatMap(p => p.items.filter(i => i.size?.[1] && i.size[0] === i.size[1] && /triang|corner/i.test(i.name) && !/convex/i.test(i.name)).map((i): SeatChoice => {
    const thick = i.thickness ? tidy(lengthMm(i.thickness)) : 0;
    return { p, i, ready: { product: p.id, item: itemOf(i) }, leg: tidy(lengthMm(i.size![0])), thick, up: thick ? null : inches(READY_SEATS[p.id].stands) };
  })).sort((a, b) => a.p.maker.localeCompare(b.p.maker) || a.leg - b.leg);
}
/** Puts a ready-made seat into a corner, or in place of the seat that is there, and on the buying list. */
export function addReadySeat(job: Job, c: Catalog, surface: string, end: End, x: SeatChoice, up?: number): Seated {
  const made = addSeat(job, surface, end, 'seat', { leg: x.leg, thick: x.thick, up: x.up ?? up ?? usualSeat('seat', job.units).up }, x.ready), rule = READY_SEATS[x.p.id];
  return { ...made, job: withSeatParts(made.job, c), notes: [seatFix(x.p.id, x.up === null), rule.seal, rule.note] };
}
/** Makes the seat a surface belongs to a ready-made one, or with null one that is built. */
export function setSeat(job: Job, c: Catalog, id: string, x: SeatChoice | null): Seated {
  const is = readSeat(job, id); if (!is) throw new Error(NOT_OURS);
  const wall = is.nook.right.id, bare = takeSeat(job, id);
  return ownTile(x ? addReadySeat(bare, c, wall, 'left', x, is.size.up) : addSeat(bare, wall, 'left', is.kind, is.size), job, is);
}
/** One line for each kind of ready seat in the job: a new one is counted from the drawing, and one that is gone leaves the list. */
function withSeatParts(job: Job, c: Catalog | null): Job {
  const inside = seatKinds(job), same = (r: ReadySeat, n?: { product: string; item: string }) => n?.product === r.product && n.item === r.item;
  const parts = job.parts.filter(p => p.counts?.by !== 'ready-seats' || inside.some(r => same(r, p.counts!.niche)));
  for (const r of inside) {
    const p = c?.products.find(x => x.id === r.product), i = p?.items.find(x => itemOf(x) === r.item); if (!c || !p || !i || parts.some(x => x.counts?.by === 'ready-seats' && same(r, x.counts.niche))) continue;
    parts.push({ ...asPart(c, p, i, newId(`ready-seat ${r.item}`, parts.map(x => x.id)), 1, ''), role: 'ready-seat', counts: seatCounts(r), dry: ['ready-seats'] });
  }
  return parts.length === job.parts.length ? job : { ...job, parts };
}
export const seatCounts = (r: ReadySeat): NonNullable<Job['parts'][number]['counts']> => ({ by: 'ready-seats', on: ['ready-seats'], per: 1, step: [0, 0], less: 0, niche: r });
/** Whether a kind of ready-made seat hangs in this job: then it has an underside. */
export const seatHangs = (job: Job, r: ReadySeat) => job.surfaces.some(s => s.ready?.product === r.product && s.ready.item === r.item && Math.abs(s.place.tiltDeg) > 170);
/** The kinds of ready-made seat in a job. */
export const seatKinds = (job: Job): ReadySeat[] => [...new Map(job.surfaces.flatMap(s => s.ready ? [[`${s.ready.product}/${s.ready.item}`, s.ready] as const] : [])).values()];
const NOT_OURS = 'This is no corner seat or footrest as the app draws it. Change its surfaces by hand.';
export const usualSeat = (kind: SeatKind, units: Units): SeatSize => { const n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm; return kind === 'seat' ? { leg: n(20, 500), up: n(18, 450), thick: 0 } : { leg: n(10, 250), up: n(14, 350), thick: n(3, 75) }; };
/** How much its top falls into the shower: as a bench and a niche sill of a new shower do. */
const FALL = 0.02;
/** Walls further from square than this (cosine, about 15 degrees) are left alone. */
const SQUARE = 0.26;

type Flat = [number, number];
/** The corner two walls make, seen from inside: `right` begins there and `left` ends there. */
export type Nook = { left: Surface; right: Surface; /** Where it meets the floor, in plan. */ at: Flat; /** Along each wall, away from the corner. */ alongLeft: Flat; alongRight: Flat; /** Height of the foot of the walls there. */ foot: number };
/** The inside corner at one end of a wall, or null when no plumb wall meets it there. */
export function nookAt(job: Job, wall: Surface, end: End, all: Meeting[] = meetings(job)): Nook | null {
  const upright = (s: Surface) => isWall(s) && Math.abs(s.place.tiltDeg - 90) <= 1 && s.type !== 'other';
  if (!upright(wall)) return null;
  const found = all.flatMap(m => {
    if (m.corner !== 'inside' || m.one.opening || m.other.opening) return [];
    const [mine, next] = m.one.surface === wall ? [m.one, m.other] : m.other.surface === wall ? [m.other, m.one] : [null, null];
    return mine && next && upright(next.surface) && (end === 'left' ? mine.inward[0] > 0.9 : mine.inward[0] < -0.9) && Math.abs(next.inward[0]) > 0.9 ? [{ other: next.surface, mine }] : [];
  })[0];
  if (!found) return null;
  const [left, right] = end === 'left' ? [found.other, wall] : [wall, found.other], dir = (s: Surface): Flat => { const t = s.place.turnDeg * Math.PI / 180; return [Math.cos(t), Math.sin(t)]; };
  const [x, y] = toRoom(wall, found.mine.a), ends = [found.mine.a, found.mine.b].map(p => toRoom(wall, p)[2]), a = dir(left), nook: Nook = { left, right, at: [x, y], alongLeft: [-a[0], -a[1]], alongRight: dir(right), foot: Math.min(...ends) };
  return Math.abs(nook.alongLeft[0] * nook.alongRight[0] + nook.alongLeft[1] * nook.alongRight[1]) > SQUARE ? null : nook;
}

/** Straight down (or up) from a place in plan onto a surface that lies flat or nearly so: its own point, and the height in the room. */
function under(s: Surface, [x, y]: Flat): { at: Point; z: number } {
  const t = s.place.turnDeg * Math.PI / 180, k = s.place.tiltDeg * Math.PI / 180, c = Math.cos(t), n = Math.sin(t), dx = x - s.place.x, dy = y - s.place.y, v = (dy * c - dx * n) / Math.cos(k);
  return { at: [dx * c + dy * n, v], z: s.place.z + v * Math.sin(k) };
}
const plus = (p: Flat, d: Flat, k: number): Flat => [p[0] + d[0] * k, p[1] + d[1] * k];
/** The parts of a line in plan, from 0 to 1, that lie over a surface. */
function over(s: Surface, p: Flat, q: Flat): [number, number][] {
  const [a, b] = [p, q].map(x => under(s, x).at), cuts = [0, 1], ring = s.outline;
  ring.forEach((c, i) => { const d = ring[(i + 1) % ring.length], rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], det = rx * sy - ry * sx; if (Math.abs(det) < 1e-6) return; const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / det; if (t > 0 && t < 1) cuts.push(t); });
  cuts.sort((x, y) => x - y);
  return cuts.slice(1).flatMap((to, i): [number, number][] => { const from = cuts[i], m = (from + to) / 2; return to - from > 1e-4 && contains([ring], [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]) ? [[from, to]] : []; });
}

/** mm: points this near to a straight line between their neighbours are no corners. */
const STRAIGHT = 0.06;
const clean = (r: Ring): Ring => r.map(([x, y]): Point => [tidy(x), tidy(y)]).filter((p, i, all) => {
  const a = all[(i + all.length - 1) % all.length], b = all[(i + 1) % all.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return Math.hypot(p[0] - a[0], p[1] - a[1]) > STRAIGHT && (long < STRAIGHT || Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / long > STRAIGHT);
});
/** A surface with a new outline. What was decided for a side stays with the sides that lie along it, and the outline still begins at the same corner. */
function recut(s: Surface, now: Poly[]): Surface {
  if (now.length !== 1 || now[0].holes.length) throw new Error(`It would part ${s.name} in two.`);
  let ring = clean(now[0].outer); if (Math.sign(signedArea(ring)) !== Math.sign(signedArea(s.outline))) ring = ring.toReversed();
  const same = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1, at = s.outline.map(p => ring.findIndex(q => same(p, q))), first = at.find(i => i >= 0) ?? 0, before = (first + ring.length - 1) % ring.length;
  // Where that corner is gone, the new one in its place is the first.
  const from = at[0] < 0 && !s.outline.some(p => same(p, ring[before])) ? before : first; ring = [...ring.slice(from), ...ring.slice(0, from)];
  const was = sidesOf(s).filter(x => !x.opening), edges = sidesOf({ ...s, outline: ring, openings: [], edges: [] }).flatMap((x): Edge[] => {
    const best = was.map(w => {
      const d: Point = [(w.b[0] - w.a[0]) / w.length, (w.b[1] - w.a[1]) / w.length], off = (p: Point) => Math.abs((p[0] - w.a[0]) * d[1] - (p[1] - w.a[1]) * d[0]), t = (p: Point) => (p[0] - w.a[0]) * d[0] + (p[1] - w.a[1]) * d[1];
      return { w, long: off(x.a) > 1 || off(x.b) > 1 ? 0 : Math.min(w.length, Math.max(t(x.a), t(x.b))) - Math.max(0, Math.min(t(x.a), t(x.b))) };
    }).sort((p, q) => q.long - p.long)[0], e = best && best.long > 1 && s.edges.find(e => e.opening === null && e.side === best.w.side);
    return e ? [{ ...e, side: x.side }] : [];
  });
  return { ...s, outline: ring, edges: [...edges, ...s.edges.filter(e => e.opening !== null)] };
}

/** What a seat takes from a wall: seen on the wall, from `lo` (at the corner, at the far end) up to its sloped top. `spare` widens it on the sides where the wall goes on. */
function bandOn(wall: Surface, corner: Flat, far: Flat, lo: Flat, hi: Flat, spare = 0): Ring {
  const on = (p: Flat, z: number): Point => { const [u, v] = onSurface(wall, [...p, z]); return [u, v]; }, long = Math.hypot(far[0] - corner[0], far[1] - corner[1]), way: Flat = [(far[0] - corner[0]) / long, (far[1] - corner[1]) / long], end = plus(far, way, spare);
  return [on(corner, lo[0]), on(end, lo[1]), on(end, hi[1] + spare), on(corner, hi[0] + spare)];
}
const FLOORS = (s: Surface) => s.type === 'floor' && Math.abs(s.place.tiltDeg) < 20;
/** Floors that meet the walls at a corner. */
const floorsAt = (job: Job, n: Nook) => job.surfaces.filter(s => FLOORS(s) && Math.abs(under(s, n.at).z - n.foot) < 400);

export type Seated = { job: Job; /** Ids: top, front, and underside when it hangs. */ made: string[]; notes: string[] };
/** Puts a seat or footrest into the corner at one end of a wall. The tile of that wall runs on over it. Throws, in words, when it cannot be there. */
export function addSeat(start: Job, surface: string, end: End, kind: SeatKind, size: Partial<SeatSize> = {}, ready?: ReadySeat): Seated {
  const wall = findSurface(start, surface), { leg, up, thick } = { ...usualSeat(kind, start.units), ...size }, f = (n: number) => formatLength(n, start.units), word = SEAT_WORDS[kind].toLowerCase(), n = nookAt(start, wall, end);
  if (!(leg > 0 && up > 0 && thick >= 0)) throw new Error('Every size must be more than zero.');
  if (!n) throw new Error(`At the ${end} end of ${wall.name} no plumb wall meets it in an inside corner near to square.`);
  if (thick && thick > up - 25) throw new Error(`It hangs ${f(up)} above the floor and is ${f(thick)} thick, so nothing is left under it. Let it stand on the floor.`);
  const L = plus(n.at, n.alongLeft, leg), R = plus(n.at, n.alongRight, leg), wide = Math.hypot(R[0] - L[0], R[1] - L[1]), turn = Math.atan2(R[1] - L[1], R[0] - L[0]), mid: Flat = [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2], deep = Math.abs((n.at[0] - L[0]) * Math.sin(turn) - (n.at[1] - L[1]) * Math.cos(turn));
  const floors = floorsAt(start, n), parts = floors.flatMap(s => over(s, L, R).map(([a, b]) => ({ s, a, b }))).sort((x, y) => x.a - y.a), at = (t: number): Flat => [L[0] + (R[0] - L[0]) * t, L[1] + (R[1] - L[1]) * t];
  const print = (s: Surface, spare: number): Ring => { const d: Flat = [Math.cos(turn), Math.sin(turn)]; return [plus(L, d, -spare), plus(R, d, spare), plus(n.at, [n.at[0] - mid[0], n.at[1] - mid[1]], spare / deep)].map(p => under(s, p).at); };
  const stands = parts.length > 0 && parts.reduce((sum, p) => sum + p.b - p.a, 0) > 0.995, footing = stands ? Math.max(...parts.flatMap(p => [under(p.s, at(p.a)).z, under(p.s, at(p.b)).z])) : n.foot, high = tidy(footing + up), top = tidy(high + FALL * deep), low = tidy(high - thick);
  if (!thick) {
    if (!stands) throw new Error(`There is no floor under all of it: a curb, a bench or an open end is in the way. Make it smaller than ${f(leg)}, or let it hang from the walls.`);
    for (const s of floors) { const hit = s.openings.find(o => area(intersect([poly(print(s, 0))], [poly(o.outline)])) > 1); if (hit) throw new Error(`It would stand on ${hit.name}. Make it smaller, take the other corner, or let it hang from the walls.`); }
  }
  // ---- The walls and the floor give way ----
  const cut = new Map<string, Surface>(), bare = (s: Surface) => [poly(s.outline)];
  for (const [s, far, way] of [[n.left, L, n.alongLeft], [n.right, R, n.alongRight]] as const) {
    const gone = thick ? [low, low] as Flat : [n.foot - 3000, n.foot - 3000] as Flat, past = plus(n.at, way, -5), band = bandOn(s, past, far, gone, [top + FALL * deep * 5 / leg, high]), own = bandOn(s, n.at, far, thick ? [low, low] : [n.foot + 1, footing + 1], [top, high]);
    if (area(subtract([poly(own)], bare(s))) > leg) throw new Error(`${s.name} is not long or high enough for it.`);
    const hit = s.openings.find(o => area(intersect([poly(band)], [poly(o.outline)])) > 1); if (hit) throw new Error(`It would cover ${hit.name} in ${s.name}.`);
    cut.set(s.id, recut(s, subtract(bare(s), [poly(band)])));
  }
  if (!thick) for (const s of floors) { const own = [poly(print(s, 5))]; if (area(intersect(own, bare(s))) < 1) continue; const left = subtract(bare(s), own); if (!left.length) throw new Error(`It would leave nothing of ${s.name}.`); cut.set(s.id, recut(s, left)); }
  // ---- The thing itself ----
  const group = grouped(start.surfaces).find(g => g.items.some(x => x.item === wall))!, title = group.title || wall.name, names = new Set(start.surfaces.map(s => s.name.toLowerCase()));
  let name: string = word; for (let k = 2; names.has(`${title} ${name}, top`.toLowerCase()); k++) name = `${word} ${k}`;
  const b = builder(title, { x: 0, y: 0, z: 0, turnDeg: 0 }, start.surfaces.map(s => s.id), wall.wet), deg = turn * 180 / Math.PI, faces = new Map<Role, Surface>();
  faces.set('sill', b.sloped(`${name}, top`, 'other', [L, R, n.at], [...L, high], deg, FALL));
  const foot: Point[] = []; for (const p of parts) for (const t of [p.a, p.b]) { const q: Point = [t * wide, under(p.s, at(t)).z]; if (!foot.length || q[0] - foot.at(-1)![0] > 1) foot.push(q); }
  faces.set('left', b.upright(`${name}, front`, 'other', L, deg, thick ? [[0, low], [wide, low]] : foot, [[0, high], [wide, high]]));
  if (thick) { const back: Flat = [L[0] - deep * Math.sin(turn), L[1] + deep * Math.cos(turn)], u = (n.at[0] - back[0]) * Math.cos(turn) + (n.at[1] - back[1]) * Math.sin(turn); faces.set('top', b.put(`${name}, underside`, 'other', [...back, low], deg, 180, [[u, 0], [wide, deep], [0, deep]])); }
  for (const [r, s] of faces) faces.set(r, { ...s, color: wall.color, outdoors: wall.outdoors, waterproofing: ready ? null : wall.waterproofing, substrate: ready ? '' : wall.substrate, ...ready ? { ready } : {} });
  const last = start.surfaces.indexOf(group.items.at(-1)!.item), all = start.surfaces.map(s => cut.get(s.id) ?? s);
  let job: Job = { ...start, surfaces: [...all.slice(0, last + 1), ...faces.values(), ...all.slice(last + 1)] };
  const spot = onSurface(wall, [...plus(n.at, wall === n.left ? n.alongLeft : n.alongRight, leg / 2), high]), of = tileAt(start, wall, [spot[0], spot[1]]), made = [...faces.values()].map(s => s.id);
  if (of) { job = { ...job, layers: [...job.layers, ...lined(job, findSurface(job, wall.id), of, faces)] }; job = finished(job, wall.id, null, new Set(made), new Set(cut.keys())); }
  const notes = [`Its top falls ${FALL * 100}% into the shower, our own starting value.`, thick ? 'It hangs from the walls: it needs blocking between the studs that carries a person, or a bracket or ready seat made for it. What it holds is for the installer and the maker to say.' : 'It needs a frame, masonry or a foam block under it, which is not on the buying list.'];
  return { job, made, notes };
}

export type SeatThere = { kind: SeatKind; name: string; ready: ReadySeat | null; nook: Nook; size: SeatSize; ids: string[]; high: number };
/** The seat that a surface belongs to, when it is still as the app builds it. */
export function readSeat(job: Job, id: string, all: Meeting[] = meetings(job)): SeatThere | null {
  const near = (s: Surface) => all.flatMap(m => m.one.surface.id === s.id ? [m.other.surface] : m.other.surface.id === s.id ? [m.one.surface] : []), isTop = (s: Surface) => s.type === 'other' && s.outline.length === 3 && Math.abs(s.place.tiltDeg) < 10, own = findSurface(job, id);
  const top = isTop(own) ? own : own.type !== 'other' ? undefined : near(own).find(isTop) ?? near(own).flatMap(near).find(isTop); if (!top) return null;
  const pts = top.outline.map(p => toRoom(top, p)), peak = pts.reduce((a, b) => b[2] > a[2] ? b : a), ends = pts.filter(p => p !== peak), touching = near(top), front = touching.find(s => s.type === 'other' && Math.abs(s.place.tiltDeg - 90) < 1);
  const [d1, d2] = ends.map(p => Math.hypot(p[0] - peak[0], p[1] - peak[1])); if (!front || Math.abs(d1 - d2) > 2 || Math.abs(ends[0][2] - ends[1][2]) > 1) return null;
  const right = touching.find(s => s.type !== 'other' && isWall(s) && Math.abs(onSurface(s, peak)[2]) < 3 && ends.some(e => Math.abs(onSurface(s, e)[2]) < 3 && onSurface(s, e)[0] > onSurface(s, peak)[0])), n = right && nookAt(job, right, 'left', all); if (!n || Math.hypot(n.at[0] - peak[0], n.at[1] - peak[1]) > 3) return null;
  const below = near(front).find(s => s.type === 'other' && Math.abs(s.place.tiltDeg) === 180 && s.outline.length === 3), high = ends[0][2], thick = below ? tidy(high - below.place.z) : 0, feet = front.outline.map(p => toRoom(front, p)[2]).filter(z => z < high - 1);
  const mid: Flat = [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2], floor = below ? floorsAt(job, { ...n, foot: footOf(n.right) }).filter(s => contains([s.outline], under(s, mid).at)).flatMap(s => ends.map(e => under(s, [e[0], e[1]]).z)) : feet, name = top.name.replace(/, top$/, '');
  return { kind: /footrest/i.test(name) ? 'footrest' : 'seat', name, ready: top.ready ?? null, nook: n, size: { leg: tidy(d1), up: tidy(high - (floor.length ? Math.max(...floor) : footOf(n.right))), thick }, ids: [top.id, front.id, ...below ? [below.id] : []], high };
}
const footOf = (s: Surface) => s.place.z + bounds([s.outline]).y0;
/** Every seat and footrest of the job. */
export const seatsIn = (job: Job): SeatThere[] => { const all = job.surfaces.some(s => s.type === 'other' && s.outline.length === 3) ? meetings(job) : []; return all.length ? job.surfaces.filter(s => s.type === 'other' && s.outline.length === 3 && Math.abs(s.place.tiltDeg) < 10).flatMap(s => readSeat(job, s.id, all) ?? []) : []; };

/** Takes a seat out: the walls and the floor are whole again, with their tile. */
export function takeSeat(job: Job, id: string): Job {
  const is = readSeat(job, id); if (!is) throw new Error(NOT_OURS);
  const { nook: n, size: { leg, thick }, high, ids } = is, L = plus(n.at, n.alongLeft, leg), R = plus(n.at, n.alongRight, leg), wide = Math.hypot(R[0] - L[0], R[1] - L[1]), deep = Math.sqrt(Math.max(0, leg * leg - wide * wide / 4)), top = high + FALL * deep, back = new Map<string, Surface>();
  // The floor first: how high it stood in the corner says how far down the walls went.
  const front = findSurface(job, ids[1]), all = meetings(job), foot = (p: Flat) => { const zs = floors.map(s => under(s, p).z); return zs.length ? Math.max(...zs) : n.foot; };
  const floors = thick ? [] : [...new Set(all.flatMap(m => m.one.surface === front ? [m.other.surface] : m.other.surface === front ? [m.one.surface] : []).filter(FLOORS))];
  for (const s of floors) {
    const spans = over({ ...s, outline: grown(s, n.at) }, L, R); if (!spans.length) continue;
    const at = (t: number): Flat => [L[0] + (R[0] - L[0]) * t, L[1] + (R[1] - L[1]) * t], p = at(spans[0][0]), q = at(spans.at(-1)![1]), out = (x: Flat): Flat => plus(x, [x[0] - n.at[0], x[1] - n.at[1]], 0.5 / Math.hypot(x[0] - n.at[0], x[1] - n.at[1]));
    back.set(s.id, recut(s, union([poly(s.outline), poly([out(p), out(q), n.at].map(x => under(s, x).at))])));
  }
  for (const [s, far] of [[n.left, L], [n.right, R]] as const) back.set(s.id, recut(s, union([poly(s.outline), poly(bandOn(s, n.at, far, thick ? [high - thick, high - thick] : [foot(n.at), foot(far)], [top, high], 0.5))])));
  const gone = new Set(ids);
  return withSeatParts({ ...job, surfaces: job.surfaces.flatMap(s => gone.has(s.id) ? [] : [back.get(s.id) ?? s]), layers: job.layers.filter(l => !gone.has(l.surface)), site: siteWithout(job.site, job.surfaces.filter(s => gone.has(s.id))) }, null);
}
/** A floor drawn a hair larger towards a corner, so that the front of the seat, which stands on its edge, is over it. */
const grown = (s: Surface, at: Flat): Ring => { const c = under(s, at).at; return s.outline.map(([x, y]): Point => [c[0] + (x - c[0]) * 0.999, c[1] + (y - c[1]) * 0.999]); };
/** A seat put in anew takes the tile of the wall. Where the one before it had tile of its own, that goes on again, started anew for the new size; an underside it did not have gets that of its front. */
function ownTile(made: Seated, was: Job, before: SeatThere): Seated {
  const of = (i: number) => was.layers.filter((l): l is FieldLayer => l.type === 'field' && !l.region && l.surface === before.ids[i]); if (!before.ids.some((_, i) => of(i).length)) return made;
  let { job } = made;
  made.made.forEach((face, i) => {
    const old = of(i).length || i < 2 ? of(i) : of(1); job = { ...job, layers: job.layers.filter(l => l.surface !== face) };
    for (const l of old) {
      const next: FieldLayer = { ...l, id: job.layers.some(x => x.id === l.id) || l.surface !== before.ids[i] ? newId(l.id, job.layers.map(x => x.id)) : l.id, surface: face }; job = { ...job, layers: [...job.layers, next] };
      try { const [{ origin: [x, y] }] = suggestStarts(job, next); job = { ...job, layers: job.layers.map(q => q === next ? { ...next, origin: [tidy(x), tidy(y)] } : q) }; } catch { /* it stays where it began */ }
    }
  });
  return { ...made, job };
}
/** Another size: taken out and put in anew, with its tile laid again. A ready-made one stays so only while its sizes are its own: how high it hangs is free. */
export function resizeSeat(job: Job, id: string, size: Partial<SeatSize>): Seated {
  const is = readSeat(job, id); if (!is) throw new Error(NOT_OURS);
  const to = { ...is.size, ...size }, off = (k: keyof SeatSize) => Math.abs(to[k] - is.size[k]) > 1, keeps = is.ready && !off('leg') && !off('thick') && (to.thick > 0 || !off('up')) ? is.ready : undefined;
  const made = ownTile(addSeat(takeSeat(job, id), is.nook.right.id, 'left', is.kind, to, keeps), job, is), kept = new Set(made.job.parts.map(p => p.id));
  // Its line on the buying list went out with it, and comes back as it was.
  return keeps ? { ...made, job: { ...made.job, parts: job.parts.some(p => !kept.has(p.id)) ? job.parts : made.job.parts } } : made;
}

// ---- A bench along a whole wall ----
/** `depth`: how far it stands out from the wall. `up`: its front edge over the highest place of the floor before it. */
export type BenchSize = { depth: number; up: number };
export const usualBench = (units: Units): BenchSize => units === 'in' ? { depth: inches(14), up: inches(18) } : { depth: 350, up: 450 };
/** mm: the shortest part of a linear drain that is left beside a bench. Our own limit. */
const DRAIN = 300;
/** A wall as a bench sees it: `at(u, d)` is the place in plan `u` along the wall and `d` out from it. */
const planAt = (wall: Surface): { at: (u: number, d: number) => Flat; along: Flat; out: Flat } => { const t = wall.place.turnDeg * Math.PI / 180, along: Flat = [Math.cos(t), Math.sin(t)], out: Flat = [along[1], -along[0]]; return { at: (u, d) => plus(plus([wall.place.x, wall.place.y], along, u), out, d), along, out }; };
const upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 1;
/** The upright faces of a curb in the plane between two places in plan. */
const curbsAt = (job: Job, p: Flat, q: Flat) => job.surfaces.filter(s => s.type === 'other' && upright(s) && !/\bbench\b/i.test(s.name) && [p, q].every(x => Math.abs(onSurface(s, [...x, s.place.z])[2]) < 3) && s.outline.some(o => { const u = o[0], [a, b] = [p, q].map(x => onSurface(s, [...x, s.place.z])[0]); return u > Math.min(a, b) - 3 && u < Math.max(a, b) + 3; }));

/** Puts a bench along a wall of a shower that is drawn, from the corner to the other corner or to the curb. Walls, floor and curb give way to it; the floor keeps its slopes. Throws, in words, when it cannot be there. */
export function addBench(start: Job, surface: string, size: Partial<BenchSize> = {}): Seated {
  const wall = findSurface(start, surface), { depth, up } = { ...usualBench(start.units), ...size }, f = (n: number) => formatLength(n, start.units), notes: string[] = [];
  if (!(depth > 0 && up > 0)) throw new Error('Every size must be more than zero.');
  if (!isWall(wall) || !upright(wall) || wall.type === 'other') throw new Error(`${wall.name} is no plumb wall. Name the wall the bench goes along.`);
  if (benchesIn(start).some(b => b.wall.id === wall.id)) throw new Error(`There is a bench along ${wall.name} already. Take it out first for another size.`);
  const { at } = planAt(wall), x = wall.outline.map(p => p[0]), [x0, x1] = [Math.min(...x), Math.max(...x)], long = x1 - x0, foot = footOf(wall), floors = start.surfaces.filter(s => FLOORS(s) && Math.abs(under(s, at((x0 + x1) / 2, 0)).z - foot) < 400);
  const lies = (d: number) => { const spans = floors.flatMap(s => over(s, at(x0, d), at(x1, d)).map(([a, b]) => ({ s, a: x0 + a * long, b: x0 + b * long }))).sort((p, q) => p.a - q.a); return { spans, from: spans[0]?.a ?? 0, to: Math.max(...spans.map(p => p.b), 0), sum: spans.reduce((n, p) => n + p.b - p.a, 0) }; };
  const near = lies(3), front = lies(depth - 0.5), whole = (l: typeof near) => l.spans.length > 0 && l.sum > l.to - l.from - 5;
  if (!near.spans.length) throw new Error(`There is no floor along ${wall.name}.`);
  for (const s of start.surfaces) if (s.openings.some(o => o.type === 'drain') && !FLOORS(s) && Math.abs(s.place.tiltDeg) < 20 && area(intersect([poly(s.outline)], [poly([[near.from, 0], [near.to, 0], [near.to, depth], [near.from, depth]].map(([u, d]) => under(s, at(u, d)).at))])) > 1) throw new Error(`A bench ${f(depth)} deep along ${wall.name} would stand on the drain. Make it less deep, take another wall, or put a corner seat in.`);
  // An end of the floor that is neither at the end of the wall nor at a curb is at a seat or another bench.
  const stops = [[near.from, x0], [near.to, x1]].some(([u, edge]) => Math.abs(u - edge) >= 3 && !curbsAt(start, at(u, 0), at(u, depth)).length);
  if (!whole(near) || !whole(front) || stops || Math.abs(near.from - front.from) > 3 || Math.abs(near.to - front.to) > 3) throw new Error(`There is no floor under all of a bench ${f(depth)} deep along ${wall.name}: a seat, another bench, a slanted side or the end of the floor is in the way. Make it less deep, or take another wall.`);
  const u0 = near.from, u1 = near.to, wide = u1 - u0, z = (s: Surface, u: number, d: number) => under(s, at(u, d)).z, footing = Math.max(...front.spans.flatMap(p => [z(p.s, p.a, depth), z(p.s, p.b, depth)])), high = tidy(footing + up), top = tidy(high + FALL * depth);
  const ends = ([['left', u0, x0], ['right', u1, x1]] as const).map(([end, u, edge]) => { const n = Math.abs(u - edge) < 3 ? nookAt(start, wall, end) : null, curbs = n ? [] : curbsAt(start, at(u, 0), at(u, depth)); return { end, u, side: n && (end === 'left' ? n.left : n.right), curbs, lip: curbs.length ? Math.max(...curbs.flatMap(s => s.outline.map(p => toRoom(s, p)[2]))) : null }; });
  for (const e of ends) if (e.lip !== null && high < e.lip + 25) throw new Error('The bench must be higher than the curb.');
  // ---- What gives way ----
  const cut = new Map<string, Surface>(), gone = new Set<string>(), bare = (s: Surface) => [poly((cut.get(s.id) ?? s).outline)], less = (s: Surface, by: Ring) => { const left = subtract(bare(s), [poly(by)]); if (!left.length) gone.add(s.id); else cut.set(s.id, recut(cut.get(s.id) ?? s, left)); };
  const free = (s: Surface, by: Ring) => { const hit = s.openings.find(o => area(intersect([poly(by)], [poly(o.outline)])) > 1); if (hit) throw new Error(`It would cover ${hit.name} in ${s.name}. Make it lower, take another wall, or move that first.`); };
  const v = (h: number) => h - wall.place.z, [a, b] = ends.map(e => e.side ? 5 : 0), band: Ring = [[u0 - a, v(foot) - 3000], [u1 + b, v(foot) - 3000], [u1 + b, v(top)], [u0 - a, v(top)]];
  if (v(top) > Math.min(...[x0, x1].map(e => Math.max(...wall.outline.filter(p => Math.abs(p[0] - e) < 3).map(p => p[1])))) - 25) throw new Error(`${wall.name} is not high enough for it.`);
  free(wall, band); less(wall, band);
  for (const e of ends) {
    if (e.side) { const side = bandOn(e.side, at(e.u, -5), at(e.u, depth), [foot - 3000, foot - 3000], [top + FALL * 5, high]); free(e.side, side); less(e.side, side); }
    for (const c of e.curbs) { const [p, q] = [at(e.u, -5), at(e.u, depth)].map(o => onSurface(c, [...o, c.place.z])[0]); less(c, [[Math.min(p, q), -3000], [Math.max(p, q), -3000], [Math.max(p, q), 3000], [Math.min(p, q), 3000]]); }
  }
  for (const s of floors) {
    const print: Ring = [[u0 - 5, -5], [u1 + 5, -5], [u1 + 5, depth], [u0 - 5, depth]].map(([u, d]) => under(s, at(u, d)).at); if (area(intersect(bare(s), [poly(print)])) < 1) continue;
    const openings = s.openings.map(o => {
      if (area(intersect([poly(print)], [poly(o.outline)])) < 1) return o; const was = bounds([o.outline]), left = subtract([poly(o.outline)], [poly(print)]), now = left.length === 1 ? bounds([left[0].outer]) : null, [w, h] = [was.x1 - was.x0, was.y1 - was.y0], [W, H] = now ? [now.x1 - now.x0, now.y1 - now.y0] : [0, 0];
      if (o.type !== 'drain' || !now || Math.max(w, h) < DRAIN || Math.abs(Math.min(w, h) - Math.min(W, H)) > 1 || Math.max(W, H) < DRAIN) throw new Error(`A bench along ${wall.name} would stand on ${o.name}. Take a wall the drain does not run along, or move the drain first.`);
      notes.push(`${o.name} ran on under it and ends at the bench now, ${f(Math.max(W, H))} long: choose the drain in that length.`); return { ...o, outline: [[now.x0, now.y0], [now.x1, now.y0], [now.x1, now.y1], [now.x0, now.y1]].map(([p, q]): Point => [tidy(p), tidy(q)]) };
    });
    cut.set(s.id, { ...s, openings }); less(s, print);
  }
  // ---- The bench ----
  const group = grouped(start.surfaces).find(g => g.items.some(i => i.item === wall))!, title = group.title || wall.name, names = new Set(start.surfaces.map(s => s.name.toLowerCase())); let name = 'bench'; for (let k = 2; names.has(`${title} ${name} seat`.toLowerCase()); k++) name = `bench ${k}`;
  const m = builder(title, { x: 0, y: 0, z: 0, turnDeg: 0 }, start.surfaces.map(s => s.id), wall.wet), faces = new Map<Role, Surface>(), turn = wall.place.turnDeg, footline = (spans: { s: Surface; a: number; b: number }[], height: (s: Surface, t: number) => number, from: number): Point[] => { const out: Point[] = []; for (const p of spans) for (const t of [p.a, p.b]) if (!out.length || t - from - out.at(-1)![0] > 1) out.push([tidy(t - from), tidy(height(p.s, t))]); return out; };
  faces.set('sill', m.sloped(`${name} seat`, 'other', [at(u0, depth), at(u1, depth), at(u1, 0), at(u0, 0)], [...at(u0, depth), high], turn, FALL));
  faces.set('left', m.upright(`${name} front`, 'other', at(u0, depth), turn, footline(front.spans, (s, t) => z(s, t, depth), u0), [[0, high], [wide, high]]));
  const open = ends.filter(e => !e.side), more: Surface[] = [];
  for (const e of open) {
    // Seen from outside, its left end is at the wall where the wall ends on the left, and at the front where it ends on the right.
    const left = e.end === 'left', inset = left ? e.u + 1 : e.u - 1, spans = floors.flatMap(s => over(s, at(inset, 0), at(inset, depth)).map(([p, q]) => ({ s, a: p * depth, b: q * depth }))).sort((p, q) => p.a - q.a), low: Point[] = e.lip !== null ? [[0, e.lip], [depth, e.lip]] : footline(spans, (s, d) => z(s, inset, d), 0), profile = left ? low : low.map(([d, h]): Point => [depth - d, h]).reverse();
    const s = m.upright(open.length > 1 ? `${name} end, ${e.end}` : `${name} end`, 'other', at(e.u, left ? 0 : depth), turn + (left ? -90 : 90), profile, left ? [[0, top], [depth, high]] : [[0, high], [depth, top]]); if (faces.has('right')) more.push(s); else faces.set('right', s);
  }
  const dress = (s: Surface): Surface => ({ ...s, color: wall.color, outdoors: wall.outdoors, waterproofing: wall.waterproofing, substrate: wall.substrate }); for (const [r, s] of faces) faces.set(r, dress(s));
  const fresh = [...faces.values(), ...more.map(dress)], last = start.surfaces.indexOf(group.items.at(-1)!.item), all = start.surfaces.map(s => cut.get(s.id) ?? s), of = tileAt(start, wall, [(u0 + u1) / 2, v(high) - 10]) ?? tileAt(start, wall, [(u0 + u1) / 2, v(top) + 25]), made = fresh.map(s => s.id);
  let job: Job = { ...start, surfaces: [...all.slice(0, last + 1), ...fresh, ...all.slice(last + 1)].filter(s => !gone.has(s.id)), layers: start.layers.filter(l => !gone.has(l.surface)) };
  if (of) { job = { ...job, layers: [...job.layers, ...lined(job, findSurface(job, wall.id), of, faces)] }; for (const s of more) job = { ...job, layers: [...job.layers, ...lined(job, findSurface(job, wall.id), of, new Map<Role, Surface>([['right', s]]))] }; job = finished(job, wall.id, null, new Set(made), new Set([...cut.keys()].filter(id => !gone.has(id)))); }
  notes.push(`Its top falls ${FALL * 100}% into the shower, our own starting value.`, 'It needs a frame, masonry or foam board under it, which is not on the buying list.', 'The floor keeps its slopes and ends at the bench: a ready tray for the whole floor has to be cut there, if its maker allows it.');
  return { job, made, notes };
}

export type BenchThere = { name: string; wall: Surface; /** From and to along the wall. */ from: number; to: number; depth: number; /** Of its front edge, in the room. */ high: number; /** The same over the highest place of the floor before it. */ up: number; ids: string[] };
const BENCH = /\bbench(?: \d+)? (?:seat|front|end(?:, (?:left|right))?)$/i;
/** Every bench along a wall, made with the shower or put in later. */
export function benchesIn(job: Job): BenchThere[] {
  return job.surfaces.flatMap((seat): BenchThere[] => {
    if (seat.type !== 'other' || !/\bbench(?: \d+)? seat$/i.test(seat.name) || seat.outline.length !== 4 || Math.abs(seat.place.tiltDeg) > 10) return [];
    const stem = seat.name.replace(/ seat$/i, ''), pts = seat.outline.map(p => toRoom(seat, p)).sort((a, b) => a[2] - b[2]), high = pts[0][2], back = pts.slice(2);
    const wall = job.surfaces.find(s => s.type === 'wall' && upright(s) && back.every(p => { const [u, , off] = onSurface(s, p), x = s.outline.map(q => q[0]); return Math.abs(off) < 3 && u > Math.min(...x) - 3 && u < Math.max(...x) + 3; }) && Math.abs(onSurface(s, pts[0])[2]) > 50); if (!wall) return [];
    const u = back.map(p => onSurface(wall, p)[0]).sort((a, b) => a - b), ids = job.surfaces.filter(s => s.name.startsWith(stem) && BENCH.test(s.name) && s.name.slice(stem.length).match(/^ (?:seat|front|end)/i)).map(s => s.id), front = job.surfaces.find(s => ids.includes(s.id) && / front$/i.test(s.name)), feet = front ? front.outline.map(p => toRoom(front, p)[2]).filter(z => z < high - 1) : [];
    return [{ name: stem, wall, from: u[0], to: u[1], depth: tidy(onSurface(wall, pts[0])[2]), high, up: feet.length ? tidy(high - Math.max(...feet)) : usualBench(job.units).up, ids }];
  });
}
export const benchAt = (job: Job, id: string): BenchThere | null => benchesIn(job).find(b => b.ids.includes(id)) ?? null;

/** Takes a bench out: walls, curb and floor go on to the corner again, the floor at the slopes it has. */
export function takeBench(job: Job, id: string): Seated {
  const is = benchAt(job, id); if (!is) throw new Error('This is no bench as the app draws it. Change its surfaces by hand.');
  const { wall, from, to, depth, high, ids } = is, { at } = planAt(wall), top = high + FALL * depth, all = meetings(job), front = job.surfaces.find(s => ids.includes(s.id) && / front$/i.test(s.name)), notes: string[] = [], back = new Map<string, Surface>(), now = (s: Surface) => back.get(s.id) ?? s;
  const floors = [...new Set(all.flatMap(m => m.one.surface === front ? [m.other.surface] : m.other.surface === front ? [m.one.surface] : []).filter(FLOORS))]; if (!front || !floors.length) throw new Error('No floor ends at this bench, so what lies under it is not known. Change its surfaces by hand.');
  // The slopes of a pan meet where they are as high: each goes on where it is the highest.
  const z = (s: Surface, u: number, d: number) => under(s, at(u, d)).z, deep = (u: number, d: number) => Math.max(...floors.map(s => z(s, u, d)));
  const part = (s: Surface, other: Surface, r: Ring): Ring => r.flatMap((p, i): Ring => { const q = r[(i + 1) % r.length], g = ([u, d]: Point) => z(s, u, d) - z(other, u, d), a = g(p), b = g(q); return [...a >= -1e-6 ? [p] : [], ...a * b < 0 && Math.abs(a) > 1e-6 && Math.abs(b) > 1e-6 ? [[p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)] as Point] : []]; });
  const folds: Ring = [];
  for (const s of floors) {
    const own = floors.reduce<Ring>((r, o) => o === s || r.length < 3 ? r : part(s, o, r), [[from, 0], [to, 0], [to, depth + 0.5], [from, depth + 0.5]]); if (own.length < 3) continue; folds.push(...own);
    const openings = s.openings.map(o => {
      if (o.type !== 'drain' || o.outline.length !== 4) return o; const seen = o.outline.map(p => { const q = toRoom(s, p); return onSurface(wall, q); }), off = Math.min(...seen.map(p => p[2])); if (Math.abs(off - depth) > 5) return o;
      const b = bounds([o.outline]); if (Math.max(b.x1 - b.x0, b.y1 - b.y0) < DRAIN) return o; notes.push(`${o.name} runs on to ${wall.name} again.`); return { ...o, outline: o.outline.map((p, i): Point => Math.abs(seen[i][2] - off) < 1 ? under(s, at(seen[i][0], 0)).at.map(tidy) as Point : p) };
    });
    back.set(s.id, { ...recut(s, union([poly(s.outline), poly(own.map(([u, d]) => under(s, at(u, d)).at))])), openings });
  }
  const line = (on: (p: Point) => number | null): Point[] => [...new Map(folds.flatMap(p => { const t = on(p); return t === null ? [] : [[Math.round(t), t] as const]; })).values()].sort((a, b) => a - b).map(t => [t, 0]);
  const bottom = line(p => Math.abs(p[1]) < 0.01 ? p[0] : null).map(([u]): Point => [u, deep(u, 0) - wall.place.z]);
  back.set(wall.id, recut(wall, union([poly(wall.outline), poly([...bottom, [to, top - wall.place.z + 0.5], [from, top - wall.place.z + 0.5]])])));
  for (const [end, u] of [['left', from], ['right', to]] as const) {
    const x = wall.outline.map(p => p[0]), n = Math.abs(u - (end === 'left' ? Math.min(...x) : Math.max(...x))) < 3 ? nookAt(job, wall, end, all) : null, foot = line(p => Math.abs(p[0] - u) < 0.01 ? Math.min(p[1], depth) : null).map(([d]) => [...at(u, d), deep(u, d)] as const);
    if (n) { const side = end === 'left' ? n.left : n.right; back.set(side.id, recut(side, union([poly(side.outline), poly([...foot.map(p => { const [a, b] = onSurface(side, [...p]); return [a, b] as Point; }), ...[[depth, high], [0, top]].map(([d, h]) => { const [a, b] = onSurface(side, [...at(u, d), h + 0.5]); return [a, b] as Point; })])]))); continue; }
    const own = job.surfaces.find(s => ids.includes(s.id) && / end(?:, \w+)?$/i.test(s.name) && Math.abs(onSurface(s, [...at(u, 0), high])[2]) < 3), lip = own ? Math.min(...own.outline.map(p => toRoom(own, p)[2])) : null;
    if (lip !== null && lip > deep(u, 0) + 10) for (const c of curbsAt(job, at(u, 0), at(u, depth + 5))) back.set(c.id, recut(now(c), union([poly(now(c).outline), poly([...foot.map(p => { const [a, b] = onSurface(c, [...p]); return [a, b] as Point; }), ...[depth + 0.5, 0].map(d => { const [a, b] = onSurface(c, [...at(u, d), lip]); return [a, b] as Point; })])])));
  }
  const out = new Set(ids); notes.push('The floor goes on at the slopes it had, up to the wall. A drain that was in the middle of the smaller floor is not in the middle now, and a tray in the build-up was made for the size before.');
  return { job: { ...job, surfaces: job.surfaces.flatMap(s => out.has(s.id) ? [] : [now(s)]), layers: job.layers.filter(l => !out.has(l.surface)), site: siteWithout(job.site, job.surfaces.filter(s => out.has(s.id))) }, made: [], notes };
}
/** Another size: taken out and put in anew. The tile of its wall goes on over it, or the tile it had of its own. */
export function resizeBench(job: Job, id: string, size: Partial<BenchSize>): Seated {
  const is = benchAt(job, id); if (!is) throw new Error('This is no bench as the app draws it. Change its surfaces by hand.');
  return benchBack(addBench(takeBench(job, id).job, is.wall.id, { depth: is.depth, up: is.up, ...size }), job);
}
/** A bench put in anew gets the tile of its own that it had in `job`, started anew for its size. */
export function benchBack(made: Seated, job: Job): Seated {
  const layers = made.job.layers.map((l): typeof l => { if (l.type !== 'field' || !made.made.includes(l.surface)) return l; const own = job.layers.find((o): o is FieldLayer => o.type === 'field' && !o.region && o.surface === l.surface); if (!own) return l; const next = { ...own, id: l.id }; try { const [{ origin: [x, y] }] = suggestStarts({ ...made.job, layers: made.job.layers.map(o => o === l ? next : o) }, next); return { ...next, origin: [tidy(x), tidy(y)] }; } catch { return next; } });
  return { ...made, job: { ...made.job, layers } };
}
