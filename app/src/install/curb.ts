// Draws a curb the way it is bought, and the shower as high over the floor of the room as its tray or mortar bed makes it. The form of a shower starts with a curb
// of our own size, and with floor and room at one level: then the tile on the curb, on the walls beside it and at its foot is cut wrong. Works from the drawing as it is,
// so it can be pressed again after another tray, curb or mat was chosen. A curb that turns a corner has a run on each side of it: a point in line with one run moves
// with that run, and the corner itself with both, so the tops stay mitered.
import { floorBuild, bases, type Base } from '../core/base.ts';
import { workGroups, type Work } from '../core/amounts.ts';
import { curbPlan, curbRuns, dot, isFlat, NEAR, ring, type CurbCut, type CurbPlan, type CurbRun } from '../core/curbs.ts';
import { type Point } from '../core/geometry.ts';
import type { Job, Layer, Surface } from '../core/job.ts';
import { insideOf, moveOpening } from '../core/openings.ts';
import { isCeiling, toRoom, type Vec3 } from '../core/surface.ts';
import { backOf } from '../core/things.ts';
import { tidy } from '../core/units.ts';
import { follow, pairOf } from './refit.ts';
import { meetings } from '../core/sides.ts';

/** mm: sizes this near each other are the same. */
const SAME = 0.3;
/** mm: how far past the ends of the curb walls and floors still end in line with it: about the thickness of a wall. */
const PAST = 200;
/** mm: a pane whose foot is this near the top of the curb stands on it, on its tile. */
const FOOT = 80;
/** mm: a wall this near the end of the curb stands at it. */
const THROUGH = 30;

export type CurbFit = {
  name: string;
  /** Across, and its top over the shower floor at the entrance and over the face the floor of the room is tiled on (mm): as drawn, and as bought. */
  wide: [number, number]; inside: [number, number]; outside: [number, number];
  /** How much higher than drawn the shower comes to stand over the room (mm). */ lift: number;
  /** What lies on the subfloor outside, under the tile (mm); null when no floor is drawn there. */ floor: number | null;
  /** How its runs are cut, when it turns a corner. */ corner: CurbPlan | null;
  /** The drawing has these sizes already. */ done: boolean;
  /** Why the app cannot redraw it; empty when it can. */ hindered: string;
};
/** What a ready curb changes in the drawing of this shower. Null without one whose place over the subfloor is known: Schluter's stands on the subfloor beside the tray
 *  (handbook, page 34); where others stand was not read. */
export function curbFit(job: Job, w: Work = workGroups(job)): CurbFit | null {
  const all = bases(job, w), b = all.find(x => x.curb?.bought); if (!b || all.length !== 1) return null;
  const f = curbRuns(w), plan = sizes(b, w, typeof f === 'string' ? null : f[0]); if (!plan) return null;
  return { ...plan, hindered: typeof f === 'string' ? f : held(w, f) };
}
function sizes(b: Base, w: Work, f: CurbRun | null): Omit<CurbFit, 'hindered'> | null {
  const { curb, high, parts } = b; if (!curb?.bought || high === null || !parts.curb?.product?.startsWith('schluter')) return null;
  const floor = floorBuild(w), wide: [number, number] = [curb.wide, curb.bought.wide], inside: [number, number] = [curb.inside, curb.bought.high - high];
  // The top falls into the shower, so its outer edge is higher.
  const slope = f ? (f.z[1] - f.z[0]) / (f.q[1] - f.q[0]) : 0, now = curb.outside ?? curb.inside, outside: [number, number] = [now, curb.bought.high - (floor ?? 0) + slope * curb.bought.wide], lift = outside[1] - now - (inside[1] - inside[0]) - slope * (wide[1] - wide[0]);
  return { name: parts.curb.name, wide, inside, outside, lift, floor, corner: f && curbPlan(w), done: [wide, inside, outside].every(([x, y]) => Math.abs(x - y) < SAME) };
}

