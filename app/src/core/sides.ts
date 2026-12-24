// The sides of surfaces and openings, where they touch in the room, and how tile stops in the corners between them.
import { planBorder } from './border.ts';
import { area, intersect, poly, signedArea, union, type Point, type Poly, type Ring } from './geometry.ts';
import { inlayOutline } from './inlay.ts';
import { cutFrom, type BorderLayer, type Edge, type Job, type Layer, type Opening, type Surface } from './job.ts';
import { findSurface, tileable, toRoom, type Vec3 } from './surface.ts';

export type Side = {
  surface: Surface; opening: Opening | null; /** From 0. */ side: number;
  a: Point; b: Point; length: number;
  /** Straight away from the side, over the tile. */ inward: Point;
  /** As on the installer's sheet: "Side 1 to 2", or "Window, top". */ name: string;
};

/** Every side of a surface, then those of its openings. */
export function sidesOf(surface: Surface): Side[] {
  const ring = (r: Ring, opening: Opening | null): Side[] => r.map((a, side): Side => {
    const b = r[(side + 1) % r.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, turn = Math.sign(signedArea(r)) * (opening ? -1 : 1) || 1;
    const inward: Point = [-(b[1] - a[1]) / length * turn, (b[0] - a[0]) / length * turn];
    const where = r.length !== 4 ? '' : inward[1] > 0.9 ? 'top' : inward[1] < -0.9 ? 'bottom' : inward[0] > 0.9 ? 'right' : inward[0] < -0.9 ? 'left' : '';
    return { surface, opening, side, a, b, length, inward, name: opening ? `${opening.name}, ${where || `side ${side + 1} to ${(side + 1) % r.length + 1}`}` : `Side ${side + 1} to ${(side + 1) % r.length + 1}` };
  });
  return [...ring(surface.outline, null), ...surface.openings.flatMap(o => ring(o.outline, o))];
}
const NONE = { sealant: null, strips: [], free: false, against: false };
export const edgeAt = (s: Pick<Side, 'surface' | 'opening' | 'side'>): Edge => s.surface.edges.find(e => e.opening === (s.opening?.id ?? null) && e.side === s.side) ?? { opening: s.opening?.id ?? null, side: s.side, ...NONE };
/** The surface's list of edges with one changed. An edge with nothing decided is not kept. */
export function withEdge(s: Pick<Side, 'surface' | 'opening' | 'side'>, patch: Partial<Edge>): Edge[] {
  const now = edgeAt(s), next = { ...now, ...patch }, empty = !next.sealant && !next.strips.length && !next.free && !next.against, known = s.surface.edges.includes(now);
  return known ? s.surface.edges.flatMap(e => e !== now ? [e] : empty ? [] : [next]) : empty ? s.surface.edges : [...s.surface.edges, next];
}

/** A changed surface whose edges still mean the same sides: after a corner is added or taken away, or an opening removed. */
export function reshape(s: Surface, patch: Partial<Surface>): Surface {
  const next = { ...s, ...patch };
  if (patch.edges) return next;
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
  return { ...next, edges: s.edges.flatMap(e => { const was = rings(s, e.opening), now = rings(next, e.opening); return was && now ? moved(was, now, e.side).map(side => ({ ...e, side })) : []; }) };
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Sides closer than this (mm) are taken to touch, and a side is dealt with when no more than this is left over. */
const TOUCH = 3;
export const LEFT_OVER = 25;
/** Planes that differ by less than this (sine of the angle, about 6 degrees) run on into each other, like the folds of a shower floor. */
const FLAT = 0.1;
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
      found.push({ one: p.side, other: q.side, from, length, corner: rise > FLAT ? 'inside' : rise < -FLAT ? 'outside' : 'flat' });
    }
  });
  return found;
}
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
export const regionOf = (job: Job, l: Layer): Poly[] | null => l.type === 'inlay' ? [poly(inlayOutline(l))] : l.type === 'border' ? [planBorder(l, lineOf(job, l)).band] : l.region && [poly(l.region)];

/** How far the tile along a side stands off the wall or floor (mm): the thickest there with its mortar. Null where none is laid, such
 *  as at a drain that takes up the edge, or beside a panel smaller than the wall. */
export function standOff(job: Job, side: Side): number | null {
  const base = intersect([beside(side, 0.5, 1)], tileable(side.surface));
  if (area(base) < LEFT_OVER / 2) return null;
  const here = job.layers.filter(l => {
    if (l.surface !== side.surface.id) return false;
    let r: Poly[] | null;
    try { r = regionOf(job, l); } catch { return false; } // a border that cannot be laid: its own surface says why
    return !r || area(intersect(base, r)) > LEFT_OVER / 2;
  });
  return here.length ? Math.max(...here.map(l => l.bed + Math.max(...cutFrom(l).map(id => job.materials.find(m => m.id === id)!.thickness)))) : null;
}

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

/** The parts of a surface that the tile of the next one takes up, where this one was chosen to stop against it. */
export function takenByCorners(job: Job, s: Surface): Poly[] {
  if (!s.edges.some(e => e.against)) return [];
  return union(corners(job).filter(c => c.one.surface === s && edgeAt(c.one).against).map(c => beside(c.one, -1, c.clear, c.from, c.from + c.length)));
}

/** Says for one side what its tile does in its inside corners: stops against the next tile, runs behind it, or neither is decided. */
export function setCorner(job: Job, side: Side, does: 'stops' | 'behind' | 'open', all = corners(job)): Surface[] {
  const mine = (surfaces: Surface[], x: Side, against: boolean) => surfaces.map(s => s.id === x.surface.id ? { ...s, edges: withEdge({ ...x, surface: s }, { against }) } : s);
  return all.filter(c => sameSide(c.one, side)).reduce((now, c) => mine(now, c.other, does === 'behind'), mine(job.surfaces, side, does === 'stops'));
}
/** Settles every inside corner that is still open: the tile of the surface earlier in the job goes first and runs behind. A starting point of ours. */
export function decideCorners(job: Job): Surface[] {
  let surfaces = job.surfaces;
  for (const c of corners(job)) if (undecided(c) && job.surfaces.indexOf(c.one.surface) > job.surfaces.indexOf(c.other.surface)) surfaces = surfaces.map(s => s.id === c.one.surface.id ? { ...s, edges: withEdge({ ...c.one, surface: s }, { against: true }) } : s);
  return surfaces;
}
const undecided = (c: Corner) => !edgeAt(c.one).against && !edgeAt(c.other).against;
/** What is wrong or open about the inside corners of a surface, in words for the user. */
export function cornerProblems(job: Job, s: Surface, all = corners(job)): string[] {
  const mine = all.filter(c => c.one.surface === s), list = (cs: Corner[]) => [...new Set(cs.map(c => `${c.one.name.replace(/^Side/, 'side')} (${c.other.surface.name})`))].join('; ');
  const open = mine.filter(undecided), both = mine.filter(c => edgeAt(c.one).against && edgeAt(c.other).against);
  return [...(open.length ? [`Cuts do not allow for the tile on the next surface at: ${list(open)}. Choose which tile runs behind, under Setting.`] : []),
    ...(both.length ? [`Each tile is set to stop against the other at: ${list(both)}. One of them has to run behind.`] : [])];
}
