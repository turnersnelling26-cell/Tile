// The sides of surfaces and openings, where they touch in the room, and how tile stops in the corners between them.
import { underCaps } from './caps.ts';
import { planBorder } from './border.ts';
import { area, intersect, offset, poly, signedArea, subtract, union, type Point, type Poly, type Ring } from './geometry.ts';
import { keptArea } from './layout.ts';
import { inlayOutline } from './inlay.ts';
import { roundOf } from './round.ts';
import { cutFrom, isDrawing, type BorderLayer, type Edge, type Job, type Layer, type Opening, type Surface } from './job.ts';
import { findSurface, tileable, toRoom, type Vec3 } from './surface.ts';

export type Side = {
  surface: Surface; opening: Opening | null; /** From 0. */ side: number;
  a: Point; b: Point; length: number;
  /** Straight away from the side, over the tile. */ inward: Point;
  /** As on the installer's sheet: "Side 1 to 2", or "Window, top". */ name: string;
};

export const SIDE_NAMES = ['left', 'right', 'bottom', 'top', 'front', 'back'] as const;
export type SideName = typeof SIDE_NAMES[number];
/** Where a side is, for one who looks at the surface: "left" is the left edge of a wall and the left jamb of a window. On a floor front is bottom and back is top. Null for a slanted side. */
export function sideWhere(s: Side): SideName | null {
  const [x, y] = s.opening ? [-s.inward[0], -s.inward[1]] : s.inward, floor = s.surface.type === 'floor';
  return y > 0.9 ? floor ? 'front' : 'bottom' : y < -0.9 ? floor ? 'back' : 'top' : x > 0.9 ? 'left' : x < -0.9 ? 'right' : null;
}
/** Whether a side is one that is called so. A notched wall has more than one top. */
export const sideIs = (s: Side, name: SideName): boolean => { const at = sideWhere(s); return at !== null && at === (s.surface.type === 'floor' ? { bottom: 'front', top: 'back' }[name as 'bottom'] ?? name : { front: 'bottom', back: 'top' }[name as 'front'] ?? name); };

/** Every side of a surface, then those of its openings. A round hole for a pipe has none to decide anything about. */
export function sidesOf(surface: Surface): Side[] {
  const ring = (r: Ring, opening: Opening | null): Side[] => r.map((a, side): Side => {
    const b = r[(side + 1) % r.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, turn = Math.sign(signedArea(r)) * (opening ? -1 : 1) || 1;
    const inward: Point = [-(b[1] - a[1]) / length * turn, (b[0] - a[0]) / length * turn];
    const where = r.length !== 4 ? '' : inward[1] > 0.9 ? 'top' : inward[1] < -0.9 ? 'bottom' : inward[0] > 0.9 ? 'right' : inward[0] < -0.9 ? 'left' : '';
    return { surface, opening, side, a, b, length, inward, name: opening ? `${opening.name}, ${where || `side ${side + 1} to ${(side + 1) % r.length + 1}`}` : `Side ${side + 1} to ${(side + 1) % r.length + 1}` };
  });
  return [...ring(surface.outline, null), ...surface.openings.flatMap(o => roundOf(o) ? [] : ring(o.outline, o))];
}
const through = (o: Opening) => o.type === 'door' || o.type === 'window';
/** The stretches of a side that are really there (from, to; mm). A door or window that reaches the end of the tile, as a door does in a wainscot, leaves a gap in it, and its own side there is none.
 *  A drain along a wall leaves none: the corner over it is still sealed. */
export function stretchesOf({ surface, opening, a, b, length }: Side): [number, number][] {
  const on = (p: Point, q: Point): [number, number] | null => {
    const u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], at = (r: Point) => (r[0] - a[0]) * u[0] + (r[1] - a[1]) * u[1], off = (r: Point) => Math.abs((r[0] - a[0]) * u[1] - (r[1] - a[1]) * u[0]);
    return off(p) > 1 || off(q) > 1 || Math.abs(at(q) - at(p)) < 1 ? null : [Math.min(at(p), at(q)), Math.max(at(p), at(q))];
  };
  const gaps = (opening ? through(opening) ? [surface.outline] : [] : surface.openings.filter(through).map(o => o.outline)).flatMap(r => r.flatMap((p, i) => { const g = on(p, r[(i + 1) % r.length]); return g ? [g] : []; }));
  return gaps.reduce<[number, number][]>((left, [from, to]) => left.flatMap(([x, y]): [number, number][] => to <= x || from >= y ? [[x, y]] : ([[x, from], [to, y]] as [number, number][]).filter(([m, n]) => n - m > 1)), [[0, length]]);
}
/** How much of a side is there (mm). */
export const lengthOf = (s: Side): number => stretchesOf(s).reduce((n, [x, y]) => n + y - x, 0);
const NONE = { sealant: null, strips: [], free: false, against: false, laps: null };
export const edgeAt = (s: Pick<Side, 'surface' | 'opening' | 'side'>): Edge => s.surface.edges.find(e => e.opening === (s.opening?.id ?? null) && e.side === s.side) ?? { opening: s.opening?.id ?? null, side: s.side, ...NONE };
/** The surface's list of edges with one changed. An edge with nothing decided is not kept. */
export function withEdge(s: Pick<Side, 'surface' | 'opening' | 'side'>, patch: Partial<Edge>): Edge[] {
  const now = edgeAt(s), next = { ...now, ...patch }, empty = !next.sealant && !next.strips.length && !next.free && !next.against && next.laps === null && !next.doors?.length, known = s.surface.edges.includes(now);
  if (!next.doors?.length) delete next.doors;
  return known ? s.surface.edges.flatMap(e => e !== now ? [e] : empty ? [] : [next]) : empty ? s.surface.edges : [...s.surface.edges, next];
}

