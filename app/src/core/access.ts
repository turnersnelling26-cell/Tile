// A bathroom for a wheelchair user or for growing old in: what is drawn, beside the published limits of the 2010 ADA Standards, one line each: it fits, it does not and by how much, or nobody
// knows yet and what to measure. The limits are written for public places. In a private house they are only a guide, and this is no code review.
// Every number was read on its page (READ), never taken from memory. What was not read is left out: tubs, for one, are not compared.
import { workGroups, type Work } from './amounts.ts';
import { bases } from './base.ts';
import { barProblems, blockingIn, grabBars, type Bar } from './blocking.ts';
import { membraneOf } from './curbless.ts';
import { doorsOf, isOpen } from './doorways.ts';
import { area, bounds, intersect, poly, ringArea, type Point, type Ring } from './geometry.ts';
import { glassOpenings, type GlassOpening } from './glassOrder.ts';
import { cutFrom, type Job, type Surface, type Thing } from './job.ts';
import { contains } from './layout.ts';
import { fallOf } from './shower.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { backOf, faceOf, HANGS, holeFor, onSurface } from './things.ts';
import { formatCut, formatLength, inches, tidy } from './units.ts';
import { facesOf } from './wet.ts';

export type AccessKind = NonNullable<Job['access']>;
export const ACCESS_KINDS: Record<AccessKind, { name: string; about: string }> = {
  transfer: { name: 'Transfer shower, 36 x 36 in', about: 'For someone who moves from the wheelchair onto a seat in the shower. Seat on one wall, controls and hand shower within reach on the wall across from it.' },
  'roll-in': { name: 'Roll-in shower, 30 x 60 in', about: 'For someone who stays in a shower wheelchair. Open along the whole 60 in side, without a curb.' },
  alternate: { name: 'Roll-in shower, 36 x 60 in, entry at one end', about: 'For a shower wheelchair where only 36 in of the long side can stay open.' },
};
/** The document. Both copies were read and say the same in every number used here. */
export const ACCESS_SOURCE = { name: '2010 ADA Standards for Accessible Design', url: 'https://www.access-board.gov/ada/', also: 'https://www.ada.gov/law-and-regs/design-standards/2010-stds/', read: '2026-12-26' };
/** The page of one section. */
export const sectionUrl = (section: string): string => `${ACCESS_SOURCE.url}#ada-${section.replaceAll('.', '_')}`;
/** What has to be said wherever the comparison is shown. */
export const ACCESS_NOTES = [
  'These limits are from the 2010 ADA Standards. They are written for public places and businesses. A private house is normally not bound by them: there they are a tested guide.',
  'What the person can reach and do comes first: ask the client and their therapist. What has to be kept is for the local code to say.',
  'This compares the drawing with the limits. It is no code review.',
];

export type AccessState = 'fits' | 'not' | 'open';
export const ACCESS_WORDS: Record<AccessState, string> = { fits: 'Fits', not: 'Does not fit', open: 'Not known' };
export type AccessLine = { id: string; about: 'shower' | 'room'; what: string; state: AccessState; /** What is in this job. */ here: string; /** What the text asks for. */ limit: string; /** What to change, or to measure. */ fix: string; /** Sections it is read in, the first being the one that counts. */ sections: string[]; /** For an LLM: which tool changes it. */ tool: string };
export type Access = { kind: AccessKind; /** Somebody chose the kind; otherwise it is the one the drawing comes nearest to. */ chosen: boolean; /** The shower that was looked at; null when none is drawn. */ shower: string | null; others: string[];
  lines: AccessLine[]; /** What no drawing shows: to read on the sheet of the product, or to try. */ asks: { text: string; section: string }[]; notes: string[]; /** Heights to build to, over the finished floor of the shower (inches). */ heights: { what: string; /** For a small drawing. */ short: string; from: number; to: number }[] };

/** Millimetres as the text itself gives them beside its inches. */
const MM: Record<number, number> = { 0.25: 6.4, 0.5: 13, 1.25: 32, 1.5: 38, 2: 51, 3: 75, 6: 150, 12: 305, 15: 380, 16: 405, 17: 430, 18: 455, 19: 485, 24: 610, 27: 685, 30: 760, 32: 815, 33: 840, 34: 865, 36: 915, 38: 965, 42: 1065, 48: 1220, 54: 1370, 56: 1420, 59: 1500, 60: 1525 };
/** A limit in the units of the job, as the text says it. */
export const limitWords = (n: number, units: Job['units']): string => units === 'in' ? formatLength(inches(n), 'in') : `${MM[n]} mm`;
/** mm: sizes are said to the nearest 1/16 in, so less than half of that is no difference. */
const SLACK = 0.8;
/** 1:48, in percent. A quarter inch in a foot is the same. */
export const STEEPEST = 100 / 48;
/** Our own: how high over the floor the walls are looked for, so that a bench or a curb is not taken for one; and how far beside the floor (mm). */
const EYE = 1000, REACH = 1500;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], go = (p: Vec3, d: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], back = (d: Vec3): Vec3 => [-d[0], -d[1], 0];
const outOf = (s: Surface): Vec3 => minus(toRoom(s, [0, 0], 1), toRoom(s, [0, 0])), flat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45, upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 20;
const heightAt = (s: Surface, [x, y]: Vec3): number => { const o = toRoom(s, [0, 0]), n = outOf(s); return o[2] - (n[0] * (x - o[0]) + n[1] * (y - o[1])) / n[2]; };
const under = (s: Surface, p: Vec3): boolean => { const [u, v] = onSurface(s, [p[0], p[1], heightAt(s, p)]); return contains([s.outline], [u, v]); };
type Hit = { s: Surface; /** To its finished tile. */ far: number };
/** The first wall from a point on, at the height of that point. */
function hit(job: Job, walls: Surface[], from: Vec3, way: Vec3, most: number): Hit | null {
  let best: Hit | null = null;
  for (const s of walls) {
    const n = outOf(s), d = dot(way, n); if (d > -0.9) continue;
    const t = dot(minus(toRoom(s, [0, 0]), from), n) / d; if (!(t > 1) || t > most || best && t >= best.far) continue;
    const [u, v] = onSurface(s, go(from, way, t)); if (contains([s.outline], [u, v])) best = { s, far: t - faceOf(job, s) / -d };
  }
  return best;
}

