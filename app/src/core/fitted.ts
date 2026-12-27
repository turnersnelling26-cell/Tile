// What is put into a wall that is drawn already, and perhaps tiled: a niche or window with its inside, an outlet, a valve, a door. Also changing its
// size with the inside following, a size that ends at the joints of the tile, and taking it out again.
import { builder } from './build.ts';
import { allStarts, centredStarts, narrowPieces, suggestStarts } from './checks.ts';
import { alsoOn, isWall } from './courses.ts';
import { sealAll } from './edges.ts';
import { area, bounds, intersect, poly, rect, subtract, type Box, type Point, type Poly } from './geometry.ts';
import { newId, siteWithout, type Edge, type FieldLayer, type Job, type Layer, type Opening, type Surface } from './job.ts';
import { contains, layerAreas, layoutSurface } from './layout.ts';
import { insideOf } from './openings.ts';
import { flangeSize, READY_DEPTH, readyChoices, readyIn, type Ready, type ReadyChoice } from './niches.ts';
import { sameFace } from './mix.ts';
import { ENDS, repeatOf, toMeet, type Axis } from './place.ts';
import { asPart, type Catalog } from './products.ts';
import { newHole, roundOf } from './round.ts';
import { lowsOf } from './rows.ts';
import { corners, decideCorners, edgeAt, meetings, outsides, reshape, withEdge, type Meeting, type Side } from './sides.ts';
import { newOpening } from './starter.ts';
import { findSurface, toRoom } from './surface.ts';
import { onSurface } from './things.ts';
import { formatLength, inches, tidy, type Units } from './units.ts';
import { grouped } from './words.ts';

export type Fit = 'niche' | 'valve' | 'outlet' | 'window' | 'door';
/** Usual sizes to start from, in inches and in mm: ours, not from a standard. `up` is the height of the middle over the foot of the wall, where one is usual. */
const USUAL: Record<Fit, { name: string; in: [number, number, number]; mm: [number, number, number] }> = {
  niche: { name: 'Niche', in: [12, 24, 3.5], mm: [300, 600, 90] }, valve: { name: 'Valve', in: [4, 4, 0], mm: [100, 100, 0] }, outlet: { name: 'Outlet', in: [2.25, 3.75, 0], mm: [57, 95, 0] } /* the box, not its plate: boxes.ts */,
  window: { name: 'Window', in: [24, 36, 0], mm: [600, 900, 0] }, door: { name: 'Door', in: [32, 80, 0], mm: [800, 2050, 0] },
};
export const FITS = Object.keys(USUAL) as Fit[];
export type FitSize = { width: number; height: number; /** Of a niche, or of the sides of a window; 0 for none. */ depth: number };
export const usualSize = (kind: Fit, units: Units): FitSize => { const u = USUAL[kind], [width, height, depth] = units === 'in' ? u.in.map(inches) : u.mm; return { width, height, depth }; };
/** How much the sill of a niche falls into the room: the same starting value as in a new shower. */
const FALL = 0.02;
/** Two studs of 1 1/2 in, half of each on either side of the bay. */
const STUD = inches(1.5);
/** Inside, surfaces are made at right angles to a plumb wall. */
const PLUMB = 1;

export type Role = 'back' | 'sill' | 'top' | 'left' | 'right';
const FACES: Role[] = ['back', 'sill', 'top', 'left', 'right'];
type Hollow = { box: Box; depth: number; /** Of the sill. */ fall: number; faces: { back: boolean; sill: boolean } };
/** The faces inside a hole in a wall, in the place of the room where they are. */
function hollow(wall: Surface, { box: b, depth, fall, faces }: Hollow, title: string, name: string, taken: string[]): Map<Role, Surface> {
  const { x, y, z, turnDeg } = wall.place, b2 = builder(title, { x, y, z, turnDeg }, taken, wall.wet);
  b2.inside(name, [0, 0], 0, { across: b.x0, up: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, depth }, fall, faces);
  return new Map(b2.surfaces.map(s => [FACES.find(r => s.name.endsWith(`, ${r}`))!, s]));
}

