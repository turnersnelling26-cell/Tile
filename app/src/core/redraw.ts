// Changing a drawing: moving, turning, flipping, recoloring and adding parts. Everything here is in the drawing's own inches, y down,
// so a positive turn is clockwise on the screen, as in the inlay engine.
import ClipperLib from 'clipper-lib';
import { bounds, fewerPoints, simplify, type Box, type Point, type Ring } from './geometry.ts';
import { makeEngine } from './inlay-engine.js';
import type { InlayDesign, Part, Plain } from './inlayDesign.ts';

const round = (v: number) => { const r = Math.round(v * 1000) / 1000; return r === 0 ? 0 : r; };
const at2 = ([x, y]: Point): Point => [round(x), round(y)];
const RAD = Math.PI / 180;
const angle = (deg: number) => { const d = round(((deg + 180) % 360 + 360) % 360 - 180); return d === -180 ? 180 : d; };

/** What is drawn for a part, before the shop rules: outlines by stone, the lowest first. Kept for as long as the part exists. */
export type Shape = { stone: string; rings: Ring[] };
const drawn = new WeakMap<Part, Shape[]>(), UNITS = 1000;
export function shapesOf(part: Part): Shape[] {
  let s = drawn.get(part);
  if (!s) drawn.set(part, s = makeEngine(ClipperLib, UNITS, 0.03125).draw([part]).map(({ ps, s }) => ({ stone: s, rings: ps.map(r => r.map(({ X, Y }): Point => [X / UNITS, Y / UNITS])) })));
  return s;
}

/** The part with its points as x and y, instead of a distance and an angle. */
export function cartesian<T extends Part>(p: T): T {
  if (!('polar' in p) || !p.polar) return p;
  const flat = ([r, a]: Point): Point => at2([r * Math.cos(a * RAD), r * Math.sin(a * RAD)]), { polar: _, ...rest } = p as Plain & { polar?: 0 | 1 }, q = rest as Plain;
  switch (q.t) {
    case 'rib': return { ...q, p: q.p.map(s => 'sp' in s ? { sp: [flat(s.sp[0]), s.sp[1], s.sp[2]] } : flat(s)) } as T;
    case 'leaf': return { ...q, b: flat(q.b), e: flat(q.e) } as T;
    case 'shape': return { ...q, p: q.p.map(flat) } as T; // its holes are never polar
    default: return { ...q, c: flat(q.c) } as T;
  }
}

/** Flipped left to right first, then enlarged and turned, all about one point, and then moved. */
export type Change = { move?: Point; about?: Point; turnDeg?: number; size?: number; flip?: boolean };
export function change(part: Part, c: Change): Part {
  const { move = [0, 0], about = [0, 0], turnDeg: deg = 0, size: k = 1, flip = false } = c, cos = Math.cos(deg * RAD), sin = Math.sin(deg * RAD);
  const to = ([x, y]: Point): Point => { const u = (flip ? about[0] - x : x - about[0]) * k, v = (y - about[1]) * k; return at2([about[0] + move[0] + u * cos - v * sin, about[1] + move[1] + u * sin + v * cos]); };
  const len = (n: number) => round(n * k), p = cartesian(part);
  /** Two halves in different stones change sides in a mirror. */
  const halves = (s: string, s2?: string) => s2 === undefined ? {} : flip ? { s: s2, s2: s } : {};
  switch (p.t) {
    case 'rib': return { ...p, p: p.p.map(q => 'sp' in q ? { sp: [to(q.sp[0]), len(q.sp[1]), q.sp[2]] } : to(q)), w: Array.isArray(p.w) ? [len(p.w[0]), len(p.w[1])] : len(p.w), ...p.bead !== undefined && { bead: len(p.bead) } };
    case 'leaf': return { ...p, b: to(p.b), e: to(p.e), w: len(p.w), ...flip && p.bend !== undefined && { bend: -p.bend || 0 }, ...halves(p.s, p.s2) };
    case 'flower': return { ...p, c: to(p.c), r: len(p.r), w: len(p.w), ...p.cr !== undefined && { cr: len(p.cr) }, rot: angle((flip ? 180 - (p.rot ?? 0) : p.rot ?? 0) + deg), ...halves(p.s, p.s2) };
    case 'blob': return { ...p, c: to(p.c), rx: len(p.rx), ry: len(p.ry), rot: angle((flip ? -(p.rot ?? 0) : p.rot ?? 0) + deg) }; // the unevenness of its outline is not mirrored
    case 'shape': return { ...p, p: p.p.map(to), ...p.holes && { holes: p.holes.map(h => h.map(to)) } };
    case 'disc': return { ...p, c: to(p.c), r: len(p.r) };
    case 'ring': return { ...p, c: to(p.c), r0: len(p.r0), r1: len(p.r1) };
    case 'group': return { ...p, items: flip ? p.items.map(q => change(q, { flip })) : p.items, at: to(p.at ?? [0, 0]), rot: angle((flip ? -(p.rot ?? 0) : p.rot ?? 0) + deg), sc: +((p.sc ?? 1) * k).toFixed(6) };
    default: { // a repeat goes round the middle of the drawing, so it is moved as a group
      const mirrored = (items?: Part[]) => flip ? items?.map(q => change(q, { flip })) : items;
      const own: Part = p.t === 'mirror' ? { ...p, items: mirrored(p.items)! } : { ...p, ...p.items && { items: mirrored(p.items) }, ...p.half && { half: mirrored(p.half) } }, home = to([0, 0]);
      return deg || k !== 1 || home[0] || home[1] ? { t: 'group', items: [own], at: home, rot: angle(deg), sc: k } : own;
    }
  }
}