/** A changed surface whose edges still mean the same sides: after a corner is added or taken away, or an opening removed. */
export function reshape(s: Surface, patch: Partial<Surface>): Surface {
  const next = { ...s, ...patch };
  if (patch.edges) return next;
  return { ...next, edges: keepDoors(s, { ...next, edges: movedEdges(s, next) }) };
}
/** Doorways stay where they are in the room when the outline of their floor changes: on the side that now runs there, or else at the same distance from the corner of their side.
 *  The one that is on no side any more, because something now stands before it, goes. */
export function keepDoors(was: Surface, now: Surface): Edge[] {
  const doors = sidesOf(was).filter(x => !x.opening).flatMap(x => (edgeAt(x).doors ?? []).map(d => ({ x, d }))); if (!doors.length) return now.edges;
  let next: Surface = { ...now, edges: now.edges.map(({ doors: _, ...e }) => e) };
  const at = (x: Side, d: number): Point => [x.a[0] + (x.b[0] - x.a[0]) * d / x.length, x.a[1] + (x.b[1] - x.a[1]) * d / x.length];
  for (const { x, d } of doors) {
    const sides = sidesOf(next).filter(y => !y.opening), mid = at(x, d.from + d.width / 2), along = (y: Side, p: Point) => ((p[0] - y.a[0]) * (y.b[0] - y.a[0]) + (p[1] - y.a[1]) * (y.b[1] - y.a[1])) / y.length;
    const on = sides.find(y => { const t = along(y, mid), q = at(y, t); return t > 0 && t < y.length && Math.hypot(q[0] - mid[0], q[1] - mid[1]) < 1 && y.inward[0] * x.inward[0] + y.inward[1] * x.inward[1] > 0.9; });
    const to = on ?? (was.outline.length === now.outline.length ? sides.find(y => y.side === x.side) : undefined); if (!to) continue;
    const from = on ? Math.max(0, Math.round((along(on, mid) - d.width / 2) * 1e4) / 1e4) : d.from;
    next = { ...next, edges: withEdge(to, { doors: [...edgeAt(to).doors ?? [], { ...d, from }] }) };
  }
  return next.edges;
}
function movedEdges(s: Surface, next: Surface): Edge[] {
  const moved = (was: Ring, now: Ring, side: number): number[] => {
    if (was.length === now.length) return [side];
    const same = (p: Point, q: Point) => p[0] === q[0] && p[1] === q[1];
    let head = 0, tail = 0;
    while (head < was.length && head < now.length && same(was[head], now[head])) head++;
    while (tail < was.length - head && tail < now.length - head && same(was.at(-1 - tail)!, now.at(-1 - tail)!)) tail++;
    if (Math.abs(was.length - now.length) !== 1 || head + tail < Math.min(was.length, now.length)) return []; // drawn anew: nothing carries over
    const more = now.length > was.length; // corner `head` is the new one, or the one that went
    if (more) return head === 0 ? side === was.length - 1 ? [now.length - 1, 0] : [side + 1] : side < head - 1 ? [side] : side === head - 1 ? [side, side + 1] : [side + 1];
    // The side that began at the lost corner is gone; the one before it now reaches the next corner.
    return side === head ? [] : [side > head ? side - 1 : side];
  };
  const rings = (x: Surface, id: string | null) => id === null ? x.outline : x.openings.find(o => o.id === id)?.outline;
  return s.edges.flatMap(e => { const was = rings(s, e.opening), now = rings(next, e.opening); return was && now ? moved(was, now, e.side).map(side => ({ ...e, side })) : []; });
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Sides closer than this (mm) are taken to touch, and a side is dealt with when no more than this is left over. */
const TOUCH = 3;
export const LEFT_OVER = 25;
/** Planes that differ by less than this (sine of the angle, about 6 degrees) run on into each other, like the folds of a shower floor. */
const FLAT = 0.1;
/** The same for two parts of one shower floor, neither of them steeper than PAN degrees: with the drain near one end the short side falls 12% and more while the edge stays level, and is still a fold and no corner. */
const FOLD = 0.27, PAN = 15;
const inPan = (s: Surface) => Math.abs(s.place.tiltDeg) < PAN && (s.type === 'floor' || s.openings.some(o => o.type === 'drain'));
export type Meeting = { one: Side; other: Side; /** Length they share (mm), from this far along `one`. */ from: number; length: number; corner: 'inside' | 'outside' | 'flat' };

/** Every place where the sides of two surfaces touch in the room. Each pair is listed once. */
export function meetings(job: Job): Meeting[] {
  const all = job.surfaces.flatMap(s => sidesOf(s).map(side => ({ side, a: toRoom(s, side.a), b: toRoom(s, side.b) }))), found: Meeting[] = [];
  all.forEach((p, i) => {
    const along = minus(p.b, p.a).map(v => v / p.side.length) as Vec3;
    const off = (q: Vec3) => { const d = minus(q, p.a), t = dot(d, along); return Math.hypot(...minus(d, along.map(v => v * t) as Vec3)); };
    for (const q of all.slice(i + 1)) {
      if (q.side.surface === p.side.surface || off(q.a) > TOUCH || off(q.b) > TOUCH) continue;
      const ends = [dot(minus(q.a, p.a), along), dot(minus(q.b, p.a), along)], from = Math.max(0, Math.min(...ends)), length = Math.min(p.side.length, Math.max(...ends)) - from;
      if (length < TOUCH) continue;
      // Whether the other face rises in front of this one, falls away behind it, or runs on.
      const { surface: s, a: o } = p.side, { surface: t, a: c, inward: n } = q.side;
      const rise = dot(minus(toRoom(t, [c[0] + n[0] * 1000, c[1] + n[1] * 1000]), toRoom(t, c)), minus(toRoom(s, o, 1), toRoom(s, o))) / 1000;
      const flat = inPan(s) && inPan(t) ? FOLD : FLAT;
      found.push({ one: p.side, other: q.side, from, length, corner: rise > flat ? 'inside' : rise < -flat ? 'outside' : 'flat' });
    }
  });
  return found;
}
/** Each corner from both of its sides. `meetings` lists it once, from the surface that comes first in the job, so whoever goes from wall to wall round a room needs these. */
export const bothWays = (all: Meeting[]): { one: Side; other: Side; length: number }[] => all.flatMap(({ one, other, length }) => [{ one, other, length }, { one: other, other: one, length }]);
export const sameSide = (x: Side, y: Side) => x.surface === y.surface && x.opening === y.opening && x.side === y.side;
/** The other sides that touch this one, seen from it. */
export const metBy = (side: Side, all: Meeting[]): { other: Side; length: number; corner: Meeting['corner'] }[] =>
  all.flatMap(m => sameSide(m.one, side) ? [{ ...m, other: m.other }] : sameSide(m.other, side) ? [{ ...m, other: m.one }] : []);

/** The area beside a side, over the tile: between two distances from it, and between two places along it (mm). */
export const beside = ({ a, b, length, inward: [x, y] }: Side, near: number, far: number, from = 0, to = length): Poly => {
  const p = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], at = (d: number, off: number): Point => [a[0] + p[0] * d + x * off, a[1] + p[1] * d + y * off];
  return poly([at(from, near), at(to, near), at(to, far), at(from, far)]);
};
/** The outline a border follows. */
export const lineOf = (job: Job, l: BorderLayer): Ring => l.region ?? findSurface(job, l.surface).outline;
/** The part of the surface a layer covers; null is all of it. */
export const regionOf = (job: Job, l: Layer): Poly[] | null => isDrawing(l) ? [poly(inlayOutline(l))] : l.type === 'border' ? [planBorder(l, lineOf(job, l)).band] : l.kept && l.region ? offset(keptArea(job, l, offset([poly(l.region)], -l.edgeJoint)), Math.max(l.edgeJoint, l.joint)) /* round the tiles that are laid, not all of its box */ : l.region && [poly(l.region)];