export type Inside = Hollow & { ids: Map<Role, string> };
/** The inside of a niche or window, when it is still as the app builds it; null when there is none, `other` when it was drawn or corrected by hand. */
export function readInside(job: Job, wall: Surface, o: Opening, all: Meeting[] = meetings(job)): Inside | null | 'other' {
  const group = insideOf(wall, o, all).map(id => findSurface(job, id)); if (!group.length) return null;
  const turned = (s: Surface) => ((s.place.turnDeg - wall.place.turnDeg) % 360 + 540) % 360 - 180, tilt = (s: Surface) => Math.abs(s.place.tiltDeg), b = bounds([o.outline]);
  const roleOf = (s: Surface): Role => tilt(s) > 135 ? 'top' : tilt(s) < 45 ? 'sill' : Math.abs(turned(s)) < 45 ? 'back' : turned(s) > 0 ? 'left' : 'right';
  const ids = new Map(group.map(s => [roleOf(s), s.id])), top = ids.has('top') ? bounds([findSurface(job, ids.get('top')!).outline]) : null;
  if (ids.size !== group.length || !top || !ids.has('left') || !ids.has('right') || o.outline.length !== 4) return 'other';
  const sill = ids.has('sill') ? findSurface(job, ids.get('sill')!) : null, is: Hollow = { box: b, depth: tidy(top.y1 - top.y0), fall: sill ? Math.tan(sill.place.tiltDeg * Math.PI / 180) : 0, faces: { back: ids.has('back'), sill: sill !== null } };
  for (const [role, s] of hollow(wall, is, 'x', 'x', [])) {
    const now = findSurface(job, ids.get(role)!);
    if (now.outline.length !== s.outline.length || now.outline.some((p, i) => { const q = toRoom(now, p), r = toRoom(s, s.outline[i]); return Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]) > 1; })) return 'other';
  }
  return { ...is, ids };
}

/** Why an opening cannot be here, in words; null when it can. */
export function whyNot(wall: Surface, outline: Point[], but?: string): string | null {
  const own = [poly(outline)];
  if (area(subtract(own, [poly(wall.outline)])) > 1) return `It would run past the edge of ${wall.name}.`;
  const hit = wall.openings.find(o => o.id !== but && area(intersect(own, [poly(o.outline)])) > 1);
  return hit ? `It would overlap ${hit.name}.` : null;
}
/** What the framing has to allow, in words. */
export function framing(job: Job, { width, depth }: { width: number; depth: number }): string[] {
  const studs = job.build?.studs ?? inches(16), clear = studs - STUD, f = (n: number) => formatLength(n, job.units);
  if (!depth) return [];
  return [width > clear + 0.5 ? `${f(width)} is wider than the ${f(clear)} between studs ${f(studs)} apart, so a stud has to be cut and framed round. Ask whether the wall carries load.`
    : `Between studs ${f(studs)} apart there are ${f(clear)}. Find the studs before you settle the place.`,
    ...(depth > inches(3.5) + 0.5 ? [`${f(depth)} is deeper than a 2 x 4 stud (3 1/2 in).`] : [])];
}