/** The parts of a group or a repeat, each on its own and in the same place. Any other part stays as it is. */
export function takeApart(p: Part): Part[] {
  switch (p.t) {
    case 'group': return p.items.map(q => change(q, { move: p.at, turnDeg: p.rot, size: p.sc }));
    // A mirror across the level axis is one across the upright axis and half a turn.
    case 'mirror': return [...p.items, ...p.items.map(q => change(q, { flip: true, turnDeg: p.axis === 'y' ? 180 : 0 }))];
    case 'radial': return Array.from({ length: p.n }, (_, i) => { const turn = i * 360 / p.n; return [...(p.items ?? []).map(q => change(q, { turnDeg: turn })), ...(p.half ?? []).map(q => change(q, { turnDeg: turn })), ...(p.half ?? []).map(q => change(q, { flip: true, turnDeg: 180 + turn }))]; }).flat();
    default: return [p];
  }
}

/** What parts take up, for placing them. A round part goes by its middle, whatever the short lines it is drawn with come to. */
export function boxOf(parts: Part[]): Box {
  const p = parts.length === 1 ? cartesian(parts[0]) : null, r = p?.t === 'disc' ? p.r : p?.t === 'ring' ? p.r1 : 0;
  if (p && 'c' in p) return { x0: p.c[0] - r, x1: p.c[0] + r, y0: p.c[1] - r, y1: p.c[1] + r };
  return bounds(parts.flatMap(q => shapesOf(q).flatMap(s => s.rings)));
}

/** A place on a part that can be dragged. */
export type Handle = { at: Point; name: string; set: (to: Point) => Part };
/** More points than this are too close together to drag one by one. */
export const MOST_HANDLES = 24;
export function handlesOf(part: Part): Handle[] {
  const p = cartesian(part), far = (c: Point, q: Point) => Math.max(0.02, round(Math.hypot(q[0] - c[0], q[1] - c[1]))), turn = (c: Point, q: Point) => angle(Math.atan2(q[1] - c[1], q[0] - c[0]) / RAD);
  const out = (c: Point, r: number, deg: number): Point => [c[0] + r * Math.cos(deg * RAD), c[1] + r * Math.sin(deg * RAD)];
  switch (p.t) {
    case 'rib': return p.p.length > MOST_HANDLES ? [] : p.p.map((q, i): Handle => ({ at: 'sp' in q ? q.sp[0] : q, name: `Point ${i + 1}`, set: to => ({ ...p, p: p.p.map((o, k) => k !== i ? o : 'sp' in o ? { sp: [at2(to), o.sp[1], o.sp[2]] } : at2(to)) }) }));
    case 'shape': return p.p.length > MOST_HANDLES ? [] : p.p.map((q, i): Handle => ({ at: q, name: `Point ${i + 1}`, set: to => ({ ...p, p: p.p.map((o, k) => k === i ? at2(to) : o) }) }));
    case 'leaf': return [{ at: p.b, name: 'Base', set: to => ({ ...p, b: at2(to) }) }, { at: p.e, name: 'Tip', set: to => ({ ...p, e: at2(to) }) }];
    case 'flower': return [{ at: out(p.c, p.r, p.rot ?? 0), name: 'Petal tip', set: to => { const r = far(p.c, to), k = r / p.r; return { ...p, r, w: round(p.w * k), ...p.cr !== undefined && { cr: round(p.cr * k) }, rot: turn(p.c, to) }; } }];
    case 'blob': return [{ at: out(p.c, p.rx, p.rot ?? 0), name: 'Long side', set: to => ({ ...p, rx: far(p.c, to), rot: turn(p.c, to) }) }, { at: out(p.c, p.ry, (p.rot ?? 0) + 90), name: 'Short side', set: to => ({ ...p, ry: far(p.c, to) }) }];
    case 'disc': return [{ at: out(p.c, p.r, 0), name: 'Size', set: to => ({ ...p, r: far(p.c, to) }) }];
    case 'ring': return [{ at: out(p.c, p.r1, 0), name: 'Outside', set: to => ({ ...p, r1: Math.max(p.r0 + 0.02, far(p.c, to)) }) }, { at: out(p.c, p.r0, 180), name: 'Inside', set: to => ({ ...p, r0: Math.min(p.r1 - 0.02, far(p.c, to)) }) }];
    default: return [];
  }
}