/** How far the tile along a side stands off the wall or floor (mm): the face of the thickest there with its mortar, and the back of the
 *  lowest. Null where none is laid, such as at a drain that takes up the edge, or beside a panel smaller than the wall. */
export function standing(job: Job, side: Side): { face: number; back: number } | null {
  const base = intersect([beside(side, 0.5, 1)], tileable(side.surface));
  if (area(base) < LEFT_OVER / 2) return null;
  const here = job.layers.filter(l => {
    if (l.surface !== side.surface.id) return false;
    let r: Poly[] | null;
    try { r = regionOf(job, l); } catch { return false; } // a border that cannot be laid: its own surface says why
    return !r || area(intersect(base, r)) > LEFT_OVER / 2;
  });
  return here.length ? { face: Math.max(...here.map(l => l.bed + Math.max(...cutFrom(l).map(id => job.materials.find(m => m.id === id)!.thickness)))), back: Math.min(...here.map(l => l.bed)) } : null;
}
export const standOff = (job: Job, side: Side): number | null => standing(job, side)?.face ?? null;

/** An inside corner between two tiled surfaces, seen from one of them. */
export type Corner = Meeting & { /** How far from the corner the tile of `one` has to stop to clear the face of the other (mm). */ clear: number };
/** Inside corners with tile on both sides. Each is listed twice, once from each surface. */
export function corners(job: Job, all = meetings(job)): Corner[] {
  return all.filter(m => m.corner === 'inside').flatMap(m => {
    const p = standOff(job, m.one), q = standOff(job, m.other);
    if (p === null || q === null) return [];
    const ends = [toRoom(m.other.surface, m.other.a), toRoom(m.other.surface, m.other.b)], start = toRoom(m.one.surface, [m.one.a[0] + (m.one.b[0] - m.one.a[0]) * m.from / m.one.length, m.one.a[1] + (m.one.b[1] - m.one.a[1]) * m.from / m.one.length]);
    const stop = toRoom(m.one.surface, [m.one.a[0] + (m.one.b[0] - m.one.a[0]) * (m.from + m.length) / m.one.length, m.one.a[1] + (m.one.b[1] - m.one.a[1]) * (m.from + m.length) / m.one.length]);
    // The same stretch, measured along the other side.
    const from = Math.max(0, Math.min(...[start, stop].map(v => dot(minus(v, ends[0]), minus(ends[1], ends[0])) / m.other.length)));
    const into = (x: Side) => minus(toRoom(x.surface, [x.a[0] + x.inward[0], x.a[1] + x.inward[1]]), toRoom(x.surface, x.a)), cos = dot(into(m.one), into(m.other)), sin = Math.sqrt(Math.max(FLAT ** 2, 1 - cos * cos));
    // At right angles this is the other tile's stand-off. In a sharper corner the front edge of a tile meets it sooner than the back.
    const clear = (own: number, next: number) => next / sin + Math.max(0, own * cos / sin);
    return [{ ...m, clear: clear(p, q) }, { one: m.other, other: m.one, from, length: m.length, corner: m.corner, clear: clear(q, p) }];
  });
}