/** Walls that begin at the outer face of the curb or past it, such as a tiled wainscot in the rest of the room: they belong to the room, even where they touch the curb. */
function besides(w: Work, f: CurbRun[]): Set<Surface> {
  const pan = new Set(w.groups.get('pan')), stands = new Set(w.all.flatMap(m => pan.has(m.one.surface) ? [m.other.surface] : pan.has(m.other.surface) ? [m.one.surface] : []));
  return new Set(w.job.surfaces.filter(s => s.type === 'wall' && !stands.has(s) && f.some(r => ring(s).every(p => dot(r.n, p) > r.q[1] - NEAR))));
}
/** The surfaces that go up with the shower: its floor, curb, walls, and what is built on or into them. */
function showerOf(w: Work, f: CurbRun[]): Set<Surface> {
  const room = besides(w, f), pan = w.groups.get('pan') ?? [], mine = new Set([...pan, ...w.groups.get('curb') ?? []]), first = new Set(mine), outer = (s: Surface) => s.type === 'floor' && !mine.has(s), grounded = new Set(w.all.flatMap(m => outer(m.one.surface) ? [m.other.surface] : outer(m.other.surface) ? [m.one.surface] : []));
  for (let more = true; more;) {
    more = false;
    for (const m of w.all) for (const [x, y] of [[m.one.surface, m.other.surface], [m.other.surface, m.one.surface]]) if (mine.has(x) && !mine.has(y) && !outer(y) && !room.has(y) && (first.has(x) && y.type === 'wall' || !grounded.has(y) && (y.wet || y.type === 'other'))) { mine.add(y); more = true; }
  }
  return mine;
}
/** A wall that stands on both floors would have to be lifted in one part only. */
function held(w: Work, f: CurbRun[]): string {
  const mine = showerOf(w, f), curb = new Set(w.groups.get('curb')), both = new Set(w.all.flatMap(m => m.corner === 'flat' ? [] : [[m.one, m.other], [m.other, m.one]].flatMap(([x, y]) => mine.has(x.surface) && !curb.has(x.surface) && !mine.has(y.surface) && y.surface.type === 'floor' && !f.some(r => r.top === y.surface) ? [x.surface.name] : [])));
  // With a sloped foot the pan does not touch the wall, so also: a wall over the end of the curb that looks along it, from inside the shower to the floor of the room.
  const room = besides(w, f), stands = new Set(w.all.flatMap(m => [[m.one.surface, m.other.surface], [m.other.surface, m.one.surface]].flatMap(([x, y]) => x.type === 'wall' && y.type === 'floor' && !mine.has(y) ? [x] : [])));
  for (const s of stands) if (!room.has(s) && f.some(r => {
    const p = ring(s), o = toRoom(s, [0, 0]), faces = toRoom(s, [0, 0], 1).map((v, i) => v - o[i]) as Vec3, [a, b] = r.ends, x = dot(r.t, p[0]), along = dot(faces, r.t), across = p.map(q => dot(r.n, q));
    return Math.abs(along) > 0.99 && Math.abs(x - (along > 0 ? a : b)) < THROUGH && Math.min(...across) < r.q[0] - NEAR && Math.max(...across) > r.q[1] + NEAR;
  })) both.add(s.name);
  return both.size ? `${[...both].join(' and ')} ${both.size > 1 ? 'stand' : 'stands'} on the floor of the shower and on that of the room. Divide it where the curb ends first.` : '';
}

/** The job with the curb drawn as it is bought and the shower lifted to the height of its base. Walls end as high over the floor of the room as before, windows stay where they are,
 *  and tile keeps its place on the walls. Says what no longer touches. Throws when it cannot be done. */