/** The same line or outline with as few points as it takes, so they can be dragged. It moves by at most `off` inches between them. */
export function withFewerPoints(part: Part, off: number): Part {
  const p = cartesian(part);
  if (p.t === 'shape') return { ...p, p: simplify(p.p, off) };
  if (p.t !== 'rib' || p.p.some(q => 'sp' in q)) return part;
  return { ...p, p: fewerPoints(p.p as Ring, off) };
}

/** Another point on the line nearest to `at`, or null when the part has no line of points or already has as many as can be dragged. */
export function withPoint(part: Part, at: Point): Part | null {
  const p = cartesian(part);
  if (p.t !== 'rib' && p.t !== 'shape' || p.p.length >= MOST_HANDLES) return null;
  const spots = p.p.map((q): Point => 'sp' in q ? q.sp[0] : q), last = p.t === 'shape' ? spots.length : spots.length - 1;
  const off = Array.from({ length: last }, (_, i) => {
    const a = spots[i], b = spots[(i + 1) % spots.length], [dx, dy] = [b[0] - a[0], b[1] - a[1]], t = Math.min(1, Math.max(0, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a[0] + t * dx - at[0], a[1] + t * dy - at[1]);
  });
  return { ...p, p: p.p.toSpliced(off.indexOf(Math.min(...off)) + 1, 0, at2(at)) } as Part;
}
/** Without one of its points, or null when it needs them all. */
export function withoutPoint(part: Part, i: number): Part | null {
  const p = cartesian(part);
  return (p.t === 'rib' && p.p.length > 2 || p.t === 'shape' && p.p.length > 3) ? { ...p, p: p.p.toSpliced(i, 1) } as Part : null;
}

export const TOOLS = { rib: 'Stem', leaf: 'Leaf', flower: 'Flower', blob: 'Oval', shape: 'Outline', disc: 'Dot', ring: 'Ring' } as const;
export type Tool = keyof typeof TOOLS;
/** Tools that take a row of points, a drag from one point to another, or one click. */
export const PATHS: readonly Tool[] = ['rib', 'shape'], DRAGS: readonly Tool[] = ['leaf'];
/** A new part at the points given. `size` is about how large it should be, in inches. */
export function newPart(t: Tool, points: Ring, size: number, stone: string): Part {
  const [a, b = a] = points.map(at2), s = stone, r = round(size);
  switch (t) {
    case 'rib': return { t, p: points.map(at2), w: round(size * 0.25), s };
    case 'shape': return { t, p: points.map(at2), smooth: 1, s };
    case 'leaf': return { t, b: a, e: b, w: round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.42), bend: 0.12, s };
    case 'flower': return { t, c: a, n: 5, r, w: round(r * 0.95), pet: 'round', rot: -90, s };
    case 'blob': return { t, c: a, rx: r, ry: round(r * 0.6), rot: 0, s };
    case 'disc': return { t, c: a, r: round(r * 0.35), s };
    case 'ring': return { t, c: a, r0: round(r * 0.7), r1: r, s };
  }
}

/** The stones a part is made of, each with the name of its field. */
export const stonesOf = (p: Part): [field: 's' | 's2' | 'inner' | 'center', stone: string][] =>
  p.t === 'group' || p.t === 'radial' || p.t === 'mirror' ? [] : (['s', 's2', 'inner', 'center'] as const).flatMap(f => { const v = (p as Record<string, unknown>)[f]; return typeof v === 'string' ? [[f, v]] : []; });

export { blankDesign } from './inlayDesign.ts';
/** A letter that no stone has yet. */
export const freeCode = (d: InlayDesign): string => { for (let n = 0; ; n++) { const c = String.fromCharCode(65 + n % 26) + (n > 25 ? Math.floor(n / 26) : ''); if (!Object.hasOwn(d.stones, c)) return c; } };