/** Corners further from square than this (cosine, about 15 degrees) are not worked out: the ends of the tile would need a bevel. */
const SQUARE = 0.26;
/** Two upright faces that turn by 30 to 75 degrees, such as the runs of a neo-angle curb: only a miter closes that corner, and its cuts are worked out once both are set to it. */
const BLUNT = 0.87, upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 1;
/** An outside corner between two tiled surfaces, seen from one of them. */
export type Outside = Meeting & {
  /** Whether it is near enough to square for its cuts to be worked out. */ square: boolean;
  /** Not square, but a miter closes it. */ blunt: boolean;
  /** How far past the bare edge the tile of `one` has to run to be flush with the face of the other (mm). */ over: number;
  /** How far it can run when the other laps over it: to the back of that tile. Below 0 it has to stop short of the edge. */ under: number;
  /** How far the face of the other stands off its own surface. */ face: number;
  /** For tiles that are mitered here. `slope`: how much shorter the tile gets for each mm behind its face, 1 in a square corner. `half`: how far
   *  its face stops short of the point where the two would meet, for each mm between the two bevels. */ slope: number; half: number;
};
/** What was decided for the tile of `one` in an outside corner. `clash`: the two sides say different things. */
export function endOf(c: Meeting): 'open' | 'over' | 'under' | 'miter' | 'clash' {
  const a = edgeAt(c.one).laps, b = edgeAt(c.other).laps;
  return a === null && b === null ? 'open' : a === 'miter' && b === 'miter' ? 'miter' : a === 'miter' || b === 'miter' || (a !== null && b !== null) ? 'clash' : a === null ? 'under' : 'over';
}
const settled = (c: Outside) => c.square && endOf(c) !== 'open' && endOf(c) !== 'clash';
/** Outside corners with tile on both sides. Each is listed twice, once from each surface. */
export function outsides(job: Job, all = meetings(job)): Outside[] {
  return all.filter(m => m.corner === 'outside').flatMap(m => {
    const p = standing(job, m.one), q = standing(job, m.other);
    if (!p || !q) return [];
    const out = (x: Side) => minus(toRoom(x.surface, x.a, 1), toRoom(x.surface, x.a)), into = (x: Side) => minus(toRoom(x.surface, [x.a[0] + x.inward[0], x.a[1] + x.inward[1]]), toRoom(x.surface, x.a));
    const cos = dot(out(m.one), out(m.other)), blunt = cos >= SQUARE && cos < BLUNT && upright(m.one.surface) && upright(m.other.surface), square = Math.abs(cos) < SQUARE || blunt && endOf(m) === 'miter';
    const seen = (one: Side, other: Side, from: number, own: { face: number; back: number }, next: { face: number; back: number }): Outside => {
      const s = -dot(into(one), out(other)) || 1; // how fast the tile nears the other's plane; 1 in a square corner
      return { one, other, from, length: m.length, corner: m.corner, square, blunt, face: next.face, over: (next.face - own.face * cos) / s, under: Math.min(...[own.back, own.face].map(h => (next.back - h * cos) / s)), slope: Math.sqrt((1 - cos) / (1 + cos)), half: 0.5 / Math.sqrt((1 + cos) / 2) };
    };
    return [seen(m.one, m.other, m.from, p, q), seen(m.other, m.one, along(m.other, alongRoom(m.one, m.from), alongRoom(m.one, m.from + m.length))[0], q, p)];
  });
}
/** The place in the room of a point this far along a side. */
const alongRoom = ({ surface, a, b, length }: Side, d: number): Vec3 => toRoom(surface, [a[0] + (b[0] - a[0]) * d / length, a[1] + (b[1] - a[1]) * d / length]);
/** Where a stretch between two places in the room lies along a side. */
function along(x: Side, p: Vec3, q: Vec3): [number, number] {
  const o = toRoom(x.surface, x.a), way = minus(toRoom(x.surface, x.b), o), at = [p, q].map(v => dot(minus(v, o), way) / x.length);
  return [Math.max(0, Math.min(...at)), Math.min(x.length, Math.max(...at))];
}