export function drawCurb(job: Job): { job: Job; notes: string[] } {
  const w = workGroups(job), fit = curbFit(job, w), f = curbRuns(w);
  if (!fit) throw new Error('There is no shower with one ready Schluter curb on the buying list. Build up behind the tile first.');
  if (typeof f === 'string' || fit.hindered) throw new Error(`The curb cannot be redrawn by itself. ${fit.hindered || f as string}`);
  if (fit.done) return { job, notes: [] };
  const mine = showerOf(w, f), [{ n, t, q, ends, z }] = f, by = fit.wide[1] - fit.wide[0], raise = fit.inside[1] - fit.inside[0], slope = (z[1] - z[0]) / (q[1] - q[0]), { lift } = fit, add = (a: Vec3, z: number): Vec3 => [a[0], a[1], a[2] + z], none: Vec3 = [0, 0, 0];
  /** In line with two runs it is their corner, and stays on both lines. */
  const both = (on: CurbRun[]): Vec3 => { const [a, b] = on; if (!a) return none; const c = b ? 1 + dot(a.n, b.n) : 1; return [(a.n[0] + (b?.n[0] ?? 0)) * by / c, (a.n[1] + (b?.n[1] ?? 0)) * by / c, 0]; };
  const over = (r: CurbRun): Vec3 => [r.n[0] * by, r.n[1] * by, 0], tops = new Set(f.map(r => r.top)), outs = new Set(f.flatMap(r => r.out ?? [])), inLine = (r: CurbRun, p: Vec3) => { const x = dot(r.t, p); return Math.abs(dot(r.n, p) - r.q[1]) < NEAR && x > r.ends[0] - PAST && x < r.ends[1] + PAST; };
  const on = (p: Vec3, i: 0 | 1) => f.some(r => { const x = dot(r.t, p), [a, b] = i ? r.ends : r.inner; return Math.abs(dot(r.n, p) - r.q[i]) < NEAR && Math.abs(p[2] - z[i]) < NEAR && x > a - NEAR && x < b + NEAR; });
  /** The upper end of a wall stays, unless something is built on it. */
  const capped = new Set(w.all.filter(m => m.corner !== 'flat').flatMap(m => [[m.one, m.other], [m.other, m.one]].flatMap(([x, y]) => isFlat(y.surface) && !x.opening ? [x.surface] : [])));
  const headOf = (s: Surface) => s.type === 'wall' && !isFlat(s) ? Math.max(...ring(s).map(p => p[2])) : Infinity, ceiling = new Map([...mine].map(s => { const head = headOf(s), built = capped.has(s) && w.all.some(m => [[m.one, m.other], [m.other, m.one]].some(([x, y]) => x.surface === s && !x.opening && isFlat(y.surface) && [x.a, x.b].every(p => Math.abs(toRoom(s, p)[2] - head) < NEAR))); return [s, built ? Infinity : head]; }));
  // A tiled ceiling hangs from the house: it stays, and so do the tops of the walls under it. What moves with the curb moves along its slope.
  const lids = [...mine].filter(isCeiling).map(s => { const o = toRoom(s, [0, 0]); return { s, o, n: toRoom(s, [0, 0], 1).map((v, i) => v - o[i]) as Vec3 }; }), along = (l: typeof lids[number], d: Vec3): Vec3 => [d[0], d[1], -(l.n[0] * d[0] + l.n[1] * d[1]) / l.n[2]];
  const foot = Math.min(...[...outs].flatMap(s => ring(s).map(p => p[2]))), shift = (s: Surface, p: Vec3): Vec3 => {
    const across = both(f.filter(r => inLine(r, p))); if (!mine.has(s) && !outs.has(s)) return across;
    const lid = lids.find(l => l.s === s || s.type === 'wall' && Math.abs(dot(l.n, p) - dot(l.n, l.o)) < NEAR); if (lid) return along(lid, across);
    if (on(p, 0)) return add(across, lift + raise);
    if (on(p, 1)) return add(across, lift + raise + slope * by);
    if (outs.has(s) && Math.abs(p[2] - foot) < NEAR) return across;
    return add(across, p[2] > ceiling.get(s)! - NEAR ? 0 : lift);
  };
  const layers = new Map<string, Layer>(), surfaces = job.surfaces.map((s): Surface => {
    const p = ring(s), to = p.map(x => shift(s, x)), o = toRoom(s, [0, 0]), faces = toRoom(s, [0, 0], 1).map((v, i) => v - o[i]) as Vec3;
    if (to.every(d => d.every(v => Math.abs(v) < 0.001))) return s;
    // A face along the front of the curb moves as a whole, or stays; what is left over changes its outline.
    const front = f.find(r => Math.abs(dot(faces, r.n)) > 0.99 && p.every(x => inLine(r, x))), whole: Vec3 = add(front ? over(front) : none, tops.has(s) ? lift + raise : outs.has(s) || !mine.has(s) || isCeiling(s) ? 0 : lift);
    const axis = (e: Point): Vec3 => toRoom(s, e).map((v, i) => v - o[i]) as Vec3, u = axis([1, 0]), v = axis([0, 1]), outline = s.outline.map((c, i): Point => { const d = to[i].map((x, k) => x - whole[k]) as Vec3; return [tidy(c[0] + dot(d, u)), tidy(c[1] + dot(d, v))]; });
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: follow(l.region, s.outline, outline) } as Layer);
    return { ...s, outline, place: { ...s.place, x: tidy(s.place.x + whole[0]), y: tidy(s.place.y + whole[1]), z: tidy(s.place.z + whole[2]) } };
  });
  // What hangs or stands in the shower goes up with it; glass on the curb goes with its top.
  const deep = [...mine].filter(s => isFlat(s) && s.type === 'floor').flatMap(s => ring(s)), box = { n0: Math.min(...deep.map(p => dot(n, p))), n1: q[1], t0: Math.min(ends[0], ...deep.map(p => dot(t, p))), t1: Math.max(ends[1], ...deep.map(p => dot(t, p))) };
  const things = job.things.map(x => {
    const c = toRoom(backOf(x), [x.size[0] / 2, x.size[2] / 2], x.size[1] / 2), [a, b] = [dot(n, c), dot(t, c)]; if (a < box.n0 - NEAR || a > box.n1 + NEAR || b < box.t0 - NEAR || b > box.t1 + NEAR || x.kind === 'door') return x;
    const curbed = f.some(r => dot(r.n, c) > r.q[0] - NEAR) && Math.abs(x.at.z - z[0]) < FOOT; return { ...x, at: { ...x.at, z: tidy(x.at.z + lift + (curbed ? raise : 0)) } };
  });
  let next: Job = { ...job, surfaces, things, layers: job.layers.map(l => layers.get(l.id) ?? l) };
  // A window belongs to the house: it stays while the wall round it goes up.
  const windows = [...mine].flatMap(s => s.openings.filter(o => o.type === 'window').map(o => ({ s, o, has: insideOf(s, o, w.all) })));
  for (const { s, o } of windows) next = { ...next, ...moveOpening(next, s.id, o.id, [0, -lift]) };
  const now = new Set(meetings(next).map(pairOf)), apart = [...new Set(w.all.filter(m => !now.has(pairOf(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))];
  return { job: next, notes: apart.length ? [`These no longer touch, look at them in the drawing: ${apart.join('; ')}.`] : [] };
}

/** How the ends of a run are cut where the corner is not square. */
export const slantWords = (c: CurbCut): string => { const by = [...new Set(c.slanted.map(x => x.by))]; return `${c.slanted.length > 1 ? 'both ends' : 'one end'} cut ${by.map(b => `${b}°`).join(' and ')} from square`; };
/** What will be or was drawn, in one or two sentences. */
export function curbWords(fit: CurbFit, len: (mm: number) => string): string {
  const pair = ([a, b]: [number, number]) => Math.abs(a - b) < 1 ? len(b) : `${len(b)} (drawn ${len(a)})`;
  return `${fit.name}: ${pair(fit.wide)} wide, its top ${pair(fit.inside)} over the shower floor and ${pair(fit.outside)} over ${fit.floor === null ? 'the bare subfloor outside' : 'what the floor outside is tiled on'}.${Math.abs(fit.lift) > 1 ? ` The shower ${fit.lift > 0 ? 'goes up' : 'comes down'} by ${len(Math.abs(fit.lift))}, with its niches, fittings and glass; its walls end where they did, and windows stay.` : ''}${fit.corner && fit.corner.cuts.length > 1 ? ` It turns the corner in ${fit.corner.cuts.length} runs: ${fit.corner.cuts.map(c => `${c.label} is cut ${len(c.length)} long${c.slanted.length ? ` on its long edge, ${slantWords(c)}` : c.through.length ? ' and goes through' : ' and butts'}`).join(', ')}.` : ''}`;
}