/** The front field tile at a place of a surface. */
export const tileAt = (job: Job, s: Surface, at: Point): FieldLayer | undefined => job.layers.findLast((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && (!l.region || contains([l.region], at)));
/** The wall's tile on the faces inside. Rows run on level, joints of the back stand behind those of the wall, and narrow faces start where fewest narrow cuts are left. */
export function lined(job: Job, wall: Surface, of: FieldLayer, faces: Map<Role, Surface>): Layer[] {
  const added: Layer[] = [];
  for (const [role, s] of faces) {
    const [l] = alsoOn({ ...job, layers: [...job.layers, ...added] }, of, [s], taken => newId(of.id, taken)) as FieldLayer[];
    const u = onSurface(s, toRoom(wall, of.origin))[0];
    try { const { origin: [x, y] } = role === 'back' ? { origin: [u, l.origin[1]] } : suggestStarts({ ...job, layers: [...job.layers, l] }, l)[0]; added.push({ ...l, origin: [tidy(x), role === 'left' || role === 'right' ? l.origin[1] : tidy(y)] }); }
    catch { added.push(l); }
  }
  return added;
}
/** Corners, trim and sealant round new faces, done the way the rest of the job has them. `id`: the opening they lie in, or null when they stand before the surfaces in `beside`, of which only the sides that touch them change. */
export function finished(job: Job, wall: string, id: string | null, made: Set<string>, beside: Set<string> = new Set()): Job {
  const touch = new Set(beside.size ? meetings(job).flatMap(m => ([[m.one, m.other], [m.other, m.one]] as const).flatMap(([x, y]) => beside.has(x.surface.id) && !x.opening && made.has(y.surface.id) ? [`${x.surface.id}/${x.side}`] : [])) : []);
  const mine = (e: { surface: { id: string }; opening: { id: string } | null }) => made.has(e.surface.id) || id !== null && e.surface.id === wall && e.opening?.id === id;
  const only = (next: Surface[]) => ({ ...job, surfaces: job.surfaces.map((s, i) => { const at = (e: Edge) => id !== null && s.id === wall && e.opening === id || e.opening === null && touch.has(`${s.id}/${e.side}`); return made.has(s.id) ? next[i] : s.id === wall || beside.has(s.id) ? { ...s, edges: [...s.edges.filter(e => !at(e)), ...next[i].edges.filter(at)] } : s; }) });
  // What the other corners that stand out are trimmed with, and those that stand in are sealed or taped with.
  const trims = job.surfaces.flatMap(s => s.edges).find(e => typeof e.laps === 'number' && e.strips.length), sealant = job.surfaces.flatMap(s => s.edges).find(e => e.sealant)?.sealant;
  const band = corners(job).map(c => edgeAt(c.one)).find(e => e.strips.length && e.laps === null);
  job = only(decideCorners(job));
  const put = (x: Side, patch: Partial<Edge>) => { job = { ...job, surfaces: job.surfaces.map(s => s.id === x.surface.id ? { ...s, edges: withEdge({ ...x, surface: s }, patch) } : s) }; };
  if (trims) for (const c of outsides(job)) if (mine(c.one) && typeof edgeAt(c.one).laps === 'number') put(c.one, { laps: trims.laps, strips: trims.strips });
  if (band) { const seen = new Set<string>(); for (const c of corners(job)) { const key = [c.one, c.other].map(x => `${x.surface.id}/${x.opening?.id}/${x.side}`).sort().join(); if (mine(c.one) && (id === null || mine(c.other)) && !seen.has(key)) { seen.add(key); put(c.one, { strips: band.strips }); } } }
  return sealant ? only(sealAll(job, sealant, true)) : job;
}

/** Niches are counted over the whole job, as the builder of a shower names them; the rest on each wall. */
function nameFor(job: Job, wall: Surface, kind: Fit): string {
  const title = USUAL[kind].name, names = new Set((kind === 'niche' ? job.surfaces : [wall]).flatMap(s => s.openings.map(o => o.name)));
  if (kind !== 'niche' && !names.has(title)) return title;
  let n = kind === 'niche' ? 1 : 2; while (names.has(`${title} ${n}`) || n === 1 && names.has(title)) n++;
  return `${title} ${n}`;
}
export type Fitted = { job: Job; opening: string; /** Ids of the faces inside. */ inside: string[]; notes: string[] };
/** Puts something into a wall with its middle at `at`. A niche gets back, sill, top and sides, and the tile of the wall runs on into it. Throws, in words, when there is no room for it. */
export function fitIn(job: Job, surface: string, kind: Fit, at: Point, size: Partial<FitSize> = {}, name?: string): Fitted {
  const wall = findSurface(job, surface), { width: w, height: h, depth } = { ...usualSize(kind, job.units), ...size };
  if (!(w > 0 && h > 0 && depth >= 0)) throw new Error('Every size must be more than zero.');
  const type = kind === 'valve' ? 'pipe' : kind, id = newId(kind, wall.openings.map(o => o.id)), called = name || nameFor(job, wall, kind);
  const box: Box = { x0: tidy(at[0] - w / 2), y0: tidy(at[1] - h / 2), x1: tidy(at[0] + w / 2), y1: tidy(at[1] + h / 2) };
  const made: Opening = type === 'pipe' ? newHole(id, called, at, w) : newOpening(id, called, type, box.x0, box.y0, tidy(w), tidy(h)), no = whyNot(wall, made.outline);
  if (no) throw new Error(no);
  const plain = { job: { ...job, surfaces: job.surfaces.map(s => s === wall ? reshape(s, { openings: [...s.openings, made] }) : s) }, opening: id, inside: [], notes: [] };
  if (!depth || kind !== 'niche' && kind !== 'window') return plain;
  if (!isWall(wall) || Math.abs(wall.place.tiltDeg - 90) > PLUMB) return { ...plain, notes: [`${wall.name} is not a plumb wall, so only the hole is drawn, without its inside.`] };
  return { ...hollowOut(plain.job, surface, id, depth), opening: id };
}

/** Gives a hole in a wall its inside, for a niche that was only drawn as a hole. */
export function hollowOut(job: Job, surface: string, id: string, depth: number): Fitted {
  const wall = findSurface(job, surface), o = wall.openings.find(x => x.id === id)!, box = bounds([o.outline]), h = box.y1 - box.y0;
  if (o.outline.length !== 4) throw new Error(`${o.name} is not a rectangle.`);
  if (Math.abs(wall.place.tiltDeg - 90) > PLUMB) throw new Error(`${wall.name} is not plumb.`);
  if (FALL * depth >= h) throw new Error(`${o.name} is too low for its sill to slope.`);
  const title = grouped(job.surfaces).find(g => g.items.some(x => x.item === wall))?.title || wall.name, word = o.name.toLowerCase().replace(/ 1$/, ''), names = new Set(job.surfaces.map(s => s.name.toLowerCase()));
  let name = word; for (let n = 2; names.has(`${title} ${name}, top`.toLowerCase()); n++) name = `${word.replace(/ \d+$/, '')} ${n}`;
  const faces = hollow(wall, { box, depth, fall: FALL, faces: { back: o.type !== 'window', sill: true } }, title, name, job.surfaces.map(s => s.id));
  for (const [r, s] of faces) faces.set(r, { ...s, color: wall.color, outdoors: wall.outdoors, waterproofing: wall.waterproofing, substrate: wall.substrate });
  // Beside the surfaces of its space, so that the list stays in order.
  const group = grouped(job.surfaces).find(g => g.items.some(x => x.item === wall))!.items.map(x => x.item), last = job.surfaces.indexOf(group.at(-1)!), surfaces = [...job.surfaces.slice(0, last + 1), ...faces.values(), ...job.surfaces.slice(last + 1)];
  let next: Job = { ...job, surfaces };
  const of = tileAt(job, wall, [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2]);
  if (of) next = { ...next, layers: [...next.layers, ...lined(next, wall, of, faces)] };
  const ids = [...faces.values()].map(s => s.id), notes = [`The sill falls ${FALL * 100}% into the room, our own starting value.`, ...framing(job, { width: box.x1 - box.x0, depth })];
  return { job: of ? finished(next, surface, id, new Set(ids)) : next, opening: id, inside: ids, notes };
}

/** Another size or place for an opening, and another depth, with its inside and the tile there following. `loose` says that an inside is there that could not follow, because it was drawn or measured by hand;
 *  `unready` that it was a ready-made niche and is none any more, because that comes in its own size only. */
export function resize(job: Job, surface: string, id: string, to: Box, depth?: number): { job: Job; loose: boolean; unready: boolean } {
  const next = resized(job, surface, id, to, depth), o = findSurface(job, surface).openings.find(x => x.id === id)!, r = o.ready;
  if (!r || Math.abs(to.x1 - to.x0 - r.size[0]) < 1 && Math.abs(to.y1 - to.y0 - r.size[1]) < 1 && (depth === undefined || Math.abs(depth - READY_DEPTH) < 1)) return { ...next, unready: false };
  return { ...next, job: byHand(next.job, surface, id), unready: true };
}
function resized(job: Job, surface: string, id: string, to: Box, depth?: number): { job: Job; loose: boolean } {
  const wall = findSurface(job, surface), o = wall.openings.find(x => x.id === id)!, was = bounds([o.outline]), round = roundOf(o), is = round ? null : readInside(job, wall, o);
  const map = ([x, y]: Point): Point => [tidy(to.x0 + (x - was.x0) * (to.x1 - to.x0) / (was.x1 - was.x0)), tidy(to.y0 + (y - was.y0) * (to.y1 - to.y0) / (was.y1 - was.y0))], outline = o.outline.map(map), no = whyNot(wall, outline, id);
  if (!(to.x1 - to.x0 > 1 && to.y1 - to.y0 > 1) || depth !== undefined && !(depth > 1)) throw new Error('Every size must be more than zero.');
  if (no) throw new Error(no);
  const next = { ...job, surfaces: job.surfaces.map(s => s === wall ? reshape(s, { openings: s.openings.map(x => x === o ? { ...o, outline } : x) }) : s) };
  if (!is || is === 'other') return { job: next, loose: is === 'other' };
  const deep = depth ?? is.depth; if (is.fall * deep >= to.y1 - to.y0) throw new Error(`${o.name} would be too low for its sill to slope.`);
  const fresh = hollow(wall, { ...is, box: { x0: tidy(to.x0), y0: tidy(to.y0), x1: tidy(to.x1), y1: tidy(to.y1) }, depth: deep }, 'x', 'x', []), role = new Map([...is.ids].map(([r, s]) => [s, r]));
  // Its tile stays where it is in the room, so rows that met still meet.
  const shift = new Map<string, Point>();
  const surfaces = next.surfaces.map(s => { const r = role.get(s.id); if (!r) return s; const now = { ...s, outline: fresh.get(r)!.outline, place: fresh.get(r)!.place }, [u, v] = onSurface(now, toRoom(s, [0, 0])); shift.set(s.id, [u, v]); return now; });
  const by = ([x, y]: Point, [u, v]: Point): Point => [tidy(x + u), tidy(y + v)];
  const layers = next.layers.map((l): Layer => { const d = shift.get(l.surface); return !d || !d[0] && !d[1] ? l : l.type === 'field' ? { ...l, origin: by(l.origin, d), region: l.region && l.region.map(p => by(p, d)) } : l.type === 'border' ? l : { ...l, center: by(l.center, d) }; });
  return { job: { ...next, surfaces, layers }, loose: false };
}

/** Takes an opening to another wall, with its inside, its tile, trim and sealant, and what stands in it, all as they are. `at`: its lower left corner there; without a height it stays as high in the room.
 *  Tile that ran on from the old wall is laid anew to run on from the new one. Throws, in words, when it cannot go there. */
export function moveTo(job: Job, surface: string, id: string, to: string, at: { x: number; y?: number }): { job: Job; opening: string; relaid: string[] } {
  const wall = findSurface(job, surface), next = findSurface(job, to), o = wall.openings.find(x => x.id === id)!, b = bounds([o.outline]);
  for (const s of [wall, next]) if (!isWall(s) || Math.abs(s.place.tiltDeg - 90) > PLUMB) throw new Error(`${s.name} is not a plumb wall.`);
  const y = at.y ?? tidy(b.y0 + wall.place.z - next.place.z), by: Point = [at.x - b.x0, y - b.y0], outline = o.outline.map((p): Point => [tidy(p[0] + by[0]), tidy(p[1] + by[1])]), no = whyNot(next, outline); if (no) throw new Error(no);
  const now = newId(o.type === 'pipe' ? 'valve' : o.type, next.openings.map(x => x.id)), inside = new Set(roundOf(o) ? [] : insideOf(wall, o, meetings(job)));
  // Its lower left corner goes from the one wall to the other, and all that hangs on it turns with it.
  const from = toRoom(wall, [b.x0, b.y0]), goes = toRoom(next, [at.x, y]), turn = next.place.turnDeg - wall.place.turnDeg, c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), round = (d: number) => { const n = tidy(((d % 360) + 360) % 360); return n > 180 ? n - 360 : n; };
  const move = <P extends { x: number; y: number; z: number }>(p: P): P => ({ ...p, x: tidy(goes[0] + (p.x - from[0]) * c - (p.y - from[1]) * s), y: tidy(goes[1] + (p.x - from[0]) * s + (p.y - from[1]) * c), z: tidy(p.z + goes[2] - from[2]) });
  const stands = (t: Job['things'][number]): boolean => { const [u, v, off] = onSurface(wall, [t.at.x, t.at.y, t.at.z]); return inside.size > 0 && off < -10 && off > -1000 && u > b.x0 - 1 && u < b.x1 + 1 && v > b.y0 - 1 && v < b.y1 + 1; };
  const surfaces = job.surfaces.map(x => x === wall ? reshape(x, { openings: x.openings.filter(q => q !== o) }) : x === next ? (r => ({ ...r, edges: [...r.edges, ...wall.edges.filter(e => e.opening === id).map(e => ({ ...e, opening: now }))] }))(reshape(x, { openings: [...x.openings, { ...o, id: now, outline }] }))
    : inside.has(x.id) ? { ...x, color: x.color === wall.color ? next.color : x.color, place: { ...move(x.place), turnDeg: round(x.place.turnDeg + turn) } } : x);
  let out: Job = { ...job, surfaces, things: job.things.map(t => stands(t) ? { ...t, at: move(t.at), turnDeg: round(t.turnDeg + turn) } : t) };
  const old = tileAt(job, wall, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), of = tileAt(out, findSurface(out, to), [at.x + (b.x1 - b.x0) / 2, y + (b.y1 - b.y0) / 2]), relaid: string[] = [];
  if (old && of) {
    const is = readInside(out, findSurface(out, to), findSurface(out, to).openings.at(-1)!), roles = is && is !== 'other' ? [...is.ids] : [], ran = (l: Layer): l is FieldLayer => l.type === 'field' && !l.region && l.material === old.material;
    const faces = new Map(roles.flatMap(([r, x]) => out.layers.some(l => l.surface === x && ran(l)) ? [[r, findSurface(out, x)] as const] : []));
    if (faces.size) {
      const fresh = new Map(lined({ ...out, layers: out.layers.filter(l => !(ran(l) && [...faces.values()].some(f => f.id === l.surface))) }, findSurface(out, to), of, faces).map(l => [l.surface, l]));
      out = { ...out, layers: out.layers.map(l => { const f = ran(l) && fresh.get(l.surface); return f ? { ...f, id: l.id, name: l.name } : l; }) }; relaid.push(...fresh.keys());
    }
  }
  return { job: out, opening: now, relaid };
}