/** The sides before and after one, round the same outline. */
const beforeAfter = (x: Side): [Side, Side] => {
  const ring = sidesOf(x.surface).filter(y => (y.opening?.id ?? null) === (x.opening?.id ?? null)), n = ring.length;
  return [ring[(x.side + n - 1) % n], ring[(x.side + 1) % n]];
};
/** Whether the tile turns an outside corner of its own outline here, so that both sides can be lengthened. */
const pointsOut = (x: Side, next: Side): boolean => ((x.b[0] - x.a[0]) * next.inward[0] + (x.b[1] - x.a[1]) * next.inward[1]) / x.length < -0.01;

/** The parts of a surface that the tile of the next one takes up, where this one was chosen to stop against it. */
export function takenByCorners(job: Job, s: Surface, all = meetings(job)): Poly[] {
  if (!s.edges.some(e => e.against)) return [];
  const out = outsides(job, all).filter(c => c.square), most = out.some(c => c.one.surface === s && endOf(c) !== 'open') ? 200 : 0; // tile that runs on past an edge is cut the same way there
  const inner = corners(job, all);
  /** How far the tile of the next surface runs on past the end of the corner that is at this place, with the end of a tile that laps over it
   *  there, unless that one stops at this surface by itself. */
  const past = (c: Corner, place: Vec3): number => {
    const [at] = along(c.other, place, place), [prev, next] = beforeAfter(c.other), y = at < 1 ? prev : at > c.other.length - 1 ? next : null;
    if (!y || !(y === prev ? pointsOut(prev, c.other) : pointsOut(c.other, next))) return 0;
    return Math.max(0, ...out.filter(k => sameSide(k.one, y)).map(k => ['over', 'miter'].includes(endOf(k)) ? k.over : endOf(k) !== 'under' ? 0 : inner.some(m => m.one.surface === k.other.surface && m.other.surface === s && edgeAt(m.one).against) ? k.under : k.face));
  };
  return union(inner.filter(c => c.one.surface === s && edgeAt(c.one).against).map(c => {
    const [prev, next] = beforeAfter(c.one), end = c.from + c.length;
    return beside(c.one, -1, c.clear, c.from - Math.max(past(c, alongRoom(c.one, c.from)), c.from < 1 && pointsOut(prev, c.one) ? most : 0), end + Math.max(past(c, alongRoom(c.one, end)), end > c.one.length - 1 && pointsOut(c.one, next) ? most : 0));
  }));
}

/** The stretch of an outside corner, along `c.one`, less what tile of a third surface takes up at its ends on `c.other`. */
function betweenEnds(c: Outside, inner: Corner[], onlyOut = false): [number, number] {
  const [prev, next] = beforeAfter(c.other), stops = (y: Side, out: boolean) => onlyOut && !out ? 0 : Math.max(0, ...inner.filter(k => sameSide(k.one, y) && edgeAt(y).against).map(k => k.clear));
  const o = along(c.other, alongRoom(c.one, c.from), alongRoom(c.one, c.from + c.length)), first = o[0] + (o[0] < 1 ? stops(prev, pointsOut(prev, c.other)) : 0), last = o[1] - (o[1] > c.other.length - 1 ? stops(next, pointsOut(c.other, next)) : 0);
  return first < last ? along(c.one, alongRoom(c.other, first), alongRoom(c.other, last)) : [c.from, c.from];
}
/** Where the end of the tile that laps over `c.one` stands, seen on the surface of `c.one`: as far along as that tile runs. */
function inFront(c: Outside, inner: Corner[]): Poly {
  const [a, b] = betweenEnds(c, inner, true);
  return beside(c.one, -c.face, -Math.max(0, c.under), a, b);
}

export type FreeEnd = { side: Side; /** Along that side (mm). */ from: number; to: number };
/** Where the area of a field ends in the middle of the surface, with nothing laid past it, such as along the top of tile half way up a wall. The
 *  sides are those of its area. */
export function freeEnds(job: Job, l: Layer): FreeEnd[] {
  if (l.type !== 'field' || !l.region) return [];
  const s = findSurface(job, l.surface), bare = tileable(s), own = job.layers.filter(x => x.surface === s.id), at = own.indexOf(l);
  const areas = (list: Layer[]) => list.flatMap(x => { try { return regionOf(job, x) ?? bare; } catch { return []; } });
  const others = areas(own.filter(x => x !== l)), later = areas(own.slice(at + 1)), out: FreeEnd[] = [];
  for (const side of sidesOf({ ...s, outline: l.region, openings: [], edges: [] })) {
    const way = [(side.b[0] - side.a[0]) / side.length, (side.b[1] - side.a[1]) / side.length], along = (p: Poly) => { const d = p.outer.map(([x, y]) => (x - side.a[0]) * way[0] + (y - side.a[1]) * way[1]); return [Math.min(...d), Math.max(...d)]; };
    // Bare just past the side, and tile just inside it. Another layer that is within a joint of it counts as next to it.
    const past = subtract(intersect([beside(side, -1, -0.5)], bare), offset(others, l.joint + 1)).map(along), inside = subtract(intersect([beside(side, 0.5, 1)], bare), later).map(along);
    for (const [a, b] of past) for (const [c, d] of inside) { const from = Math.max(0, a, c), to = Math.min(side.length, b, d); if (to - from > 1) out.push({ side, from, to }); }
  }
  return out;
}
/** Lengths of trim for these ends: round a corner each side is a piece of its own, along a curve it runs on. */
export function endRuns(ends: FreeEnd[]): number[] {
  const runs: number[] = [];
  let before: FreeEnd | null = null;
  const smooth = (p: FreeEnd, q: FreeEnd) => p.to > p.side.length - 0.5 && q.from < 0.5 && q.side.side === p.side.side + 1 && p.side.inward[0] * q.side.inward[0] + p.side.inward[1] * q.side.inward[1] > 0.87;
  for (const e of ends) { if (before && smooth(before, e)) runs[runs.length - 1] += e.to - e.from; else runs.push(e.to - e.from); before = e; }
  return runs;
}
/** The trim itself, on the surface: just inside the end of the area. */
export const endTrim = (job: Job, l: Layer): Poly[] => l.type !== 'field' || !l.trim?.shows ? [] : union(freeEnds(job, l).map(e => beside(e.side, 0, l.trim!.shows, e.from, e.to)));