type SideName = 'left' | 'right' | 'back';
type Seat = { surface: Surface; side: SideName | 'corner'; /** Its top at the highest, in the room; its depth and its middle. */ top: number; deep: number; mid: Vec3 };
type Drawn = { name: string; face: { surfaces: Surface[] }; r: Vec3; n: Vec3; /** Middle of the floor, at the height the walls are looked for. */ mid: Vec3; sides: Record<SideName, Hit | null>; wide: number; deep: number; /** Tile and mortar that are taken off the drawn sizes. */ lost: Point; entry: GlassOpening | null; slanted: boolean; seat: Seat | null; room: Surface | null; /** Face of the tile of the shower floor under a spot. */ floorAt: (p: Vec3) => number };
/** How wide an opening stays: beside fixed glass, through a door, or all of it (mm). */
const wayIn = (o: GlassOpening): number => { const p = o.pane, all = o.all; return Math.min(all, o.use === 'fixed' ? p && p.from !== null ? Math.max(p.left, p.right) : 0 : o.use === 'door' ? p?.width.mm ?? all : all); };
/** The largest shower that is drawn, as it is between its finished walls, seen from the room. */
function readShower(job: Job, w: Work): { shower: Drawn | null; others: string[] } {
  const size = (f: { surfaces: Surface[] }) => f.surfaces.reduce((t, s) => t + ringArea(s.outline), 0), faces = facesOf(w, w.groups.get('pan') ?? []).sort((a, b) => size(b) - size(a)), face = faces[0]; if (!face) return { shower: null, others: [] };
  const pts = face.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p))), plan = bounds([pts.map(([x, y]): Point => [x, y])]), all = glassOpenings(job, w), near = (typeof all === 'string' ? [] : all).filter(o => !o.tub && (faces.length === 1 || o.mid[0] > plan.x0 - 300 && o.mid[0] < plan.x1 + 300 && o.mid[1] > plan.y0 - 300 && o.mid[1] < plan.y1 + 300)).sort((a, b) => wayIn(b) - wayIn(a) || b.all - a.all);
  const curbs = new Set(w.groups.get('curb')), walls = job.surfaces.filter(s => upright(s) && s.type === 'wall' && !curbs.has(s)), entry = near[0] ?? null, own = entry?.line.n ?? [0, -1, 0] as Vec3, square = walls.map(outOf).filter(v => dot(v, own) > -0.05).sort((a, b) => dot(b, own) - dot(a, own))[0];
  const slanted = !!square && near.some(o => !walls.some(s => Math.abs(dot(outOf(s), o.line.n)) > 0.98)), n = slanted ? square : own, r: Vec3 = [-n[1], n[0], 0], us = pts.map(p => dot(p, r)), vs = pts.map(p => dot(p, n)), [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const mid: Vec3 = [r[0] * cu + n[0] * cv, r[1] * cu + n[1] * cv, Math.max(...pts.map(p => p[2])) + EYE], openTo = (way: Vec3) => near.some(o => dot(o.line.n, way) > 0.9), look = (way: Vec3, half: number) => openTo(way) ? null : hit(job, walls, mid, way, half + REACH);
  const sides = { left: look(back(r), (u1 - u0) / 2), right: look(r, (u1 - u0) / 2), back: look(back(n), (v1 - v0) / 2) }, inner = Math.max(0, ...[...curbs].filter(s => upright(s) && dot(outOf(s), n) < -0.9).map(s => faceOf(job, s)));
  const wide = (sides.left?.far ?? (u1 - u0) / 2) + (sides.right?.far ?? (u1 - u0) / 2), deep = (sides.back?.far ?? (v1 - v0) / 2) + (v1 - v0) / 2 - inner, faceAt = (h: Hit | null) => h ? faceOf(job, h.s) : 0;
  const floorAt = (p: Vec3): number => { const inside = go(p, minus([mid[0], mid[1], 0], [p[0], p[1], 0]), Math.min(1, 40 / (Math.hypot(mid[0] - p[0], mid[1] - p[1]) || 1))), s = face.surfaces.find(s => under(s, inside)) ?? face.surfaces[0]; return heightAt(s, inside) + faceOf(job, s); };
  // A seat: a flat top between the walls, at the height of a chair and not of a sill. Anything lower or higher is a footrest or a shelf.
  const box = (p: Vec3) => { const [u, v] = [dot(p, r) - cu, dot(p, n) - cv]; return u > -(sides.left?.far ?? (u1 - u0) / 2) - 30 && u < (sides.right?.far ?? (u1 - u0) / 2) + 30 && v > -(sides.back?.far ?? (v1 - v0) / 2) - 30 && v < (v1 - v0) / 2 + 30; };
  const tops = [...w.groups.get('seats') ?? [], ...w.groups.get('ready-seats') ?? []].filter(s => flat(s) && Math.abs(s.place.tiltDeg) < 30).flatMap((s): Seat[] => {
    const q = s.outline.map(p => toRoom(s, p)), m = q.reduce((a, p) => go(a, p, 1 / q.length), [0, 0, 0] as Vec3), top = Math.max(...q.map(p => p[2])) + faceOf(job, s), high = top - floorAt(m); if (!box(m) || high < inches(12) || high > inches(28) || ringArea(s.outline) < 60000) return [];
    const across = Math.max(...q.map(p => dot(p, r))) - Math.min(...q.map(p => dot(p, r))), out = Math.max(...q.map(p => dot(p, n))) - Math.min(...q.map(p => dot(p, n))), side: Seat['side'] = q.length === 3 ? 'corner' : across > out ? 'back' : dot(m, r) < cu ? 'left' : 'right', wall = side === 'corner' ? null : sides[side];
    return [{ surface: s, side, top, deep: Math.min(across, out) - (wall ? faceOf(job, wall.s) : 0) + faceOf(job, s), mid: m }];
  }).sort((a, b) => ringArea(b.surface.outline) - ringArea(a.surface.outline));
  const beyond = entry && go(entry.mid, entry.line.n, entry.curb ? entry.slope.deep / 2 + 100 : 100), room = beyond ? job.surfaces.find(s => s.type === 'floor' && flat(s) && !face.surfaces.includes(s) && under(s, beyond)) ?? null : null;
  return { shower: { name: face.name.replace(/,? floor$/i, '') || face.name, face, r, n, mid, sides, wide: tidy(wide), deep: tidy(deep), lost: [faceAt(sides.left) + faceAt(sides.right), faceAt(sides.back) + inner], entry, slanted, seat: tops[0] ?? null, room, floorAt }, others: faces.slice(1).map(f => f.name) };
}