/** The parts of the job with one line for each kind of ready niche in it: a new one is counted from the drawing, and one that is gone leaves the list. */
function withParts(job: Job, c: Catalog | null): Job {
  const inside = readyIn(job), same = (r: Ready, n?: { product: string; item: string }) => n?.product === r.product && n.item === r.item;
  const parts = job.parts.filter(p => p.counts?.by !== 'ready-niches' || !p.role?.startsWith('ready-niche') || inside.some(x => same(x.ready, p.counts!.niche)));
  for (const { ready: r } of inside) {
    const p = c?.products.find(x => x.id === r.product), i = p?.items.find(x => x.sku === r.item); if (!c || !p || !i || parts.some(x => x.role?.startsWith('ready-niche') && same(r, x.counts?.niche))) continue;
    parts.push({ ...asPart(c, p, i, newId(`ready-niche ${r.item}`, parts.map(x => x.id)), 1, ''), role: `ready-niche`, counts: readyCounts(r), dry: ['ready-niches'] });
  }
  return parts.length === job.parts.length && parts.every((p, k) => p === job.parts[k]) ? job : { ...job, parts };
}
export const readyCounts = (r: Ready): NonNullable<Job['parts'][number]['counts']> => ({ by: 'ready-niches', on: ['ready-niches'], per: 1, step: [0, 0], less: 0, niche: { product: r.product, item: r.item } });
/** The faces inside an opening, changed. */
const within = (job: Job, wall: string, id: string, change: (s: Surface) => Surface): Job => { const w = findSurface(job, wall), ids = new Set(insideOf(w, w.openings.find(o => o.id === id)!, meetings(job))); return { ...job, surfaces: job.surfaces.map(s => ids.has(s.id) ? change(s) : s) }; };
/** A niche that was ready-made is built on site after all, in the size it has: its inside is lined and kept dry as its wall is. */
export function byHand(job: Job, surface: string, id: string): Job {
  const wall = findSurface(job, surface), next = { ...job, surfaces: job.surfaces.map(s => s === wall ? { ...s, openings: s.openings.map(o => { if (o.id !== id) return o; const { ready: _, ...plain } = o; return plain; }) } : s) };
  return withParts(within(next, surface, id, s => ({ ...s, waterproofing: wall.waterproofing, substrate: wall.substrate })), null);
}
/** Makes a niche a ready-made one: it takes that size, its lower edge and its middle stay, its inside needs neither board nor membrane, and it goes on the buying list. Throws, in words, when it does not fit. */
export function setReady(job: Job, c: Catalog, surface: string, id: string, { ready, p }: ReadyChoice): Job {
  const wall = findSurface(job, surface), o = wall.openings.find(x => x.id === id)!, is = roundOf(o) ? 'other' as const : readInside(job, wall, o);
  if (o.type !== 'niche' || is === 'other' || o.outline.length !== 4) throw new Error(`${o.name} was not drawn as a plain niche, so its size cannot be changed for a ready-made one.`);
  const b = bounds([o.outline]), mid = (b.x0 + b.x1) / 2, [w, h] = ready.size, to: Box = { x0: tidy(mid - w / 2), y0: b.y0, x1: tidy(mid - w / 2 + w), y1: tidy(b.y0 + h) }, [W, H] = flangeSize(ready);
  const no = whyNot(wall, rect(mid - W / 2, b.y0 - ready.flange[1], W, H), id); if (no) throw new Error(`With its flange it is ${formatLength(W, job.units)} x ${formatLength(H, job.units)}. ${no}`);
  let next = resized(job, surface, id, to, is ? READY_DEPTH : undefined).job; if (!is) next = hollowOut(next, surface, id, READY_DEPTH).job;
  next = { ...next, surfaces: next.surfaces.map(s => s.id === surface ? { ...s, openings: s.openings.map(x => x.id === id ? { ...x, ready } : x) } : s) };
  // Bands and membrane inside it came from building it by hand.
  const bands = new Set(next.materials.filter(m => m.type === 'strip' && m.product && c.products.find(x => x.id === m.product)?.kind === 'band').map(m => m.id));
  next = within(next, surface, id, s => ({ ...s, waterproofing: null, substrate: `Ready-made niche, ${p.name}`, edges: s.edges.map(e => e.strips.some(x => bands.has(x)) ? { ...e, strips: e.strips.filter(x => !bands.has(x)) } : e) }));
  return withParts(next, c);
}