/** Where the surface runs on into another in the same plane, as the top of a curb does round a corner: the mitered line between them goes on through what laps over past both, so neither
 *  tile stands in the place of the other and no square is left open at the point. What lies past these lines is the other surface's. */
function mitersOn(job: Job, s: Surface, all: Meeting[]): { sides: Side[]; past: Poly[] } {
  const lapping = (x: Side) => beforeAfter(x).some(y => edgeAt(y).laps !== null);
  const sides = all.filter(m => m.corner === 'flat').flatMap(m => m.one.surface === s ? [[m.one, m.other]] : m.other.surface === s ? [[m.other, m.one]] : []).filter(([x, y]) => !x.opening && !y.opening && lapping(x) && lapping(y) && standing(job, y)).map(([x]) => x);
  return { sides, past: sides.map(x => beside(x, -200, 0, -200, x.length + 200)) };
}
/** From where to where something that laps over this side by `by` runs, with its ends at such a line brought past it: on beyond a corner that points out, and in one that points in to its very end,
 *  which the tile on the side of a curb would else take up. */
function onPast(x: Side, by: number, from: number, to: number, sides: Side[]): [number, number] {
  const [prev, next] = beforeAfter(x).map(y => sides.some(k => sameSide(k, y))), far = 4 * Math.max(0, by), close = 2 * Math.max(0, by) + 1;
  return [prev && from < close ? -far : from, next && to > x.length - close ? x.length + far : to];
}

/** The area the tile of a layer can cover, before its gap at the edges is taken off: the bare surface, less what tile in inside corners takes
 *  up, and more where tile runs on in outside corners. With `end` 0 it stops at the face of the next tile, where nothing comes off. */
export function reachOf(job: Job, l: Layer, all = meetings(job), end = l.type === 'field' ? l.edgeJoint : 0): Poly[] {
  const s = findSurface(job, l.surface), bare = tileable(s), taken = [...takenByCorners(job, s, all), ...underCaps(job, s)], region = l.type === 'field' ? l.region && [poly(l.region)] : null, own = region ? subtract(intersect(bare, region), endTrim(job, l)) : bare;
  const mine = l.type !== 'field' ? [] : outsides(job, all).filter(c => c.one.surface === s && settled(c)); // a border or a drawing ends where it was drawn
  if (!mine.length) return subtract(own, taken);
  const inner = corners(job, all), on = mitersOn(job, s, all);
  // Where this layer is the one that shows along an edge.
  const later = job.layers.slice(job.layers.indexOf(l) + 1).filter(x => x.surface === s.id).flatMap(x => { try { return regionOf(job, x) ?? bare; } catch { return []; } });
  // A trim wider than the tile runs past the edge, such as a stair nosing, goes on to the face of the next side: no tile beside its end.
  const trims = mine.flatMap(c => { const laps = edgeAt(c.one).laps; return endOf(c) === 'over' && typeof laps === 'number' && laps > c.over ? [beside(c.one, -1, laps - c.over, c.from, c.from + c.length)] : []; });
  const more: Poly[] = [], less: Poly[] = [], runs: { side: Side; from: number; to: number; by: number; over: number }[] = [];
  for (const c of mine) {
    const does = endOf(c), laps = edgeAt(c.one).laps, x = c.one, way = [(x.b[0] - x.a[0]) / x.length, (x.b[1] - x.a[1]) / x.length];
    // The gap at the edges comes off later. An end that shows is flush, so it gets that back; before a trim the gap stays. Between two
    // bevels it is that gap wide, measured straight across.
    const by = does === 'under' ? c.under : does === 'miter' ? c.over + end - end * c.half : laps ? c.over - (laps as number) : c.over + end;
    if (by < 0) less.push(beside(x, -1, -by, c.from, c.from + c.length));
    const [start, stop] = does === 'under' ? [c.from, c.from + c.length] : betweenEnds(c, inner);
    if (by >= 0 && stop - start > 1) for (const p of subtract(intersect([beside(x, 0.2, 1, start, stop)], own), [...later, ...trims])) {
      const at = p.outer.map(([u, v]) => (u - x.a[0]) * way[0] + (v - x.a[1]) * way[1]), from = Math.min(...at), to = Math.max(...at);
      if (to - from > 1) runs.push({ side: x, from, to, by, over: c.over });
    }
    if (does === 'under') less.push(inFront(c, inner));
  }
  // In the corner of a niche or window the tile inside one side ends against that of the next, and nothing stands behind the last bit of either. Where the
  // wall laps over both, its tile goes right into the corner, so that it is cut square and hides both ends.
  for (const r of runs) {
    const next = r.side.opening && beforeAfter(r.side)[1], n = next && !pointsOut(r.side, next) && r.by > 0 ? runs.find(q => sameSide(q.side, next) && q.by > 0 && q.from < r.over + 1) : undefined;
    if (n && r.to > r.side.length - n.over - 1) { r.to = r.side.length; n.from = 0; }
  }
  for (const r of runs) {
    if (r.by <= 0) continue;
    more.push(beside(r.side, -r.by, 1, ...onPast(r.side, r.by, r.from, r.to, on.sides)));
    // Where two sides that run on meet, the square between them.
    const next = beforeAfter(r.side)[1], n = runs.find(q => sameSide(q.side, next) && q.from < 1 && q.by > 0);
    if (!n || r.to < r.side.length - 1 || !pointsOut(r.side, next)) continue;
    const { b: [px, py], inward: [ix, iy] } = r.side, [jx, jy] = next.inward, det = ix * jy - iy * jx, m: Point = [(-r.by * jy + n.by * iy) / det, (-n.by * ix + r.by * jx) / det];
    more.push(poly([[px + ix * 0.5 + jx * 0.5, py + iy * 0.5 + jy * 0.5], [px - ix * r.by, py - iy * r.by], [px + m[0], py + m[1]], [px - jx * n.by, py - jy * n.by]]));
  }
  return subtract(more.length ? union([...own, ...more]) : own, [...taken, ...less, ...on.past]);
}