/** Things that take no floor: they hang, are moved in, stand on something, or leave room for the knees. */
const NO_FLOOR = new Set<Thing['kind']>([...HANGS, 'mat', 'bottles', 'vase', 'bowl', 'pendant', 'plant', 'bench', 'basin', 'sink', 'faucet', 'glass', 'glass-door', 'glass-slider', 'door']);
const footOf = (t: Thing): Ring => { const b = backOf(t); return ([[0, 0], [t.size[0], 0], [t.size[0], t.size[1]], [0, t.size[1]]] as Point[]).map(([x, out]): Point => { const p = toRoom(b, [x, 0], out); return [p[0], p[1]]; }); };
/** A floor in plan with what stands on it. */
type Ground = { outline: Ring; things: { name: string; id: string; foot: Ring }[] };
const groundOf = (job: Job, f: Surface): Ground => ({ outline: f.outline.map((p): Point => { const [x, y] = toRoom(f, p); return [x, y]; }), things: job.things.filter(t => !NO_FLOOR.has(t.kind)).map(t => ({ name: t.name, id: t.id, foot: footOf(t) })) });
/** What is in the way of a clear piece of floor: a thing, or the end of the floor. Null when it is free. */
function inWay(g: Ground, clear: Ring, but = ''): string | null {
  const all = area([poly(clear)]); if (area(intersect([poly(clear)], [poly(g.outline)])) < all * 0.997) return 'the floor ends before that';
  const t = g.things.find(t => t.id !== but && area(intersect([poly(clear)], [poly(t.foot)])) > 400); return t ? `${t.name} stands in it` : null;
}
const toLine = ([x, y]: Point, a: Point, b: Point): number => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
/** The largest circle that lies free on a floor (its width, mm), measured over the drawn floor. */
function widestTurn(g: Ground): number {
  const b = bounds([g.outline]), step = Math.max(25, (b.x1 - b.x0) / 120, (b.y1 - b.y0) / 120), rings = [g.outline, ...g.things.map(t => t.foot)]; let best = 0, at: Point = [0, 0];
  const free = ([x, y]: Point): number => { if (!contains([g.outline], [x, y]) || g.things.some(t => contains([t.foot], [x, y]))) return 0; let near = Infinity; for (const ring of rings) for (let i = 0; i < ring.length && near > best; i++) near = Math.min(near, toLine([x, y], ring[i], ring[(i + 1) % ring.length])); return near; };
  const look = (p: Point) => { const n = free(p); if (n > best) { best = n; at = p; } };
  for (let x = b.x0 + step; x < b.x1; x += step) for (let y = b.y0 + step; y < b.y1; y += step) look([x, y]);
  for (let s = step; s > 0.4; s /= 1.5) { const [x, y] = at; for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) look([x + dx, y + dy]); }
  return best * 2;
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const RANK: AccessState[] = ['not', 'open', 'fits'];