/** A job with new surfaces whose ready-made niches (`Recess.ready`) go onto the buying list, their insides without board and membrane. */
export function takeReady(job: Job, c: Catalog, made: string[]): Job {
  const all = readyChoices(c), ids = new Set(made);
  for (const { wall, opening: o, ready: r } of readyIn(job)) { const x = ids.has(wall.id) ? all.find(x => x.ready.product === r.product && x.ready.item === r.item) : undefined; if (x) job = setReady(job, c, wall.id, o.id, x); }
  return job;
}

/** Takes an opening out, with its inside and the tile on it. */
export function fillIn(job: Job, surface: string, id: string): Job {
  const wall = findSurface(job, surface), o = wall.openings.find(x => x.id === id)!, gone = new Set(roundOf(o) ? [] : insideOf(wall, o, meetings(job)));
  return withParts({ ...job, surfaces: job.surfaces.flatMap(s => gone.has(s.id) ? [] : s === wall ? [reshape(s, { openings: s.openings.filter(x => x !== o) })] : [s]), layers: job.layers.filter(l => !gone.has(l.surface)), site: gone.size ? siteWithout(job.site, job.surfaces.filter(s => gone.has(s.id))) : job.site }, null);
}

/** Pieces of tile too narrow to cut well on these surfaces. One that cannot be laid out counts none: the checks name it. */
export const narrowOn = (job: Job, ids: string[]): number => ids.reduce((n, id) => { try { return n + narrowPieces(job, layoutSurface(job, id)).length; } catch { return n; } }, 0);
/** The faces inside an opening, by id. */
export const facesOf = (job: Job, wall: string, id: string): string[] => { const w = findSurface(job, wall), o = w.openings.find(x => x.id === id); return !o || roundOf(o) ? [] : insideOf(w, o, meetings(job)); };
/** Whether single tiles of a wall have their colors by a composition. */
const inPicture = (job: Job, wall: string): boolean => !!job.composed?.some(r => r.surfaces.includes(wall) || r.along?.includes(wall));
/** The face inside an opening that lies behind it, level with its wall. */
const backOf = (job: Job, wall: string, id: string): string | null => { const w = findSurface(job, wall); return facesOf(job, wall, id).find(f => { const { place: p } = findSurface(job, f); return Math.abs(p.tiltDeg - w.place.tiltDeg) < PLUMB && Math.abs(((p.turnDeg - w.place.turnDeg) % 360 + 540) % 360 - 180) < PLUMB; }) ?? null; };
/** The back of a niche in a composed wall on the grid of that wall, where it has the same tile in the same pattern: otherwise a figure that runs through it is broken off at its edge. */
export function backOnGrid(job: Job, wall: string, id: string): Job {
  const back = inPicture(job, wall) ? backOf(job, wall, id) : null; if (!back) return job;
  const w = findSurface(job, wall), b = bounds([w.openings.find(o => o.id === id)!.outline]), of = tileAt(job, w, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), tile = (l: FieldLayer) => job.materials.find(m => m.id === l.material)!; if (!of) return job;
  const [u, v] = onSurface(findSurface(job, back), toRoom(w, of.origin)), origin: Point = [tidy(u), tidy(v)];
  return { ...job, layers: job.layers.map(l => l.type === 'field' && l.surface === back && !l.region && sameFace(tile(l), tile(of)) && l.rotationDeg === of.rotationDeg && l.joint === of.joint && JSON.stringify(l.pattern) === JSON.stringify(of.pattern) && Math.hypot(l.origin[0] - u, l.origin[1] - v) > 0.05 ? { ...l, origin } : l) };
}
/** The tile on the faces inside a niche started anew where narrow strips are left on them, as after it got another size. Side to side first, so that its rows go on standing level with those of the wall; other tile than that of the wall has no rows to keep. */
export function cleanInside(job: Job, wall: string, id: string): Job {
  job = backOnGrid(job, wall, id); const held = inPicture(job, wall) ? backOf(job, wall, id) : null; // a figure runs on through the back
  const w = findSurface(job, wall), b = bounds([w.openings.find(x => x.id === id)!.outline]), round = tileAt(job, w, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])?.material;
  for (const face of facesOf(job, wall, id)) if (face !== held) for (const { id: layer } of job.layers.filter(l => l.type === 'field' && !l.region && l.surface === face)) {
    let bad = narrowOn(job, [face]); if (!bad) break;
    const l = job.layers.find((x): x is FieldLayer => x.id === layer && x.type === 'field')!, level = l.material === round && Math.abs(findSurface(job, face).place.tiltDeg - 90) < 45, starts = centredStarts(job, l).map(s => s.origin);
    for (const [x, y] of [...starts.map(([x]): Point => [x, l.origin[1]]), ...level ? [] : [...starts, allStarts(job, l)[0].origin]]) { const next = { ...job, layers: job.layers.map(q => q.id === layer ? { ...l, origin: [tidy(x), tidy(y)] as Point } : q) }, now = narrowOn(next, [face]); if (now < bad) { bad = now; job = next; } }
  }
  return job;
}
/** An opening and its inside as they were in an earlier state of the same job. */
export function asBefore(job: Job, was: Job, wall: string, id: string): Job {
  const ids = new Set(facesOf(was, wall, id)), o = findSurface(was, wall).openings.find(x => x.id === id)!;
  return { ...job, surfaces: job.surfaces.map(s => s.id === wall ? { ...s, openings: s.openings.map(x => x.id === id ? o : x) } : ids.has(s.id) ? findSurface(was, s.id) : s), layers: job.layers.map(l => ids.has(l.surface) ? was.layers.find(x => x.id === l.id) ?? l : l) };
}