/** Trim that shows at the end of tile in outside corners: where it stands on the surface, and the strip chosen for it, if any. */
export function trimsOf(job: Job, s: Surface, all = meetings(job)): { side: Side; shapes: Poly[]; material: string | null }[] {
  if (!s.edges.some(e => e.laps)) return [];
  const mine = outsides(job, all).filter(c => c.one.surface === s && settled(c)), inner = corners(job, all), on = mitersOn(job, s, all);
  const away = [...on.past, ...takenByCorners(job, s, all), ...mine.filter(c => endOf(c) === 'under').map(c => inFront(c, inner))];
  return mine.flatMap(c => {
    const e = edgeAt(c.one), [prev, next] = beforeAfter(c.one), more = (y: Side, out: boolean) => out ? mine.find(k => sameSide(k.one, y) && edgeAt(y).laps !== null)?.over ?? 0 : 0; // round a corner of the outline
    // Inside a niche or window the trims of two sides meet in the corner, and neither runs on behind the tile.
    const meets = (y: Side, out: boolean) => { const k = c.one.opening && !out ? mine.find(k => sameSide(k.one, y)) : undefined, laps = k && edgeAt(y).laps; return typeof laps === 'number' && laps ? k!.over - laps : 0; };
    const [first, last] = betweenEnds(c, inner), start = Math.max(first, first < c.over + 1 ? meets(prev, pointsOut(prev, c.one)) : 0), end = Math.min(last, last > c.one.length - c.over - 1 ? c.one.length - meets(next, pointsOut(c.one, next)) : Infinity), [from, to] = onPast(c.one, c.over, start - (start < 1 ? more(prev, pointsOut(prev, c.one)) : 0), end + (end > c.one.length - 1 ? more(next, pointsOut(c.one, next)) : 0), on.sides);
    return typeof e.laps === 'number' && e.laps ? [{ side: c.one, shapes: subtract([beside(c.one, -c.over, e.laps - c.over, from, to)], away), material: e.strips[0] ?? null }] : [];
  });
}

/** Says for one side what its tile does in its inside corners: stops against the next tile, runs behind it, or neither is decided. */
export function setCorner(job: Job, side: Side, does: 'stops' | 'behind' | 'open', all = corners(job)): Surface[] {
  const mine = (surfaces: Surface[], x: Side, against: boolean) => surfaces.map(s => s.id === x.surface.id ? { ...s, edges: withEdge({ ...x, surface: s }, { against }) } : s);
  return all.filter(c => sameSide(c.one, side)).reduce((now, c) => mine(now, c.other, does === 'behind'), mine(job.surfaces, side, does === 'stops'));
}
/** Where a surface has tile that is mitered with the next. */
export const miters = (job: Job, s: Surface, all = meetings(job)): Outside[] => s.edges.some(e => e.laps === 'miter') ? outsides(job, all).filter(c => c.one.surface === s && c.square && endOf(c) === 'miter') : [];

/** Says for one side what its tile does in its outside corners: runs on over the next tile, stops behind it, meets it in a miter, or neither is decided.
 *  `trim` is how much of a trim shows at the end of the tile that runs on. */
export function setLap(job: Job, side: Side, does: 'over' | 'under' | 'miter' | 'open', trim = 0, all = outsides(job)): Surface[] {
  const put = (surfaces: Surface[], x: Side, laps: Edge['laps']) => surfaces.map(s => s.id === x.surface.id ? { ...s, edges: withEdge({ ...x, surface: s }, { laps }) } : s);
  return all.filter(c => sameSide(c.one, side)).reduce((now, c) => put(now, c.other, does === 'miter' ? does : does === 'under' ? trim : null), put(job.surfaces, side, does === 'miter' ? does : does === 'over' ? trim : null));
}
const faceUp = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
export const openLap = (c: Outside) => c.square && endOf(c) === 'open';