function linesOf(job: Job, w: Work, x: Drawn | null, kind: AccessKind): AccessLine[] {
  const out: AccessLine[] = [], L = (n: number) => limitWords(n, job.units), len = (mm: number) => formatCut(mm, job.units);
  const put = (about: AccessLine['about'], id: string, what: string, sections: string, state: AccessState, limit: string, here: string, fix = '', tool = '') => { out.push({ id, about, what, state, here, limit, fix: state === 'fits' && !fix ? '' : fix, sections: sections.split(' '), tool: state === 'fits' ? '' : tool }); };
  /** Where a height lies beside a range: how far it has to go up (more than 0) or down. */
  const off = (mm: number, from: number, to: number) => mm < inches(from) - 0.5 ? inches(from) - mm : mm > inches(to) + 0.5 ? inches(to) - mm : 0, moved = (by: number) => `${by > 0 ? 'Raise' : 'Lower'} it by ${len(Math.abs(by))}`;
  if (x) shower(x); else put('shower', 'shower', 'Shower', '608.2', 'open', 'A shower of one of three kinds', 'No shower floor is drawn.', 'Draw the shower first, with its floor, its walls and what closes them.', 'add_space');
  const f = x?.room ?? job.surfaces.filter(s => s.type === 'floor' && flat(s) && !s.outdoors && !(w.groups.get('pan') ?? []).includes(s)).sort((a, b) => ringArea(b.outline) - ringArea(a.outline))[0] ?? null;
  if (f) room(f); else put('room', 'floor', 'Floor of the bathroom', '603.2.1', 'open', `Room to turn a wheelchair: a circle of ${L(60)}, free on the floor`, 'The floor of the bathroom is not drawn.', 'Draw it with its door, toilet and vanity, or measure the free floor on site.', 'add_space');
  return out.sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state));

  function shower(x: Drawn) {
    const roll = kind !== 'transfer', { entry, seat, sides } = x;
    /** The side wall farthest from an entry at one end. */
    const far = kind === 'alternate' && entry?.use === 'fixed' && entry.pane?.from != null && !x.slanted ? entry.pane.left > entry.pane.right ? 'right' as const : 'left' as const : null;
    // ---- Size and entry ----
    const [W, D] = kind === 'roll-in' ? [60, 30] : kind === 'alternate' ? [60, 36] : [36, 36], sizes = `${len(x.wide)} wide and ${len(x.deep)} deep between the finished walls`, lack = [inches(W) - x.wide, inches(D) - x.deep];
    const size = kind === 'transfer' ? `${L(36)} by ${L(36)} inside, at the middle of the walls: this size, not a least one` : `At least ${L(W)} along the entrance and ${L(D)} deep inside, at the middle of the walls`, number = kind === 'transfer' ? '608.2.1' : kind === 'roll-in' ? '608.2.2' : '608.2.3';
    const small = [[lack[0], 'wider', x.lost[0]], [lack[1], 'deeper', x.lost[1]]].filter(([by]) => (by as number) > SLACK) as [number, string, number][];
    const large = kind === 'transfer' && !small.length && lack.some(by => by < -SLACK);
    if (x.slanted) put('shower', 'size', 'Size inside', number, 'not', size, `${sizes}, with a slanted entrance across the corner.`, 'None of the three kinds has a slanted entrance. Draw it with a straight one, or let the therapist say whether this shape serves.', 'add_space');
    else put('shower', 'size', 'Size inside', number, small.length || large ? 'not' : 'fits', size, `${upper(sizes)}.`, small.length ? `Make it ${small.map(([by, way]) => `${len(by)} ${way}`).join(' and ')}.${small.some(([, , lost]) => lost > SLACK) ? ` Tile and mortar take ${small.filter(([, , lost]) => lost > SLACK).map(([, way, lost]) => `${len(lost)} of the ${way === 'wider' ? 'width' : 'depth'}`).join(' and ')}, so frame for the finished size.` : ''}`
      : large ? 'It is larger than this kind: the text gives this one size, not a least one. Keep seat, controls and bars as near to each other as in the smaller one, or compare it with a roll-in kind.' : '', 'add_space');
    const E = kind === 'roll-in' ? 60 : 36, widest = `An entry at least ${L(E)} wide`;
    if (!entry) put('shower', 'entry', 'Entry', number, 'open', widest, 'The app finds no open side of this shower.', 'Measure the clear width of the entry.');
    else {
      const p = entry.pane, bottom = entry.all, free = entry.use === 'fixed' ? p && p.from !== null ? Math.max(p.left, p.right) : null : entry.use === 'slider' ? null : entry.use === 'door' ? p?.width.mm ?? null : bottom;
      const said = entry.use === 'fixed' ? free === null ? 'Fixed glass is planned, and how much it leaves open is not known.' : free < 100 ? 'Fixed glass closes the whole opening, and no way in is drawn.' : `${len(free)} stays open beside the fixed glass.` : entry.use === 'slider' ? 'A sliding door is planned. It opens only a part of its width.' : entry.use === 'door' ? free === null ? 'A hinged door is planned, and its width is not known.' : `The door is ${len(free)} wide, and the way past it is less.` : `${len(free!)} between the finished walls${entry.use === null ? ', and no glass is drawn' : ''}.`;
      const door = entry.use === 'door' || entry.use === 'slider', shut = entry.use === 'fixed' && free !== null && free < 100, short = !shut && Math.min(free ?? bottom, bottom) < inches(E) - SLACK, state: AccessState = short ? 'not' : free === null || door || shut ? 'open' : 'fits';
      put('shower', 'entry', 'Entry', `${number} 608.8`, state, widest, said, short ? bottom < inches(E) - SLACK ? `The opening itself is ${len(inches(E) - bottom)} too narrow. Make the shower wider.` : `${len(inches(E) - free!)} more has to stay open. A shower curtain leaves the whole entry free.` : shut ? `Say which part of the glass is the way in: at least ${L(E)} has to stay open.` : state === 'open' ? 'Measure the clear way with the door open. Glass must not be in the way of the controls or of moving over to the seat (608.8). A shower curtain leaves the whole entry free.' : '', 'shower_glass');
    }
    // ---- The threshold ----
    const half = `At most ${L(0.5)} high${roll ? `; above ${L(0.25)} beveled, no steeper than 1:2` : ', beveled, rounded or upright'}`;
    if (entry?.curb) {
      const top = Math.max(...entry.surface.outline.map(p => toRoom(entry.surface, p)[2])) + faceOf(job, entry.surface), spot = go(entry.mid, entry.line.n, entry.slope.deep / 2 + 50), ground = x.room ? heightAt(x.room, spot) + faceOf(job, x.room) : x.floorAt(go(entry.mid, entry.line.n, -entry.slope.deep / 2 - 5)), high = top - ground, ok = high <= inches(0.5) + 0.5;
      put('shower', 'threshold', 'Threshold', '608.7 303.3', ok ? 'fits' : 'not', half, `The finished curb stands ${len(high)} over the ${x.room ? 'floor outside' : 'shower floor; the floor outside is not drawn'}.`, ok ? '' : `Take out ${len(high - inches(0.5))} of it: draw the shower without a curb. Then the floor under it has to lie lower, which the build-up works out.${!roll && high <= inches(2) + 0.5 ? ` In a building that is there already, ${L(2)} is allowed where less would cut into the steel of the floor slab.` : ''}`, 'add_space (shower with curb: null and replace), then build_up');
    } else if (entry) {
      const c = bases(job, w).find(b => b.id === x.face.surfaces[0].id)?.curbless ?? null, step = c?.step ?? null, main = c?.open[0]?.rise ?? 0;
      const solved = c?.solved ? `It has no curb. Written down for the heights: ${c.solved}.` : '';
      if (solved) put('shower', 'threshold', 'Threshold', '608.7 303.3', 'open', half, solved, `Lay a straightedge over the entrance once it is tiled, and measure the step.`);
      else if (step === null) put('shower', 'threshold', 'Threshold', '608.7 303.3', 'open', half, 'It has no curb, and the step at the entrance cannot be worked out yet.', c?.missing.length ? `Missing: ${c.missing.join('; ')}.` : 'Choose what is behind the tile, then the app adds up the layers on both sides.', 'build_up');
      else { const ok = Math.abs(step) <= inches(0.5) + 0.5; put('shower', 'threshold', 'Threshold', '608.7 303.3', ok ? 'fits' : 'not', half, `It has no curb. As planned its tile stands ${Math.abs(step) < 0.8 ? 'level with' : `${len(Math.abs(step))} ${step > 0 ? 'higher' : 'lower'} than`} the tile outside.`, ok ? Math.abs(step) > inches(0.25) ? 'Bevel that step.' : '' : `Bring the subfloor under the shower ${len(Math.abs(step))} ${step > 0 ? 'lower' : 'higher'}. Whoever designs the framing has to agree.`, 'build_up (entrance)'); }
      if (main > 1.6) put('shower', 'entrance-level', 'Entrance, from end to end', '305.2', 'not', 'No change in level where a wheelchair stands or moves over', `One end of the entrance lies ${len(main)} lower than the other.`, 'Turn the fall: a linear drain along the back wall keeps the entrance level.', 'add_space');
    }
    // ---- The floor ----
    const falls = x.face.surfaces.filter((s, _, all) => s.type === 'floor' || all.every(o => o.type !== 'floor')).map(s => fallOf(s) ?? 0), most = Math.max(...falls), least = Math.min(...falls), steep = most > STEEPEST + 0.02;
    put('shower', 'slope', 'Fall of the shower floor', '305.2 304.2', steep ? 'not' : 'fits', `No steeper than 1:48 (2.08%), which is ${job.units === 'in' ? '1/4 in in a foot' : '20.8 mm in a metre'}`, `It falls ${most.toFixed(1)}%${most - least > 0.05 ? ` at the steepest side and ${least.toFixed(1)}% at the flattest` : ''}.`,
      steep ? `The usual fall of 1/4 in in a foot is just this limit, so nothing steeper is left for a short side. ${x.face.surfaces.length > 1 ? 'With the drain in the middle the short sides are the steepest: put a linear drain along one wall, or move the drain so that all sides are equally long.' : 'Lay the floor flatter.'} Where the drain or the local code asks for more than 1/4 in in a foot, the two do not go together: ask the inspector.` : 'The limit is for floor on which a wheelchair stands and turns. The section about showers names no fall of its own. A steeper floor would not fit, so check the finished slope with a level.', 'add_space (fall, drain)');
    const pans = new Set(x.face.surfaces.map(s => s.id)), tiles = [...new Set(job.layers.filter(l => pans.has(l.surface)).flatMap(cutFrom))].flatMap(id => job.materials.find(m => m.id === id) ?? []), slick = tiles.filter(m => m.dcof !== null && m.dcof < job.rules.minDcof), unsaid = tiles.filter(m => m.dcof === null);
    put('shower', 'slip', 'Grip of the floor', '302.1', slick.length ? 'not' : !tiles.length || unsaid.length ? 'open' : 'fits', 'Firm, stable and slip resistant. The text gives no number', !tiles.length ? 'No tile is laid on the floor yet.' : slick.length ? `${slick[0].name} has a wet DCOF of ${slick[0].dcof}, under your own limit of ${job.rules.minDcof}.` : unsaid.length ? `The wet DCOF of ${unsaid[0].name} is not known.` : `Wet DCOF ${Math.min(...tiles.map(m => m.dcof!))}, by your own limit of ${job.rules.minDcof}.`, slick.length ? 'Choose a tile with more grip.' : !tiles.length || unsaid.length ? 'Ask its maker, and try it wet and soapy with bare feet.' : '', slick.length ? 'change_look' : 'set_material (dcof)');
    // ---- Free floor before it ----
    if (entry && !x.slanted && kind !== 'alternate') {
      const [out, along] = kind === 'transfer' ? [36, 48] : [30, 60], limit = kind === 'transfer' ? `Free floor before the entry: ${L(36)} deep and ${L(48)} long, counted from the wall with the controls` : `Free floor along the open side: ${L(30)} deep and ${L(60)} long`, number = kind === 'transfer' ? '608.2.1' : '608.2.2.1';
      if (!x.room) put('shower', 'before', 'Room before the entry', number, 'open', limit, 'The floor outside is not drawn.', 'Draw the bathroom floor with what stands on it, or measure it on site.', 'add_space');
      else {
        const g = groundOf(job, x.room), start = go(entry.mid, entry.line.n, entry.curb ? entry.slope.deep / 2 + 2 : 14), wallAt = controlSide(), ends = wallAt ? [wallAt] : ['left', 'right'] as const;
        const clear = (from: 'left' | 'right'): Ring => { const s = from === 'left' ? 1 : -1, end = go(entry.line.left, entry.line.r, from === 'left' ? 0 : entry.all), a = go(start, x.r, dot(minus(end, start), x.r)), at = (u: number, v: number): Point => { const p = go(go(a, x.r, s * u), entry.line.n, v); return [p[0], p[1]]; }; return [at(0, 0), at(inches(along) - 3, 0), at(inches(along) - 3, inches(out) - 3), at(0, inches(out) - 3)]; };
        const ways = ends.map(e => inWay(g, clear(e))), ok = ways.includes(null);
        put('shower', 'before', 'Room before the entry', number, ok ? 'fits' : 'not', limit, ok ? `That much of ${x.room.name} is free.` : `It is not free: ${ways[0]}.`, ok ? '' : 'Move what stands there, or turn the entry to where the floor is free.', 'edit_job (things)');
      }
    }
    // ---- Seat ----
    const chair = `Top ${L(17)} to ${L(19)} over the finished bathroom floor, front edge ${L(15)} to ${L(16)} from the wall behind it`, folding = job.parts.find(p => p.count > 0 && /fold/i.test(p.name) && /seat|bench/i.test(p.name));
    if (seat) {
      const ground = x.room && entry ? heightAt(x.room, go(entry.mid, entry.line.n, entry.slope.deep + 50)) + faceOf(job, x.room) : x.floorAt(entry ? go(entry.mid, entry.line.n, -60) : seat.mid), high = seat.top - ground, by = off(high, 17, 19), over = seat.side === 'corner' ? 0 : off(seat.deep, 15, 16);
      const what = `${seat.surface.name}: its finished top is ${len(high)} high at its back${seat.side === 'corner' ? ', and it is a triangle in the corner' : `, and it is ${len(seat.deep)} deep`}.`;
      const fix = [roll ? 'This kind takes a folding seat only, so that the wheelchair has the whole floor. Take the bench out and put wood in the wall for a folding one.' : '', !roll && seat.side === 'corner' ? 'The text knows seats that are rectangular or L-shaped, not triangles.' : '', by ? `${moved(by).replace(' it ', ' its top ')}.` : '', !roll && over ? `Make it ${len(Math.abs(over))} ${over > 0 ? 'deeper' : 'less deep'}.` : ''].filter(Boolean).join(' ');
      put('shower', 'seat', 'Seat', roll ? '610.3 608.4' : '608.4 610.3 610.3.1', fix ? 'not' : 'fits', roll ? `If there is one, a folding one. ${chair}` : chair, what, fix, 'add_space (bench)');
    } else if (folding) put('shower', 'seat', 'Seat', '610.3 610.4', 'open', chair, `${folding.name} is on the buying list, and its place is not drawn.`, `Mark its height, and put solid wood in the wall behind it. It has to carry 250 lb.`);
    else put('shower', 'seat', 'Seat', roll ? '608.4 610.3' : '608.4 610.3', roll ? 'fits' : 'open', roll ? `Not asked for in every roll-in shower. If there is one, a folding one. ${chair}` : chair, 'No seat is drawn.', roll ? 'Ask whether one is wanted. The wood for it has to be in the wall before the board goes on.' : 'This kind needs one. In a home it may come later, if the wall has the wood for it now.', 'add_space (bench), or a folding seat as a part with edit_job');
    // ---- Controls and hand shower ----
    const over = (t: Thing, y: number) => { const p = toRoom(backOf(t), [t.size[0] / 2, y]); return p[2] - x.floorAt(p); }, sideOf = (s: Surface | undefined): SideName | null => (['left', 'right', 'back'] as const).find(k => sides[k]?.s === s && s) ?? null, bars = grabBars(job).filter(b => sideOf(b.surface));
    const [low, reach] = roll ? [0, `Above the grab bar and at most ${L(48)} over the shower floor`] : [38, `${L(38)} to ${L(48)} over the shower floor`], number5 = kind === 'transfer' ? '608.5.1' : kind === 'roll-in' ? '608.5.2' : '608.5.3', controls = job.things.filter(t => (t.kind === 'shower-valve' || t.kind === 'diverter') && sideOf(holeFor(job, t)?.surface));
    const place = kind === 'transfer' ? `on the wall across from the seat, no more than ${L(15)} from the middle of the seat towards the entry` : kind === 'roll-in' ? seat ? `on the back wall, no more than ${L(27)} from the seat wall` : 'on any of its walls' : seat ? `no more than ${L(27)} from the wall behind the seat, or on the back wall within ${L(15)} of the middle of the seat` : 'on the side wall farthest from the entry';
    if (!controls.length) put('shower', 'controls', 'Controls', number5, 'open', `${reach}; ${place}`, 'No shower valve is drawn.', 'Place the valve before the pipes go in.', 'choose_fixtures');
    for (const t of controls) {
      const high = over(t, t.size[2] / 2), side = sideOf(holeFor(job, t)!.surface)!, by = off(high, low, 48), wallBars = bars.filter(b => sideOf(b.surface) === side), under = roll && wallBars.some(b => b.up > t.at.z + t.size[2] / 2), wrong = seat && seat.side !== 'corner' && !roll && side !== { left: 'right', right: 'left', back: '' }[seat.side], ahead = seat && !roll && !wrong ? dot(minus(toRoom(backOf(t), [t.size[0] / 2, 0]), seat.mid), x.n) : 0;
      // Another control on this wall that already is where this one would go.
      const spot = (o: Thing) => { const [u, v] = onSurface(sides[side]!.s, toRoom(backOf(o), [o.size[0] / 2, o.size[2] / 2])); return [u, v]; }, [cx, cy] = spot(t), block = controls.find(o => { if (o === t) return false; const [u, v] = spot(o); return Math.abs(u - cx) < (o.size[0] + t.size[0]) / 2 && Math.abs(v - cy - by) < (o.size[2] + t.size[2]) / 2; });
      const fix = [by ? `${moved(by)}.` : '', under ? 'Put it above the grab bar.' : '', wrong ? 'It has to be on the wall across from the seat.' : '', kind === 'alternate' && !seat && far && side !== far ? 'It has to be on the side wall farthest from the entry.' : '', ahead > inches(15) + SLACK ? `Move it ${len(ahead - inches(15))} nearer to the seat.` : ahead < -SLACK ? 'Move it in front of the middle of the seat, towards the entry.' : '', by && block ? `At that height ${block.name} is in its way: put them side by side.` : ''].filter(Boolean).join(' '), at = { ...t.at, z: tidy(t.at.z + by) };
      put('shower', `control-${t.id}`, t.name, number5, fix ? 'not' : 'fits', `${reach}; ${place}`, `Its middle is ${len(high)} over the shower floor, on ${sides[side]!.s.name}.`, fix, `${by && !block ? `edit_job {"at":"things/${t.id}","set":{"at":${JSON.stringify(at)}}}` : `edit_job (things/${t.id})`}, then choose_fixtures, which cuts its hole there`);
    }
    const hand = job.things.find(t => t.kind === 'hand-shower' && sideOf(holeFor(job, t)?.surface)), listed = job.parts.find(p => p.count > 0 && (p.fixture?.slot === 'hand-shower' || /In the box: .*hand shower/i.test(p.note))), fixed = job.things.some(t => t.kind === 'shower-head') || job.parts.some(p => p.count > 0 && p.fixture?.slot === 'shower-head'), spray = `A hand shower that also works from its holder, reached at ${roll ? `no more than ${L(48)}` : `${L(38)} to ${L(48)}`}, with a hose of at least ${L(59)}`;
    if (hand) {
      const from = over(hand, 0), by = from > inches(48) + 0.5 ? inches(48) - from : 0; // the holder slides along its bar
      put('shower', 'hand', 'Hand shower', `608.6 ${number5}`, by ? 'not' : 'fits', spray, `Its bar starts ${len(from)} over the shower floor and goes up to ${len(over(hand, hand.size[2]))}.`, by ? `${moved(by)}, so that the holder can stand within reach.` : 'Leave its holder within reach when you are done.', `edit_job {"at":"things/${hand.id}","set":{"at":${JSON.stringify({ ...hand.at, z: tidy(hand.at.z + by) })}}}, then choose_fixtures, which cuts its hole there`);
    } else put('shower', 'hand', 'Hand shower', `608.6 ${number5}`, listed ? 'open' : fixed ? 'not' : 'open', spray, listed ? `${listed.name} is on the buying list, and its place is not drawn.` : fixed ? 'Only a fixed shower head is there.' : 'None is drawn.', listed ? 'Mark where its holder goes.' : 'Add a hand shower on a bar. It brings its elbow, and a diverter where there is a head too.', 'choose_fixtures (add: ["hand-shower"])');
    // ---- Grab bars ----
    const level = bars.filter(b => b.thing.size[0] >= b.thing.size[2]), control = controlSide(), other = seat && (seat.side === 'left' ? 'right' : seat.side === 'right' ? 'left' : null);
    const need: SideName[] = (kind === 'transfer' ? [control ?? (sides.left ? 'left' : 'right'), 'back'] : kind === 'roll-in' ? seat && other ? ['back', other] : ['left', 'back', 'right'] : ['back', far ?? control ?? (sides.left ? 'left' : 'right')]) as SideName[], where = (kind === 'transfer' ? '608.3.1' : kind === 'roll-in' ? '608.3.2' : '608.3.3'), sure = kind === 'roll-in' || far || kind === 'transfer' && control;
    const asked = kind === 'transfer' ? `Across the wall with the controls, and on the back wall as far as ${L(18)} from it` : kind === 'roll-in' ? seat && other ? `On the back wall and the wall across from the seat, ending no more than ${L(6)} from the walls beside it` : `On all three walls, ending no more than ${L(6)} from the walls beside it; with a seat, not above it` : `On the back wall and the side wall farthest from the entry, ending no more than ${L(6)} from the walls beside it`, high = `level, with its top ${L(33)} to ${L(36)} over the shower floor`;
    const topOf = (b: Bar) => b.up + b.thing.size[2] / 2 - x.floorAt(toRoom(b.surface, b.at));
    const own = job.parts.find(p => p.count > 0 && p.fixture?.slot === 'grab-bar');
    for (const side of new Set(need)) {
      const wall = sides[side]?.s, name = wall?.name ?? (side === 'back' ? 'the back wall' : 'the side wall'); if (!wall) { put('shower', `bar-${side}`, `Grab bar at the ${side}, seen from the entry`, `${where} 609.4`, 'open', `${asked}; ${high}`, 'This side has no wall to hold one.', 'Ask the therapist what serves instead. A bar needs a wall with solid wood in it.'); continue; }
      const mine = level.filter(b => b.surface === wall), what = `Grab bar on ${name}`;
      if (!mine.length) { put('shower', `bar-${side}`, what, `${where} 609.4`, 'open', `${asked}; ${high}`, bars.some(b => b.surface === wall) ? 'Only an upright bar is drawn. The text asks for a level one.' : 'None is drawn.', `${sure || side === 'back' ? '' : 'Which side wall it is follows from the controls and the entry. '}Draw it, so that its height and its wood are on the sheets.`, own ? `edit_job {"at":"parts/${own.id}","set":{"count":${own.count + 1}}} and {"at":"things","add":{"preset":"towel-bar","surface":"${wall.id}","part":"${own.id}"}}, then accessible says how to move it` : `choose_fixtures (add: ["grab-bar"], swap for a longer one), then edit_job (things) for its place on ${wall.id}`); continue; }
      const b = mine.sort((p, q) => q.thing.size[0] - p.thing.size[0])[0], top = topOf(b), by = off(top, 33, 36), tips = b.ends.map(u => toRoom(b.surface, [u, b.at[1]])), gaps = (side === 'back' ? ['left', 'right'] as const : ['back'] as const).flatMap(k => { const h = sides[k]; if (!h) return []; const o = toRoom(h.s, [0, 0]), m = outOf(h.s); return [{ name: h.s.name, gap: Math.min(...mine.flatMap(b => b.ends.map(u => toRoom(b.surface, [u, b.at[1]]))).map(p => dot(minus(p, o), m))) - faceOf(job, h.s) }]; });
      const short = kind === 'transfer' ? side === 'back' && control && sides[control] ? (() => { const h = sides[control]!, o = toRoom(h.s, [0, 0]), m = outOf(h.s), far = Math.max(...tips.map(p => dot(minus(p, o), m))) - faceOf(job, h.s); return far < inches(18) - SLACK ? [`It ends ${len(far)} from the wall with the controls: ${len(inches(18) - far)} more is asked for.`] : []; })() : [] : gaps.filter(g => g.gap > inches(6) + 0.5).map(g => `Its end stops ${len(g.gap)} from ${g.name}: go ${len(g.gap - inches(6))} nearer, with a longer bar or a second one.`);
      const over = seat && seat.side === side ? 'No bar goes above the seat.' : '', fix = [by ? `${moved(by)}.` : '', ...short, over].filter(Boolean).join(' ');
      put('shower', `bar-${side}`, what, `${where} 609.4`, fix ? 'not' : 'fits', `${asked}; ${high}`, `${mine.length > 1 ? `${mine.length} bars, the longest` : 'One bar,'} ${len(b.thing.size[0])} long, with its top ${len(top)} over the shower floor.`, fix, by ? `edit_job {"at":"things/${b.thing.id}","set":{"at":${JSON.stringify({ ...b.thing.at, z: tidy(b.thing.at.z + by) })}}}` : 'edit_job (things)');
    }
    const tops = level.map(topOf); if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 3) put('shower', 'bars-level', 'Grab bars at one height', '608.3', 'not', 'Level bars that are asked for hang at the same height', `Their tops are ${len(Math.min(...tops))} to ${len(Math.max(...tops))} over the shower floor.`, 'Hang them all at one height.', 'edit_job (things)');
    const walls = [...new Set(need)].flatMap(k => sides[k]?.s ?? []), bare = walls.filter(s => !blockingIn(job, s)), hollow = barProblems(job).filter(p => / hangs over /.test(p.text));
    put('shower', 'wood', 'Solid wood behind the bars', '609.8 608.3', walls.length && !bare.length && !hollow.length ? 'fits' : 'open', 'Bar, screws and wall carry 250 lb at any point. In a home the bars may come later, if the wood for them is in the wall now', bare.length ? `Nobody has written down yet that it is in ${bare.map(s => s.name).join(', ')}.` : hollow.length ? hollow[0].text : 'It is written down as done.', bare.length || hollow.length ? `Put solid wood where the bars go, their tops at ${L(33)} to ${L(36)}, before the board goes on. Then write it down as work done.` : '', 'choose_fixtures (blocking_in: true) once it is in');

    /** The side with the controls: where the valve is, or else across from the seat. */
    function controlSide(): 'left' | 'right' | null { const t = job.things.find(t => t.kind === 'shower-valve'), s = t && holeFor(job, t)?.surface, k = (['left', 'right'] as const).find(k => s && sides[k]?.s === s); return k ?? (seat?.side === 'left' ? 'right' : seat?.side === 'right' ? 'left' : null); }
  }

  function room(f: Surface) {
    const g = groundOf(job, f), turn = widestTurn(g), ok = turn >= inches(60) - 2, tee = ok ? false : teeFits(g);
    put('room', 'turn', 'Room to turn', '603.2.1 304.3', ok || tee ? 'fits' : 'not', `A free circle of ${L(60)}, or a T within ${L(60)} square with arms ${L(36)} wide`, ok ? `The free floor of ${f.name} takes that circle${turn > inches(62) ? `; its largest is about ${len(Math.floor((turn + 1.5) / 25.4) * 25.4)}` : ''}.` : tee ? 'The circle finds no room, but the T does.' : `The largest free circle on ${f.name} is about ${len(Math.floor((turn + 1.5) / 25.4) * 25.4)}.`, ok || tee ? '' : 'Free some floor: a basin on the wall leaves room for the knees, and a shower without a curb adds its floor, which is not counted here.', 'edit_job (things)');
    for (const { door: d } of doorsOf(f)) {
      const narrow = d.width < inches(32) - SLACK, open = isOpen(d);
      put('room', `door-${d.id}`, `${d.name}: clear width`, '404.2.3', narrow ? 'not' : open ? 'fits' : 'open', `At least ${L(32)} clear, measured from the face of the door to the stop with the door open 90 degrees`, `The way through the wall is ${len(d.width)} wide${open ? ', without a door' : ''}.`, narrow ? `It is ${len(inches(32) - d.width)} too narrow${open ? '' : ', and the door takes some of it'}. A wider door has to be framed before the tile.` : open ? '' : 'Door and stop take some of it: open the door and measure.', narrow ? 'edit_job (surfaces, doors)' : '');
      const step = d.lower === null ? d.next === 'tile' ? 0 : null : Math.abs(d.lower), high = step !== null && step > inches(0.5) + 0.5;
      put('room', `sill-${d.id}`, `${d.name}: threshold`, '404.2.5 303', step === null ? 'open' : high ? 'not' : 'fits', `At most ${L(0.5)} high; above ${L(0.25)} beveled, no steeper than 1:2`, step === null ? 'How the two floors meet in height is not known.' : step < 0.8 ? 'Both floors are level.' : `The next floor lies ${len(step)} ${d.lower! > 0 ? 'lower' : 'higher'}.`, step === null ? 'Measure the height of the next floor.' : high ? `The step has to become ${len(step - inches(0.5))} less, or a ramp.` : step > inches(0.25) ? 'Take a profile that slopes, not an upright edge.' : '', 'edit_job (surfaces, doors: lower)');
    }
    for (const t of job.things.filter(t => t.kind === 'toilet')) {
      const b = backOf(t), m = toRoom(b, [t.size[0] / 2, inches(20)], t.size[1] / 2); if (!contains([g.outline], [m[0], m[1]])) continue;
      const out3 = minus(toRoom(b, [0, 0], 1), toRoom(b, [0, 0])), right: Vec3 = [-out3[1], out3[0], 0], walls = job.surfaces.filter(s => upright(s) && s.type === 'wall');
      const edge = (way: Vec3): number => { const h = hit(job, walls, m, way, 1e4), own = Math.min(Infinity, ...g.outline.map((a, i) => { const c = g.outline[(i + 1) % g.outline.length], [dx, dy] = [c[0] - a[0], c[1] - a[1]], q = way[0] * dy - way[1] * dx; if (Math.abs(q) < 1e-9) return Infinity; const s = ((a[0] - m[0]) * dy - (a[1] - m[1]) * dx) / q, k = ((a[0] - m[0]) * way[1] - (a[1] - m[1]) * way[0]) / q; return s > 0 && k >= -0.001 && k <= 1.001 ? s : Infinity; })); return h && h.far < own + 5 ? h.far : own; };
      const [l, r] = [edge(back(right)), edge(right)], near = Math.min(l, r), by = off(near, 16, 18);
      put('room', `toilet-${t.id}`, `${t.name}: distance to the wall`, '604.2', by ? 'not' : 'fits', `Its middle ${L(16)} to ${L(18)} from the finished side wall`, `Its middle is ${len(near)} from the nearer side.`, by ? near > inches(30) ? 'It stands free of a side wall. It needs one beside it, for a grab bar.' : `Move its flange ${len(Math.abs(by))} ${by > 0 ? 'away from' : 'towards'} that wall, before the floor is tiled.` : '', 'edit_job (things)');
      const rear = edge(back(out3)), s = l <= r ? 1 : -1, c = go(go(m, right, -s * near), out3, -rear), at = (u: number, v: number): Point => { const p = go(go(c, right, s * u), out3, v); return [p[0], p[1]]; }, way = inWay(g, [at(4, 4), at(inches(60) - 4, 4), at(inches(60) - 4, inches(56) - 4), at(4, inches(56) - 4)], t.id);
      put('room', `toilet-room-${t.id}`, `${t.name}: free floor round it`, '604.3.1 604.3.2', way ? 'not' : 'fits', `${L(60)} from the side wall and ${L(56)} from the wall behind, without another fixture in it`, way ? `It is not free: ${way}.` : 'That much floor is free.', way ? 'Move the toilet or what stands beside it.' : '', 'edit_job (things)');
      put('room', `toilet-bars-${t.id}`, `${t.name}: grab bars`, '604.5 604.5.1 604.5.2 609.4', 'open', `On the side wall ${L(42)} long, from no more than ${L(12)} to at least ${L(54)} from the wall behind; on the wall behind ${L(36)} long; tops ${L(33)} to ${L(36)} over the floor`, 'The app does not compare bars at a toilet.', 'Put the wood for both in the walls now. In a home the bars themselves may come later.');
    }
    for (const t of job.things.filter(t => t.kind === 'basin' || t.kind === 'vanity')) {
      const b = backOf(t), m = toRoom(b, [t.size[0] / 2, 0], t.size[1] / 2); if (!contains([g.outline], [m[0], m[1]])) continue;
      const high = t.at.z + t.size[2] - heightAt(f, m) - faceOf(job, f), over = high - inches(34);
      put('room', `basin-${t.id}`, `${t.name}: height`, '606.3', over > 0.5 ? 'not' : 'fits', `Rim or counter at most ${L(34)} over the finished floor`, `Its top is ${len(high)} over the finished floor.`, over > 0.5 ? `Lower it by ${len(over)}.` : '', `edit_job (things/${t.id})`);
      if (t.kind === 'vanity') put('room', `knees-${t.id}`, `${t.name}: room for the knees`, '606.2', 'open', 'Free under the basin. In a home a cabinet may stand there, if it comes out without touching the basin and floor and walls behind it are finished', 'A cabinet stands under it.', 'Run the floor tile and the finished wall through behind the cabinet, or take a basin on the wall.');
    }
  }
}
/** A T of floor to turn in: a bar of 60 x 36 in and a stem of 36 in that goes 24 in further, square to the room. */
function teeFits(g: Ground): boolean {
  const b = bounds([g.outline]), [a, wide, stem] = [60, 36, 24].map(inches), step = 100, k = (a - wide) / 2;
  for (let x = b.x0; x + a <= b.x1 + 1; x += step) for (let y = b.y0; y + a <= b.y1 + 1; y += step) for (const [bar, leg] of [[[0, 0, a, wide], [k, wide, wide, stem]], [[0, stem, a, wide], [k, 0, wide, stem]], [[0, 0, wide, a], [wide, k, stem, wide]], [[stem, 0, wide, a], [0, k, stem, wide]]])
    if ([bar, leg].every(([p, q, u, v]) => inWay(g, [[x + p + 2, y + q + 2], [x + p + u - 2, y + q + 2], [x + p + u - 2, y + q + v - 2], [x + p + 2, y + q + v - 2]]) === null)) return true;
  return false;
}