/** mm: no niche is made lower or narrower than this to end at joints. Our own choice. */
const LEAST = 150;
/** By itself a niche gets at most a third larger or smaller, and its middle moves at most 4 in sideways, where the studs decide, and 6 1/4 in up or down, half a row of 12 in tile: it has to go on holding tall bottles, within reach, where it was wanted. Beside large tile that can
 *  mean that a side stays between two joints. Our own choice. */
export const NEARBY = { share: 1 / 3, shift: [inches(4), inches(6.25)] as [number, number] };
/** The size nearest to what an opening has, whose sides all lie at joints of the tile, so that whole tile goes round it. `across` and `up` are false where the pattern has no even rows that way, or where nothing
 *  fits; `turns`: at its left and right (or above and below, with tile stood up) more than one row of an offset pattern ends, so that whole tile and cuts take turns there: an opening that fits between two studs is not made wider than that. Null when neither way can be done. */
export function toWhole(...a: Parameters<typeof wholeSizes>): { box: Box; across: boolean; up: boolean; turns: boolean } | null { const to = wholeSizes(...a); if (!to) return null; const { other, ...own } = to; return own; }
/** `off`: how far its middle would go (mm). */
type Other = { size: number; off: number };
/** The same, with the nearest size on the other side of what it has, larger or smaller, where that fits too (mm). */
export function wholeSizes(job: Job, l: FieldLayer, id: string, /** How much larger or smaller it may get, as a part of its size, and how far its middle may go, side to side and up or down (mm). */ may: { share: number; shift: [number, number] } = { share: Infinity, shift: [Infinity, Infinity] }, /** The area of the tile, where it is known: it stays the same wherever the tile starts. */ known?: Poly[]): { box: Box; across: boolean; up: boolean; turns: boolean; other?: { across?: Other; up?: Other } } | null {
  const wall = findSurface(job, l.surface), o = wall.openings.find(x => x.id === id), r = repeatOf(job, l), room = known ?? layerAreas(job, l.surface).get(l)?.room, meet = r && room && toMeet(wall, l, room, true).find(m => m.opening.id === id);
  if (!o || !r || !meet) return null;
  const b = bounds([o.outline]), box: Box = { ...b }, clear = (job.build?.studs ?? inches(16)) - STUD, did: [boolean, boolean] = [false, false], other: { across?: Other; up?: Other } = {}, along = (Math.round(l.rotationDeg / 90) % 2 ? 1 : 0) as Axis; let turns = false;
  // Its height first: that decides beside which rows it lies.
  for (const axis of [1 - along, along] as Axis[]) {
    if (!r.even[axis]) continue;
    const [lo, hi] = (axis ? ['y0', 'y1'] : ['x0', 'x1']) as [keyof Box, keyof Box], step = r.step[axis], span = b[hi] - b[lo], most = axis === 0 && span <= clear + 0.5 ? clear + 0.5 : Infinity;
    const near = (from: number, at: number) => { const d = (((at - from) % step) + step) % step; return [d - 2 * step, d - step, d, d + step].map(n => Math.abs(n) < 0.05 ? 0 : n); };
    const [cl, ch] = (axis ? ['x0', 'x1'] : ['y0', 'y1']) as [keyof Box, keyof Box], lows = lowsOf(l, r, axis, meet.box[cl] + box[cl] - b[cl], meet.box[ch] + box[ch] - b[ch]);
    const all = lows.flatMap(low => near(meet.box[lo], low + r.tile[axis])).flatMap(p => lows.flatMap(low => near(meet.box[hi], low)).map(q => [p, q])).filter(([p, q]) => {
      const now = { ...box, [lo]: b[lo] + p, [hi]: b[hi] + q }, long = span + q - p;
      return Math.abs(long - span) <= span * may.share && Math.abs(p + q) / 2 <= may.shift[axis] && long >= Math.min(LEAST, span) && long <= most && whyNot(wall, rect(now.x0, now.y0, now.x1 - now.x0, now.y1 - now.y0), id) === null;
    // The size nearest to what it has, smaller or larger; of the places for that size the nearest.
    }).map(([p, q]) => ({ p, q, by: Math.round(2 * (q - p)) / 2, shift: Math.abs(p + q) })).sort((x, y) => Math.abs(x.by) - Math.abs(y.by) || x.shift - y.shift), best = all.length ? [all[0].p, all[0].q] : null, next = best && all[0].by ? all.find(x => x.by && Math.sign(x.by) !== Math.sign(all[0].by)) : undefined;
    if (next) other[axis ? 'up' : 'across'] = { size: tidy(span + next.q - next.p), off: next.shift / 2 };
    if (best) { box[lo] = tidy(b[lo] + best[0]); box[hi] = tidy(b[hi] + best[1]); did[axis] = true; if (lows.length > 1) turns = true; }
  }
  return did[0] || did[1] ? { box, across: did[0], up: did[1], turns, ...Object.keys(other).length ? { other } : {} } : null;
}