/** Settles every corner that is still open. Inside corners: the tile of the surface earlier in the job goes first and runs behind. Outside
 *  corners: a surface that faces up laps over, so that water runs off without meeting a joint; otherwise the earlier one does. The sill of a
 *  niche or window fits between the sides: its front stands out as far as the tile of the wall, which would need a notch at both corners if the
 *  sill ran on under them. A starting point of ours. */
export function decideCorners(job: Job): Surface[] {
  let surfaces = job.surfaces;
  const first = (c: Outside) => faceUp(c.one.surface) !== faceUp(c.other.surface) ? faceUp(c.one.surface) : job.surfaces.indexOf(c.one.surface) < job.surfaces.indexOf(c.other.surface);
  for (const c of outsides(job)) if (c.blunt && !c.square && endOf(c) === 'open') surfaces = surfaces.map(s => s.id === c.one.surface.id ? { ...s, edges: withEdge({ ...c.one, surface: s }, { laps: 'miter' }) } : s);
    else if (openLap(c) && first(c)) surfaces = surfaces.map(s => s.id === c.one.surface.id ? { ...s, edges: withEdge({ ...c.one, surface: s }, { laps: 0 }) } : s);
  const met = meetings(job), fits = sillCorner(met), before = (c: Corner) => fits(c) || !fits({ ...c, one: c.other, other: c.one }) && job.surfaces.indexOf(c.one.surface) > job.surfaces.indexOf(c.other.surface);
  for (const c of corners(job, met)) if (undecided(c) && before(c)) surfaces = surfaces.map(s => s.id === c.one.surface.id ? { ...s, edges: withEdge({ ...c.one, surface: s }, { against: true }) } : s);
  return surfaces;
}
/** Whether a corner is that of a sill with a side of the same niche or window, seen from the sill. */
function sillCorner(met: Meeting[]) {
  const holes = (s: Surface) => met.flatMap(m => m.corner !== 'outside' ? [] : m.one.surface === s ? [m.other.opening] : m.other.surface === s ? [m.one.opening] : []).filter(o => o !== null);
  return (c: Corner) => faceUp(c.one.surface) && !faceUp(c.other.surface) && holes(c.other.surface).some(o => holes(c.one.surface).includes(o));
}
/** Corners in which the sill of a niche or window still runs on under its sides, so that the wall tile below needs a notch at both ends of it. */
export const longSills = (job: Job): Corner[] => { const met = meetings(job), fits = sillCorner(met); return corners(job, met).filter(c => fits(c) && edgeAt(c.other).against && !edgeAt(c.one).against); };
/** Those sills fit between their sides, as with new ones. Sealant goes along to the tile that now stops there. */
export const fitSills = (job: Job): Surface[] => longSills(job).reduce((surfaces, c) => {
  const now = (x: Side): Side => ({ ...x, surface: surfaces.find(s => s.id === x.surface.id)! }), [sill, side] = [now(c.one), now(c.other)], sealant = edgeAt(sill).sealant ?? edgeAt(side).sealant;
  return surfaces.map(s => s === sill.surface ? { ...s, edges: withEdge(sill, { against: true, sealant }) } : s === side.surface ? { ...s, edges: withEdge(side, { against: false, sealant: null }) } : s);
}, job.surfaces);
const undecided = (c: Corner) => !edgeAt(c.one).against && !edgeAt(c.other).against;
/** What is wrong or open about the corners of a surface, in words for the user. */
export function cornerProblems(job: Job, s: Surface, all = corners(job), out = outsides(job)): string[] {
  const mine = all.filter(c => c.one.surface === s), edges = out.filter(c => c.one.surface === s), list = (cs: Meeting[]) => [...new Set(cs.map(c => `${c.one.name.replace(/^Side/, 'side')} (${c.other.surface.name})`))].join('; ');
  const open = mine.filter(undecided), both = mine.filter(c => edgeAt(c.one).against && edgeAt(c.other).against), clash = edges.filter(c => c.square && endOf(c) === 'clash');
  return [...(open.length ? [`Cuts do not allow for the tile on the next surface at: ${list(open)}. Choose which tile runs behind, under Setting.`] : []),
    ...(both.length ? [`Each tile is set to stop against the other at: ${list(both)}. One of them has to run behind.`] : []),
    ...(edges.some(openLap) ? [`Neither tile covers the edge of the other at: ${list(edges.filter(openLap))}. Choose which one laps over, under Setting.`] : []),
    ...(clash.length ? [clash.some(c => edgeAt(c.one).laps === 'miter' || edgeAt(c.other).laps === 'miter') ? `Only one of the two tiles is set to be mitered at: ${list(clash)}. Choose again how they end, under Setting.` : `Each tile is set to lap over the other at: ${list(clash)}. One of them has to stop behind.`] : []),
    ...(edges.some(c => c.blunt && !c.square) ? [`The curb or wall turns by less than a right angle, and only a miter closes that corner, at: ${list(edges.filter(c => c.blunt && !c.square))}. Set both tiles to be mitered, under Setting.`] : []),
    ...(edges.some(c => !c.square && !c.blunt) ? [`Far from square, so cuts go to the bare edge at: ${list(edges.filter(c => !c.square && !c.blunt))}. Measure the last tile in place.`] : [])];
}