/** The bathroom of a job beside the limits. Without a kind it is the one asked for in the job, or else the one the shower comes nearest to. */
export function accessOf(job: Job, kind: AccessKind | null = job.access ?? null, w: Work = workGroups(job)): Access {
  const { shower: x, others } = readShower(job, w), L = (n: number) => limitWords(n, job.units);
  // Nearest by size: what is missing to each kind; a wide shower is never taken for a transfer shower.
  const lacks = (a: number, b: number) => x ? Math.max(0, inches(a) - x.wide) + Math.max(0, inches(b) - x.deep) : 0, is = kind ?? (!x || x.wide < inches(48) ? 'transfer' : lacks(60, 36) < 1 && x.entry && wayIn(x.entry) < inches(59) ? 'alternate' : 'roll-in');
  const roll = is !== 'transfer', lines = linesOf(job, w, x, is), membrane = x && x.entry && !x.entry.curb ? membraneOf(job) : null, toilet = job.things.some(t => t.kind === 'toilet'), basin = job.things.some(t => t.kind === 'basin' || t.kind === 'vanity');
  return { kind: is, chosen: kind !== null, shower: x?.name ?? null, others, lines, notes: [...ACCESS_NOTES, ...job.things.some(t => t.kind === 'tub') ? ['A bathtub is drawn. The limits for tubs are not compared here.'] : [], ...others.length ? [`Only the largest shower is compared. Not looked at: ${others.join(', ')}.`] : []],
    asks: [
      { text: `Grab bars: ${L(1.25)} to ${L(2)} thick when round, and ${L(1.5)} of space to the finished wall.`, section: '609.2.1' }, { text: 'Grab bars and a seat carry 250 lb at any point, with their screws and the wall behind them.', section: '609.8' },
      { text: `Hand shower: hose of at least ${L(59)}, a button on it that stops the water, and water of at most 120 °F.`, section: '608.6' }, { text: 'Controls and faucets: worked with one hand, without tight grasping, pinching or twisting, and with at most 5 lb.', section: '309.4' },
      { text: `Drain grate: no opening that lets a ball of more than ${L(0.5)} through.`, section: '302.3' }, ...toilet ? [{ text: `Toilet: top of the seat ${L(17)} to ${L(19)} over the finished floor; in a home from ${L(15)}.`, section: '604.4' }] : [], ...basin ? [{ text: 'Basin: water and drain pipes under it are wrapped, or placed so that nobody touches them.', section: '606.5' }] : [],
      ...membrane === '' ? [{ text: 'Shower without a curb: how far the waterproofing goes on into the room is still open. These limits say nothing about it.', section: '608.7' }] : [],
    ],
    heights: [{ what: 'Top of the seat, over the bathroom floor', short: 'Top of the seat', from: 17, to: 19 }, { what: 'Top of the grab bars', short: 'Top of the bars', from: 33, to: 36 }, { what: roll ? 'Controls and hand shower, above the bars' : 'Controls and hand shower', short: 'Controls', from: roll ? 36 : 38, to: 48 }] };
}
/** "2 do not fit, 5 not known yet, 6 fit". */
export const accessSum = (a: Access): string => { const n = (s: AccessState) => a.lines.filter(l => l.state === s).length; return `${n('fits')} fit, ${n('not')} ${n('not') === 1 ? 'does' : 'do'} not fit, ${n('open')} not known yet`; };