export type Distance = { end: 'left' | 'right' | 'bottom' | 'top'; from: Point; to: Point; length: number };
/** From the middle of each side of a box straight to the edge of the wall: what a setter measures to find its place. */
export function distances(wall: Surface, b: Box): Distance[] {
  const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2, at = (axis: Axis, value: number, from: number, way: 1 | -1): number | null => {
    const hits = wall.outline.flatMap((p, i) => { const q = wall.outline[(i + 1) % wall.outline.length], [a, c] = [p[1 - axis], q[1 - axis]]; return a === c || value < Math.min(a, c) || value > Math.max(a, c) ? [] : [p[axis] + (q[axis] - p[axis]) * (value - a) / (c - a)]; });
    const on = hits.filter(h => (h - from) * way > 0.05); return on.length ? on.reduce((x, y) => (y - x) * way < 0 ? y : x) : null;
  };
  return ENDS.flatMap((ends, axis) => ends.map((end, k): Distance | null => {
    const from: Point = axis ? [mx, k ? b.y1 : b.y0] : [k ? b.x1 : b.x0, my], to = at(axis as Axis, axis ? mx : my, from[axis], k ? 1 : -1);
    return to === null ? null : { end, from, to: axis ? [mx, to] : [to, my], length: Math.abs(to - from[axis]) };
  })).filter(d => d !== null);
}
