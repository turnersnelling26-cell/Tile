// Another width, depth or height for a space that is drawn already, with everything in it: “the 3 feet includes the curb”. One side moves, as a stretch in a drawing program does it, and
// what lies nearer stays (tape.ts has the stretch). Here is what a drawn space needs besides: finding it without a scan, a pan whose slopes still meet at the drain, and the room it stands in.
import { designJob } from '../core/choices.ts';
import { misfits, refitted } from '../core/artSize.ts';
import { facesOf } from '../core/fitted.ts';
import { bounds, crossesItself, intersect, poly, ringArea, type Point } from '../core/geometry.ts';
import { isDrawing, type FieldLayer, type Job, type Layer, type Recipe, type Surface, type Thing } from '../core/job.ts';
import { onCounter, startsFor } from '../core/outlets.ts';
import { tryAt } from '../core/checks.ts';
import { cutAt, repeatOf } from '../core/place.ts';
import { repaint } from '../core/repaint.ts';
import { meetings } from '../core/sides.ts';
import { isCeiling, surfaceProblems, toRoom, type Vec3 } from '../core/surface.ts';
import { facesOut } from '../core/tearout.ts';
import { addBench, benchBack, benchesIn, takeBench } from '../core/seats.ts';
import { backOf, HANGS, onSurface } from '../core/things.ts';
import { formatLength, inches, tidy } from '../core/units.ts';
import { grouped } from '../core/words.ts';
import { pairOf } from './refit.ts';
import { doorwaysKept, isRoom, onlyBase, roomKept } from './resizeRoom.ts';
import { OUT, planeOf, pull, tape, type Box, type BoxSide } from './tape.ts';

/** mm: points this near each other are the same. */
const NEAR = 2;
/** mm: the floor of a room may end this far past a side wall that stands out into it: the wall itself, with its boards. */
const WALL = 300;
export type SpaceSize = Box & {
  /** What its surfaces have in front of their names. */ name: string; /** How the space is turned in the room. */ turnDeg: number;
  /** How far the curb stands out in front of the depth (mm), 0 without one. */ curb: number; /** Sizes that can be set. */ can: ('width' | 'depth' | 'height')[];
  /** A backsplash: `width` is along the counter on the wall `of`, `height` that of its tile over the counter, and `depth` is 0. */
  splash?: { of: string; /** The counter over the floor. */ counter: number; /** How high the tile goes behind the range, where that is higher. */ raised: number | null; /** Which end moves when nobody says: the free one. */ moves: 'left' | 'right'; /** Its other walls, round the corner; each is a space by its own id. */ others: { id: string; name: string; width: number }[] };
};
type Moves = { width: 'left' | 'right'; depth: 'front' | 'back' };
export type NewSize = { width?: number; depth?: number; /** To the outside of the curb, in place of `depth`. */ depthWithCurb?: number; height?: number; moves?: Partial<Moves> };

const upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 0.5, ring = (s: Surface): Vec3[] => s.outline.map(p => toRoom(s, p)), most = (n: number[]) => Math.max(...n), least = (n: number[]) => Math.min(...n);
/** The whole job seen with this space square to the axes. Quarter turns come out exact, so that nothing drifts on the way there and back. */
function spin<T extends Pick<Job, 'surfaces' | 'things'>>(job: T, deg: number): T {
  if (Math.abs(deg % 360) < 1e-9) return job;
  const q = Math.round(deg / 90), exact = Math.abs(deg - q * 90) < 1e-9, c = exact ? [1, 0, -1, 0][(q % 4 + 4) % 4] : Math.cos(deg * Math.PI / 180), s = exact ? [0, 1, 0, -1][(q % 4 + 4) % 4] : Math.sin(deg * Math.PI / 180);
  const at = <P extends { x: number; y: number }>(p: P): P => ({ ...p, x: tidy(p.x * c - p.y * s), y: tidy(p.x * s + p.y * c) }), turn = (n: number) => { const t = tidy(n + deg); return t > 180 ? t - 360 : t <= -180 ? t + 360 : t; };
  return { ...job, surfaces: job.surfaces.map(x => ({ ...x, place: { ...at(x.place), turnDeg: turn(x.place.turnDeg) } })), things: job.things.map(t => ({ ...t, at: at(t.at), turnDeg: turn(t.turnDeg) })) };
}
const sideOf = (s: Surface): Exclude<BoxSide, 'top'> | null => { const n = facesOut(s); return (['left', 'right', 'back', 'front'] as const).find(k => { const [axis, sign] = OUT[k]; return n[axis] * sign < -0.999; }) ?? null; };

function sized(name: string, own: Surface[]): SpaceSize | string {
  // The faces of a tile base are called “Mudroom base, back”. Without a back wall another one of a dry room says by its name which way the back is.
  const walls = own.filter(s => s.type === 'wall' && upright(s)), dry = own.every(s => !s.wet), side = (s: Surface) => /\b(back|left|right|front)(?: wall)?$/i.exec(s.name)?.[1].toLowerCase(), back = walls.find(s => /\bback wall$/i.test(s.name)) ?? (dry ? walls.find(s => side(s) === 'back') ?? walls.find(side) : undefined) ?? walls[0];
  if (!back) return `${name} has no wall to measure from.`;
  const from = dry ? { left: -90, right: 90, front: 180 }[side(back) ?? ''] ?? 0 : 0, turnDeg = from ? tidy(((back.place.turnDeg + from + 180) % 360 + 360) % 360 - 180) : back.place.turnDeg, seen = spin({ surfaces: own, things: [] }, -turnDeg).surfaces, floors = seen.filter(s => s.type === 'floor'), faced = new Map<BoxSide, number[]>();
  for (const s of seen) if (s.type === 'wall' && upright(s)) { const side = sideOf(s); if (!side) return `${name} has a wall at a slant, so it has no single width and depth.`; faced.set(side, [...faced.get(side) ?? [], ring(s)[0][OUT[side][0]]]); }
  for (const [side, at] of faced) if (most(at) - least(at) > NEAR) return `${name} has more than one wall on its ${side} side, so it has no single ${side === 'left' || side === 'right' ? 'width' : 'depth'}.`;
  if (floors.some(s => s.place.tiltDeg > 0.1 && (s.outline.length > 4 || Math.abs(s.place.turnDeg / 90 - Math.round(s.place.turnDeg / 90)) > 1e-3))) return `The floor of ${name} has a slanted side, so it has no single width and depth.`;
  // Past the walls there may still be a curb that goes round a side, or the floor in a doorway.
  const on = floors.length ? floors : seen.filter(s => s.type === 'wall'), reach = (axis: 0 | 1) => on.flatMap(ring).map(p => p[axis]), at = (side: 'left' | 'right' | 'back' | 'front') => { const [axis, sign] = OUT[side]; return faced.get(side)?.[0] ?? (sign > 0 ? most(reach(axis)) : least(reach(axis))); };
  const x0 = at('left'), x1 = at('right'), y0 = at('front'), y1 = at('back'), tops = seen.filter(s => s.type === 'wall').map(s => most(ring(s).map(p => p[2]))), rim = floors.flatMap(ring), entry = rim.filter(p => Math.abs(p[1] - y0) < NEAR), base = rim.length ? most((entry.length ? entry : rim).map(p => p[2])) : 0, high = most(tops);
  const curb = Math.max(0, y0 - least(seen.filter(s => s.type === 'other').flatMap(ring).map(p => p[1]).concat(y0)));
  const level = most(tops) - least(tops) < NEAR && !own.some(s => isCeiling(s) && Math.abs(s.place.tiltDeg - 180) > 0.1);
  return { name, turnDeg, surfaces: own.map(s => s.id), at: { x: x0, y: y1, z: base }, width: x1 - x0, depth: y1 - y0, height: high - base, curb: faced.has('front') ? 0 : curb, can: [...x1 - x0 > 100 ? ['width' as const] : [], ...y1 - y0 > 100 ? ['depth' as const] : [], ...level ? ['height' as const] : []] };
}
/** The space a surface belongs to, by its name, as the list of surfaces shows it; `id` may be that name too. A string says why it has no sizes to set. */
export function spaceAt(job: Job, id: string): SpaceSize | string {
  const splash = splashAt(job, id); if (splash) return splash;
  const all = grouped(job.surfaces).filter(g => g.title), g = all.find(g => g.items.some(x => x.item.id === id)) ?? all.find(g => g.title.toLowerCase() === id.toLowerCase());
  if (g) { const made = sized(g.title, g.items.map(x => x.item)), own = typeof made !== 'string' && onlyBase(job, g.items.map(x => x.item)) ? { ...made, can: made.can.filter(c => c !== 'height') } : made, bare = typeof own === 'string' ? unbenched(job, g.items.map(x => x.item.id)) : null, free = bare && grouped(bare.surfaces).find(x => x.title === g.title); return free ? sized(g.title, free.items.map(x => x.item)) : own; }
  return `“${id}” is not part of a whole space.`;
}
/** The job without the benches of a space, or null without any. A bench that was put in later cuts the slopes of the floor, so sizes are read and set without it. */
function unbenched(job: Job, ids: string[]): Job | null {
  let next: Job | null = null; for (const b of benchesIn(job)) if (ids.includes(b.wall.id)) try { next = takeBench(next ?? job, b.ids[0]).job; } catch { return null; }
  return next;
}
export const spacesIn = (job: Job): SpaceSize[] => [...grouped(job.surfaces).flatMap(g => { if (g.items.some(x => splashWall(job, x.item))) return []; const s = g.title ? spaceAt(job, g.items[0].item.id) : ''; return typeof s === 'string' ? [] : [s]; }), ...splashes(job).map(walls => splashAt(job, walls[0].id)!)];

// ---- A backsplash: walls that stand on a counter ----
const splashWall = (job: Job, s: Surface): boolean => onCounter(s) && upright(s) && !/\b(?:tub|shower|bath)\b/i.test(s.name) && !job.scans?.some(x => x.surfaces.includes(s.id));
const spanX = (s: Surface): [number, number] => { const x = s.outline.map(p => p[0]); return [least(x), most(x)]; };
/** Where the tile ends at both ends of a wall, or null where that is not one level line. */
function topOf(s: Surface): number | null {
  const [x0, x1] = spanX(s), at = (x: number) => most(s.outline.filter(p => Math.abs(p[0] - x) < NEAR).map(p => p[1])), a = at(x0); return Math.abs(a - at(x1)) < NEAR ? a : null;
}
/** Every backsplash of the job with its walls, the main one first: walls on one counter that meet in a corner. */
function splashes(job: Job): Surface[][] {
  const left = job.surfaces.filter(s => splashWall(job, s)), out: Surface[][] = []; if (!left.length) return out;
  const pairs = left.length > 1 ? meetings(job).map(m => [m.one.surface.id, m.other.surface.id]) : [];
  while (left.length) {
    const own = [left.shift()!]; for (let i = 0; i < own.length; i++) for (const s of [...left]) if (pairs.some(p => p.includes(own[i].id) && p.includes(s.id))) { own.push(s); left.splice(left.indexOf(s), 1); }
    const wide = (s: Surface) => (/\bback wall$/i.test(s.name) ? 1e6 : 0) + spanX(s)[1] - spanX(s)[0]; out.push(own.sort((a, b) => wide(b) - wide(a)));
  }
  return out;
}
function splashAt(job: Job, id: string): SpaceSize | null {
  const title = (s: Surface) => s.name.replace(/[ ,]+(?:back |left |right )?wall$/i, ''), walls = splashes(job).find(w => w.some(s => s.id === id)) ?? splashes(job).find(w => title(w[0]).toLowerCase() === id.toLowerCase()) ?? splashes(job).find(w => w.some(s => s.name.toLowerCase() === id.toLowerCase())); if (!walls) return null;
  const s = walls.find(w => w.id === id || w.name.toLowerCase() === id.toLowerCase()) ?? walls[0], [x0, x1] = spanX(s), top = topOf(s), high = most(s.outline.map(p => p[1])), o = toRoom(s, [x0, 0]), ends = [x0, x1].map(x => walls.some(w => w !== s && w.outline.some(p => { const q = toRoom(w, p), e = toRoom(s, [x, 0]); return Math.hypot(q[0] - e[0], q[1] - e[1]) < 5; })));
  return { name: s === walls[0] ? title(s) : s.name, turnDeg: s.place.turnDeg, surfaces: [s, ...walls.filter(w => w !== s)].map(w => w.id), at: { x: o[0], y: o[1], z: s.place.z }, width: x1 - x0, depth: 0, height: top ?? high, curb: 0, can: ['width', ...top !== null && walls.every(w => { const t = topOf(w); return t !== null && Math.abs(t + w.place.z - top - s.place.z) < NEAR; }) ? ['height' as const] : []],
    splash: { of: s.id, counter: s.place.z, raised: top !== null && high > top + NEAR ? high : null, moves: ends[1] && !ends[0] ? 'left' : 'right', others: walls.filter(w => w !== s).map(w => ({ id: w.id, name: w.name, width: spanX(w)[1] - spanX(w)[0] })) } };
}

/** mm: how far out from the wall what stands there belongs to it, such as a counter and what is on it; how near two edges are the same; and how high over the counter wall cabinets are still hung, which is our own choice. */
const DEEP = 1000, EDGE = 40, /** How far from the wall the floor may end at cabinets. */ TOE = inches(30), HUNG = [inches(12), inches(24)];
const LONG = new Set<Thing['kind']>(['wall-cabinets', 'base-cabinets', 'box', 'shelf']), STANDS_AT = new Set<Thing['kind']>(['range', 'hood', 'sink']);
/** What stays together when a wall gets longer: a range with its hood and the higher tile behind it, a window with the sink below. */
type Block = { x0: number; x1: number; go: number; middle: boolean; name: string };

function resizedSplash(job: Job, box: SpaceSize, want: NewSize, side: 'left' | 'right'): { job: Job; notes: string[] } {
  const notes: string[] = [], len = (n: number) => formatLength(n, job.units); let next = job;
  if (want.width !== undefined && Math.abs(want.width - box.width) > 0.01) next = longer(next, box, want.width - box.width, side, notes);
  if (want.height !== undefined && Math.abs(want.height - box.height) > 0.01) next = higher(next, splashAt(next, box.splash!.of)!, want.height, notes);
  if (next === job) return { job, notes };
  const old = new Map(job.surfaces.map(s => [s.id, s])), bad = next.surfaces.flatMap(s => { const o = old.get(s.id)!, had = new Set(surfaceProblems(o)); return s === o ? [] : [...surfaceProblems(s).filter(p => !had.has(p)), ...crossesItself(s.outline) ? ['its outline would cross itself'] : []].map(p => `${s.name}: ${p}`); });
  if (bad.length) throw new Error(`At ${want.width !== undefined ? len(want.width) : len(want.height!)} something no longer fits. ${bad.join(' ')} Move or change that first.`);
  next = { ...next, layers: centered(job, next, notes) };
  const had = new Set(misfits(job).map(m => m.layer.id)); if (misfits(next).some(m => !had.has(m.layer.id))) { const art = refitted(next); next = art.job; notes.push(...art.notes); }
  const walls = box.surfaces.filter(id => JSON.stringify([old.get(id)!.outline, old.get(id)!.openings]) !== JSON.stringify([next.surfaces.find(s => s.id === id)!.outline, next.surfaces.find(s => s.id === id)!.openings]));
  // Where the new size brings narrow pieces, the tile starts where lay_tile would start it. A composed wall keeps its middle, for the figure that may stand there.
  for (const l of next.layers) {
    if (l.type !== 'field' || l.region || !walls.includes(l.surface) || job.composed?.some(r => [...r.surfaces, ...r.along ?? []].includes(l.surface)) || next.layers.some(x => x !== l && x.surface === l.surface && x.type === 'field')) continue;
    const before = job.layers.find(x => x.id === l.id) as FieldLayer, was = tryAt(job, before)({ name: '', origin: before.origin }).narrow, now = tryAt(next, l)({ name: '', origin: l.origin }).narrow; if (now <= was) continue;
    const best = startsFor(next, l)[0]; if (best.narrow >= now) continue;
    next = { ...next, layers: next.layers.map(x => x === l ? { ...l, origin: best.origin } : x) }; notes.push(`The start of ${l.name} on ${old.get(l.surface)!.name} was chosen anew (${best.name}), because the new size left ${now} narrow pieces there; now ${best.narrow || 'none'}.`);
  }
  // The back of a niche has its joints behind those of the wall: it goes as far as the tile of the wall went past the niche.
  for (const id of walls) {
    const s = old.get(id)!, now = next.surfaces.find(x => x.id === id)!, field = (j: Job, on: string) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === on && !l.region), a = field(job, id), b = field(next, id); if (!a || !b) continue;
    for (const o of s.openings) { const to = now.openings.find(x => x.id === o.id), back = facesOf(job, id, o.id).find(f => { const p = old.get(f)!.place; return Math.abs(p.tiltDeg - s.place.tiltDeg) < 1 && turnApart(p.turnDeg, s.place.turnDeg) < 1; }), l = back && field(next, back); if (!to || !l || l.material !== a.material) continue; const by = [0, 1].map(i => b.origin[i] - a.origin[i] - to.outline[0][i] + o.outline[0][i]); if (Math.max(...by.map(Math.abs)) > 0.1) next = { ...next, layers: next.layers.map(x => x === l ? { ...l, origin: [tidy(l.origin[0] + by[0]), tidy(l.origin[1] + by[1])] } : x) }; }
  }
  const drawn = stretched(job, next, walls), color = repaint(job, drawn.job, walls, null, true); notes.push(...color.said);
  const counted = job.composed?.some(r => r.surfaces.some(id => walls.includes(id)) && (r.shapes || /\b[xy]\b/.test(JSON.stringify([r.paint.map(p => [p.where, p.tone]), r.turn?.map(p => [p.where, p.turn])]))));
  if (color.said.length && counted) notes.push(drawn.shapes ? 'Lines of the composition that run along the wall were stretched with it, and its figures moved along with the middle. LOOK at it: a number written into its formulas still counts from the left end of the wall.' : 'LOOK at it: numbers in its formulas still count from the left end of the wall, so a figure in the middle may need compose with new ones.');
  return { job: color.job, notes };
}

/** The lines and figures of what is composed over one of these walls alone, for its new size. */
function stretched(was: Job, job: Job, walls: string[]): { job: Job; shapes: boolean } {
  let shapes = false; const size = (j: Job, id: string) => { const b = bounds([j.surfaces.find(s => s.id === id)!.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
  const composed = job.composed?.map((r): Recipe => {
    if (r.surfaces.length !== 1 || !walls.includes(r.surfaces[0]) || !r.shapes) return r;
    const [w, h] = size(was, r.surfaces[0]), [W, H] = size(job, r.surfaces[0]); shapes = true;
    return { ...r, shapes: Object.fromEntries(Object.entries(r.shapes).map(([k, s]) => {
      const p = s.line ?? s.area ?? [], x = p.map(q => q[0]), y = p.map(q => q[1]), along = s.line && (most(x) - least(x)) * r.unit > w * 0.6, up = along && most(y) * r.unit < h * 1.5, to = (q: Point): Point => along ? [tidy(q[0] * W / w), up ? tidy(q[1] * H / h) : q[1]] : [tidy(q[0] + (W - w) / 2 / r.unit), q[1]];
      return [k, { ...s, ...s.line ? { line: s.line.map(to) } : {}, ...s.area ? { area: s.area.map(to) } : {} }];
    })) };
  });
  return { job: composed ? { ...job, composed } : job, shapes };
}

const turnApart = (a: number, b: number) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
/** The things that stand or hang at a wall, with their place on it: from, to, and the height of their foot. */
function atWall(job: Job, s: Surface, others: Surface[]): { t: Thing; x0: number; x1: number; foot: number; along: boolean }[] {
  const spot = (w: Surface, t: Thing) => { const back = backOf(t), q = [0, t.size[0]].flatMap(x => [0, t.size[1]].map(y => onSurface(w, toRoom(back, [x, 0], y)))), x = q.map(p => p[0]), out = q.map(p => p[2]), [a, b] = spanX(w); return { x0: least(x), x1: most(x), foot: q[0][1], off: least(out), along: turnApart(t.turnDeg, w.place.turnDeg) < 1, on: most(x) > a - EDGE && least(x) < b + EDGE && least(out) > -EDGE * 3 && least(out) < DEEP }; };
  return job.things.flatMap(t => { const at = spot(s, t); if (!at.on || !at.along && others.some(w => { const o = spot(w, t); return o.on && (o.along || o.off < at.off); })) return []; return [{ t, ...at }]; });
}

function longer(job: Job, box: SpaceSize, by: number, side: 'left' | 'right', notes: string[]): Job {
  const id = box.splash!.of, s = job.surfaces.find(x => x.id === id)!, len = (n: number) => formatLength(n, job.units), [X0, X1] = spanX(s), W = X1 - X0, L = side === 'left' ? -by : 0, R = side === 'right' ? by : 0, mid = (X0 + X1) / 2;
  const u = [Math.cos(s.place.turnDeg * Math.PI / 180), Math.sin(s.place.turnDeg * Math.PI / 180)], others = job.surfaces.filter(x => box.surfaces.includes(x.id) && x.id !== id), here = atWall(job, s, others);
  // What stays together, and which end it keeps its distance from. In the middle it stays in the middle.
  const inner = [...new Set(s.outline.map(p => p[0]))].filter(x => x > X0 + NEAR && x < X1 - NEAR).sort((a, b) => a - b), spans: { x0: number; x1: number; name: string; first: number }[] = [
    ...here.filter(h => STANDS_AT.has(h.t.kind)).map(h => ({ x0: h.x0, x1: h.x1, name: h.t.name, first: h.t.kind === 'range' ? 0 : h.t.kind === 'hood' ? 1 : 3 })),
    ...inner.length === 2 ? [{ x0: inner[0], x1: inner[1], name: `The higher tile of ${s.name}`, first: 2 }] : [],
    ...s.openings.filter(o => ['window', 'door'].includes(o.type)).map(o => { const b = bounds([o.outline]); return { x0: b.x0, x1: b.x1, name: o.name, first: 2 }; })];
  const blocks: Block[] = []; for (const a of spans.sort((p, q) => p.first - q.first)) {
    const same = blocks.find(b => Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.5 * Math.min(b.x1 - b.x0, a.x1 - a.x0)); if (same) { same.x0 = Math.min(same.x0, a.x0); same.x1 = Math.max(same.x1, a.x1); continue; }
    const c = (a.x0 + a.x1) / 2, middle = Math.abs(c - mid) < 15; blocks.push({ x0: a.x0, x1: a.x1, name: a.name, middle, go: middle ? (L + R) / 2 : c < mid ? L : R });
  }
  blocks.sort((a, b) => a.x0 - b.x0);
  const lo = X0 + L, hi = X1 + R; for (const b of blocks) if (b.x1 - b.x0 <= W + NEAR && (b.x0 + b.go < lo - NEAR && b.x0 > X0 - NEAR || b.x1 + b.go > hi + NEAR && b.x1 < X1 + NEAR)) throw new Error(`${b.name} is ${len(b.x1 - b.x0)} wide and would no longer fit on a wall of ${len(W + by)}. Move or change that first.`);
  for (const [i, b] of blocks.entries()) { const a = blocks[i - 1]; if (a && a.x1 <= b.x0 + NEAR && a.x1 + a.go > b.x0 + b.go + NEAR) throw new Error(`On a wall of ${len(W + by)} ${a.name} and ${b.name} would run into each other. Move or change one of them first.`); }
  /** An edge goes with the end or the block it is at, or with the nearer of its neighbors. */
  const stops = [{ x: X0, go: L }, ...blocks.flatMap(b => [{ x: b.x0, go: b.go }, { x: b.x1, go: b.go }]), { x: X1, go: R }], edge = (x: number) => (blocks.find(b => x > b.x0 && x < b.x1) ?? stops.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) - 1e-6 ? b : a)).go;
  /** Something of its own size between two stops: it keeps its distance from the nearer one, and goes to the middle between them where that no longer fits. */
  const whole = (a: number, b: number, name: string): number => {
    const c = (a + b) / 2, on = blocks.find(k => c > k.x0 && c < k.x1); if (on) return on.go; if (!blocks.length && Math.abs(c - mid) < 3) return (L + R) / 2;
    const lowStop = stops.filter(k => k.x <= c).at(-1) ?? stops[0], highStop = stops.find(k => k.x > c) ?? stops.at(-1)!, free = [lowStop.x + lowStop.go, highStop.x + highStop.go], go = a - lowStop.x <= highStop.x - b ? lowStop.go : highStop.go; if (a < lowStop.x || b > highStop.x || a + go >= free[0] - 0.1 && b + go <= free[1] + 0.1) return go;
    if (free[1] - free[0] < b - a + 10) throw new Error(`There is no room left for ${name} on a wall of ${len(W + by)}. Move it first, or take it out.`); notes.push(`${name} did not fit at its old distance and is in the middle of the ${len(free[1] - free[0])} that are left there: look at it.`); return (free[0] + free[1]) / 2 - c;
  };
  const x = (v: number) => tidy(v + edge(v) - L), slide = (p: Surface['place'], go: number) => ({ ...p, x: tidy(p.x + u[0] * go), y: tidy(p.y + u[1] * go) }), moves = new Map<string, number>();
  const openings = s.openings.map(o => { const b = bounds([o.outline]), go = whole(b.x0, b.x1, o.name); for (const f of facesOf(job, id, o.id)) moves.set(f, go); return { ...o, outline: o.outline.map((p): Point => [tidy(p[0] + go - L), p[1]]) }; });
  for (const [i, o] of openings.entries()) for (const [k, q] of openings.slice(0, i).entries()) { const over = (a: Point[], b: Point[]) => { const [p, r] = [bounds([a]), bounds([b])]; return Math.min(p.x1, r.x1) - Math.max(p.x0, r.x0) > 0.1 && Math.min(p.y1, r.y1) - Math.max(p.y0, r.y0) > 0.1; }; if (over(o.outline, q.outline) && !over(s.openings[i].outline, s.openings[k].outline)) throw new Error(`On a wall of ${len(W + by)} ${q.name} and ${o.name} would run into each other. Move or change one of them first.`); }
  // The walls round the corners go along with the end they stand at.
  const end = (w: Surface) => { const c = onSurface(s, toRoom(w, [(spanX(w)[0] + spanX(w)[1]) / 2, 0]))[0]; return c < mid ? L : R; }; for (const w of others) { const go = end(w); moves.set(w.id, go); for (const o of w.openings) for (const f of facesOf(job, w.id, o.id)) moves.set(f, go); }
  const tops = new Map<string, Surface>(); for (const c of job.surfaces) if (c.type === 'countertop' && turnApart(c.place.turnDeg, s.place.turnDeg) < 1) { const q = onSurface(s, toRoom(c, [0, 0])), b = spanX(c); if (Math.abs(q[1]) > 60 || Math.abs(q[2]) > DEEP || q[0] + b[1] < X0 - EDGE || q[0] + b[0] > X1 + EDGE) continue; const from = edge(q[0] + b[0]); tops.set(c.id, { ...c, place: slide(c.place, from), outline: c.outline.map((p): Point => [tidy(p[0] + edge(q[0] + p[0]) - from), p[1]]) }); }
  // The floor of the room ends at the cabinets, so its corners there go along; not where the wall reaches a corner of the room.
  for (const w of job.surfaces) if (w.type === 'floor' && Math.abs(w.place.tiltDeg) < 1) {
    const q = w.outline.map(p => onSurface(s, toRoom(w, p))), all = q.map(p => p[0]), [a, b] = [least(all), most(all)], at = q.map(p => p[0] > X0 - EDGE && p[0] < X1 + EDGE && p[2] > -EDGE && p[2] < TOE && Math.abs(p[1] + box.at.z) < 300 + box.at.z); if (!at.some(Boolean) || q.every(p => p[2] < TOE)) continue;
    if (L && X0 - a < EDGE || R && b - X1 < EDGE || lo < a - NEAR || hi > b + NEAR) { notes.push(`${w.name} was left as it is, because the wall reaches its corner: give the room its new size too.`); continue; }
    const k = toRoom(w, [0, 0]), dirs = [toRoom(w, [1, 0]), toRoom(w, [0, 1])].map(e => u[0] * (e[0] - k[0]) + u[1] * (e[1] - k[1])), outline = w.outline.map((p, i): Point => { const go = at[i] ? edge(q[i][0]) : 0; return go ? [tidy(p[0] + dirs[0] * go), tidy(p[1] + dirs[1] * go)] : p; }); tops.set(w.id, { ...w, outline });
  }
  const surfaces = job.surfaces.map((w): Surface => w.id === id ? { ...s, place: slide(s.place, L), outline: s.outline.map((p): Point => [x(p[0]), p[1]]), openings } : tops.get(w.id) ?? (moves.has(w.id) && moves.get(w.id) ? { ...w, place: slide(w.place, moves.get(w.id)!) } : w));
  const mine = new Map(here.map(h => [h.t.id, h])), gone: string[] = [], things = job.things.flatMap((t): Thing[] => {
    const h = mine.get(t.id); let go = 0, more = 0;
    if (h) { if (LONG.has(t.kind) && h.along && (h.x1 - h.x0 > 300 || t.kind !== 'box')) { go = edge(h.x0); more = edge(h.x1) - go; } else go = whole(h.x0, h.x1, t.name); }
    else { const w = others.find(w => atWall(job, w, []).some(o => o.t.id === t.id)); if (!w) return [t]; go = end(w); }
    if (!go && !more) return [t]; if (t.size[0] + more < 75) { gone.push(t.name); return []; }
    return [{ ...t, at: { ...t.at, x: tidy(t.at.x + u[0] * go), y: tidy(t.at.y + u[1] * go) }, size: [tidy(t.size[0] + more), t.size[1], t.size[2]] }];
  });
  if (gone.length) notes.push(`No room is left for ${[...new Set(gone)].join(', ')}: no longer drawn.`);
  const layers = job.layers.map((l): Layer => {
    if (l.surface !== id) return l;
    if (isDrawing(l)) { const c = l.center[0], go = Math.abs(c - mid) < 3 ? null : whole(c, c, l.name); return go === null ? l : { ...l, center: [tidy(c + go - L), l.center[1]] }; }
    const region = 'region' in l && l.region ? { region: l.region.map((p): Point => [x(p[0]), p[1]]) } : {}; return l.type === 'field' ? { ...l, ...region, origin: [tidy(l.origin[0] + startMoves(job, s, l, L, R)) - L, l.origin[1]] } : { ...l, ...region } as Layer;
  });
  const kept = blocks.filter(b => b.middle).map(b => b.name), at = blocks.filter(b => !b.middle).map(b => `${b.name} keeps its distance from the ${b.go === L && (b.x0 + b.x1) / 2 < mid ? 'left' : 'right'} end`); if (kept.length || at.length) notes.push([...kept.length ? [`${kept.join(' and ')} ${kept.length > 1 ? 'are' : 'is'} in the middle of the wall again`] : [], ...at].join('; ') + (here.some(h => LONG.has(h.t.kind) && h.along) ? '. Cabinets and counter reach the ends.' : '.'));
  return { ...job, surfaces, things, layers };
}
/** How far the start of the tile goes along (mm): tile that was even at both ends stays even, and not with slivers there. */
function startMoves(job: Job, s: Surface, l: FieldLayer, L: number, R: number): number {
  const by = (L + R) / 2; if (l.region) return by; const r = repeatOf(job, l); if (!r) return by; const b = bounds([s.outline]); if (!r.even[0]) return by;
  const now = (g: number, more: [number, number]) => { const box = { ...b, x0: b.x0 + more[0], x1: b.x1 + more[1] }, rep = repeatOf(job, { ...l, origin: [l.origin[0] + g, l.origin[1]] })!; return [cutAt(rep, box, 'left'), cutAt(rep, box, 'right')]; };
  const [a, z] = now(0, [0, 0]); if (Math.abs(a - z) > 2) return 0;
  const one = Math.min(...now(by, [L, R])), half = by + r.step[0] / 2, other = Math.min(...now(half, [L, R])); return one < r.tile[0] / 3 && other > one ? half : by;
}

function higher(job: Job, box: SpaceSize, high: number, notes: string[]): Job {
  const len = (n: number) => formatLength(n, job.units), H = box.height, by = high - H, walls = job.surfaces.filter(s => box.surfaces.includes(s.id)), z = box.at.z, drop = new Set<string>(), surfaces = new Map<string, Surface>(), layers = new Map<string, Layer>();
  for (const s of walls) {
    const h = high + z - s.place.z, was = H + z - s.place.z, y = (v: number) => Math.abs(v - was) < NEAR ? tidy(h) : v > was ? Math.max(v, tidy(h)) : Math.min(v, tidy(h)), all = s.outline.map((p): Point => [p[0], y(p[1])]);
    // A higher part that the rest has reached leaves no corners behind. What was settled for a side stays with it.
    const keep = all.map((_, i) => i).filter(i => { const a = all[(i + all.length - 1) % all.length], p = all[i], b = all[(i + 1) % all.length]; return Math.hypot(p[0] - b[0], p[1] - b[1]) > 0.1 && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.5 * Math.hypot(b[0] - a[0], b[1] - a[1]); });
    const outline = keep.map(i => all[i]), openings = s.openings.flatMap(o => {
      const b = bounds([o.outline]); if (by > 0) { if (['window', 'door'].includes(o.type) && Math.abs(b.y1 - was) < NEAR) notes.push(`${o.name} ended with the tile at ${len(was)}. If it goes on higher, give it its whole height with put_in_wall.`); return [o]; }
      const cut = intersect([poly(o.outline)], [poly(outline)]).map(p => p.outer).sort((p, q) => ringArea(q) - ringArea(p))[0], left = cut ? ringArea(cut) : 0; if (left > ringArea(o.outline) - 2) return [o];
      if (left < 2 && !facesOf(job, s.id, o.id).length) { drop.add(o.id); notes.push(`${o.name} is above the tile now, so it is no longer cut out of it.`); return []; }
      if (o.type !== 'window' || facesOf(job, s.id, o.id).length) throw new Error(`${o.name} goes up to ${len(b.y1)} over the counter and would stick out of tile ${len(high)} high. Move it lower first, or take it out.`);
      notes.push(`${o.name} goes on above the tile now: only its lower part is cut out.`); return [{ ...o, outline: cut!.map(([a, c]): Point => [[b.x0, b.x1].find(v => Math.abs(v - a) < 0.01) ?? tidy(a), [b.y0, b.y1, h].find(v => Math.abs(v - c) < 0.01) ?? tidy(c)]) }];
    });
    surfaces.set(s.id, { ...s, outline, openings, edges: s.edges.flatMap(e => e.opening !== null ? drop.has(e.opening) ? [] : [e] : keep.includes(e.side) ? [{ ...e, side: keep.indexOf(e.side) }] : []) });
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: l.region.map((p): Point => [p[0], y(p[1])]) } as Layer);
  }
  if (box.splash!.raised !== null) notes.push(high > box.splash!.raised + NEAR ? 'The tile behind the range goes just as high now, in one line.' : `Behind the range the tile still goes up to ${len(box.splash!.raised)} over the counter.`);
  const hung = new Map(walls.flatMap(s => atWall(job, s, walls.filter(w => w !== s)).filter(h => h.along && h.t.kind === 'wall-cabinets').map(h => [h.t.id, h.foot + s.place.z - z] as const))), things = job.things.map(t => {
    const foot = hung.get(t.id); if (foot === undefined || Math.abs(foot - H) > EDGE) return t; const top = foot + z + by + t.size[2]; return high >= HUNG[0] - 1 && high <= HUNG[1] + 1 && top <= (job.room?.ceiling ?? Infinity) + 1 ? { ...t, at: { ...t.at, z: tidy(t.at.z + by) } } : t;
  });
  const went = things.filter((t, i) => t !== job.things[i]), over = things.filter(t => { const f = hung.get(t.id); return f !== undefined && !went.includes(t) && f < high - EDGE; }), bare = things.filter(t => { const f = hung.get(t.id); return f !== undefined && !went.includes(t) && f > high + EDGE && Math.abs(f - H) <= EDGE; }), names = (t: Thing[]) => [...new Set(t.map(x => x.name))].join(', ');
  if (went.length) notes.push(`${names(went)} went along and hang at ${len(high)} over the counter.`);
  if (over.length) notes.push(`${names(over)} hang in front of the tile now, from ${len(least(over.map(t => hung.get(t.id)!)))} over the counter. Ask whether the cabinets stay; tile is counted behind them. edit_job takes them out: ${over.map(t => `{"at": "things/${t.id}", "remove": true}`).join(', ')}.`);
  if (bare.length) notes.push(`Between the tile and ${names(bare)} ${len(least(bare.map(t => hung.get(t.id)!)) - high)} of bare wall show now.`);
  return { ...job, things, surfaces: job.surfaces.map(s => surfaces.get(s.id) ?? s), layers: job.layers.map(l => layers.get(l.id) ?? l) };
}

/** Heights of a flat, sloped floor over the plan. */
type Plane = (x: number, y: number) => number;
const planeThrough = (s: Surface): Plane => { const o = toRoom(s, [0, 0]), n = facesOut(s); return (x, y) => o[2] - (n[0] * (x - o[0]) + n[1] * (y - o[1])) / n[2]; };

/** A pan of four slopes, made again round its drain for the new floor: the edge stays level and as high as it was, the least fall stays, and a drain that was in the middle stays there. */
function pan(was: Surface[], now: Surface[], side: BoxSide, shift: Vec3): Map<string, Surface> | null {
  const drain = was.find(s => s.type === 'other' && Math.abs(s.place.tiltDeg) < 0.01 && s.outline.length === 4 && s.openings.some(o => o.type === 'drain')); if (!drain || side === 'top') return null;
  const d = ring(drain), at = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < NEAR, slopes = was.filter(s => s.type === 'floor' && ring(s).filter(p => d.some(q => at(p, q))).length === 2);
  if (slopes.length !== 4) return null;
  const outer = slopes.flatMap(s => ring(s).filter(p => !d.some(q => at(p, q)))), edge = outer[0][2], axis = OUT[side][0], by = shift[axis];
  const box = (p: Vec3[]) => [[least(p.map(q => q[0])), most(p.map(q => q[0]))], [least(p.map(q => q[1])), most(p.map(q => q[1]))]], [o, h] = [box(outer), box(d)];
  if (outer.some(p => Math.abs(p[2] - edge) > NEAR || [0, 1].some(i => o[i].every(v => Math.abs(p[i] - v) > NEAR))) || slopes.some(s => !d.some(q => at(q, toRoom(s, [0, 0]))))) throw new Error('The slopes of this floor were changed by hand, so they cannot be made again for another size.');
  const far = OUT[side][1] > 0 ? 1 : 0, next = o.map(v => [...v]); next[axis][far] += by;
  const middle = Math.abs((o[axis][0] + o[axis][1] - h[axis][0] - h[axis][1]) / 2) < 5, go = middle ? by / 2 : 0, hole = h.map((v, i) => i === axis ? v.map(n => n + go) : v), run = (b: number[][], q: number[][]) => [q[0][0] - b[0][0], b[0][1] - q[0][1], q[1][0] - b[1][0], b[1][1] - q[1][1]];
  const runs = run(next, hole); if (runs.some(r => r < 25)) throw new Error('The drain would no longer be inside the floor. Move the drain first.');
  const drop = (edge - d[0][2]) / most(run(o, h)) * most(runs), out = new Map<string, Surface>();
  out.set(drain.id, { ...drain, place: { ...drain.place, x: tidy(drain.place.x + (axis === 0 ? go : 0)), y: tidy(drain.place.y + (axis === 1 ? go : 0)), z: tidy(edge - drop) } });
  for (const s of slopes) {
    const a = s.place.turnDeg * Math.PI / 180, along = [Math.cos(a), Math.sin(a)], away = [-Math.sin(a), Math.cos(a)], length = runs[away[0] < -0.5 ? 0 : away[0] > 0.5 ? 1 : away[1] < -0.5 ? 2 : 3], tilt = Math.atan(drop / length);
    const to = (p: Vec3) => d.some(q => at(p, q)) ? [0, 1].map(i => p[i] + (i === axis ? go : 0)) : [0, 1].map(i => i === axis && Math.abs(p[i] - o[i][far]) < NEAR ? p[i] + by : p[i]), [x, y] = to(toRoom(s, [0, 0]));
    const outline = ring(s).map((p): Point => { const [px, py] = to(p); return [tidy((px - x) * along[0] + (py - y) * along[1]), tidy(((px - x) * away[0] + (py - y) * away[1]) / Math.cos(tilt))]; });
    out.set(s.id, { ...now.find(n => n.id === s.id)!, outline, place: { ...s.place, x: tidy(x), y: tidy(y), z: tidy(edge - drop), tiltDeg: tilt * 180 / Math.PI } });
  }
  return out;
}

/** Moves one side of the space, seen square to the axes. */
function moved(job: Job, box: SpaceSize, side: BoxSide, by: number, notes: string[]): Job {
  if (Math.abs(by) < 0.01) return job;
  const [axis, sign] = OUT[side], shift: Vec3 = [0, 0, 0], mine = new Set(box.surfaces), before = job.surfaces.filter(s => mine.has(s.id)), plane = planeOf(box, side); shift[axis] = by * sign;
  const slopes = pan(before, job.surfaces, side, shift), single = !slopes && side !== 'top' ? before.filter(s => s.type === 'floor' && s.place.tiltDeg > 0.05) : [];
  let next = pull(job, box, side, by);
  if (slopes) next = { ...next, surfaces: next.surfaces.map(s => { const made = slopes.get(s.id); return made ? { ...made, openings: s.id === made.id ? made.openings : s.openings } : s; }) };
  for (const f of single) {
    // One slope: the floor stays as high at the entrance as it was, and walls and curb end where the floor now is.
    const now = next.surfaces.find(s => s.id === f.id)!, old = planeThrough(f), pts = ring(f), entry = least(pts.map(p => p[1])), foot = pts.flatMap((p, i) => Math.abs(p[1] - entry) < NEAR ? [{ p, went: Math.hypot(now.outline[i][0] - f.outline[i][0], now.outline[i][1] - f.outline[i][1]) > 0.01 ? 1 : 0 }] : []), c = most(foot.map(x => x.p[2])) - most(foot.map(({ p, went }) => old(p[0] + shift[0] * went, p[1] + shift[1] * went))), fresh: Plane = (x, y) => old(x, y) + c;
    next = { ...next, surfaces: next.surfaces.map(s => {
      if (s.id === f.id) {
        // The stretch goes along the slope, which is a hair longer than what it covers of the plan.
        const more = 1 / Math.cos(f.place.tiltDeg * Math.PI / 180) ** 2, along = (now: Point, then: Point | undefined): Point => then ? [now[0], tidy(then[1] + (now[1] - then[1]) * more)] : now;
        return { ...s, outline: s.outline.map((p, i) => along(p, f.outline[i])), openings: s.openings.map((o, k) => ({ ...o, outline: o.outline.map((p, i) => along(p, f.openings[k]?.outline[i])) })), place: { ...s.place, z: tidy(s.place.z + c) } };
      }
      const was = before.find(x => x.id === s.id); if (!was || !upright(was)) return s;
      return { ...s, outline: s.outline.map((p, i): Point => { const q = toRoom(was, was.outline[i]); if (Math.abs(q[2] - old(q[0], q[1])) > 1) return p; const r = toRoom(s, p); return [p[0], tidy(p[1] + fresh(r[0], r[1]) - r[2])]; }) };
    }) };
  }
  if (side === 'top') return next;
  // The floor and the walls of the room it stands in end at it, or at the far face of its side wall.
  const other = axis === 0 ? 1 : 0, span = other === 0 ? [box.at.x, box.at.x + box.width] : [box.at.y - box.depth - box.curb, box.at.y], outer = side === 'front' ? box.curb : 0;
  const ends = (p: Vec3) => { const out = (p[axis] - plane) * sign; return out > outer - NEAR && out < outer + WALL && p[other] > span[0] - WALL && p[other] < span[1] + WALL; };
  next = { ...next, surfaces: next.surfaces.map(s => {
    if (mine.has(s.id) || s !== job.surfaces.find(x => x.id === s.id) || !['floor', 'wall'].includes(s.type)) return s;
    const pts = ring(s), rim = (p: Vec3) => Math.abs((sign > 0 ? most(pts.map(q => q[axis])) : least(pts.map(q => q[axis]))) - p[axis]) < NEAR, go = pts.map(p => ends(p) && !rim(p)); if (!go.some(Boolean)) return s;
    const [o, u, v] = [toRoom(s, [0, 0]), toRoom(s, [1, 0]), toRoom(s, [0, 1])], du = (u[axis] - o[axis]) * shift[axis], dv = (v[axis] - o[axis]) * shift[axis];
    return { ...s, outline: s.outline.map((p, i): Point => go[i] ? [tidy(p[0] + du), tidy(p[1] + dv)] : p) };
  }) };
  // What stands farther out in the room has nothing to do with this side.
  const reach = (t: Job['things'][number]) => { const back = backOf(t); return least([0, t.size[0]].flatMap(x => [0, t.size[1]].map(y => (toRoom(back, [x, 0], y)[axis] - plane) * sign))); };
  next = { ...next, things: next.things.map((t, i) => t !== job.things[i] && reach(job.things[i]) > outer + 80 ? job.things[i] : t) };
  const doors = doorwaysKept(job, next), own = doors.lost.find(x => mine.has(x.floor.id)); if (own) throw new Error(`At that size ${own.door} no longer fits on its side of ${own.floor.name}. Move or change that doorway first, or move the other side of the space.`);
  notes.push(...doors.lost.map(x => `${x.door} no longer fits where it was on its side of ${x.floor.name}: give the doorway its place again.`));
  if (box.curb || !isRoom(before)) return doors.job;
  const kept = roomKept(job, doors.job, box, side, by); notes.push(...kept.notes); return kept.job;
}

/** A drawing or picture that hung in the middle of a wall hangs there again. */
function centered(before: Job, after: Job, notes: string[]): Layer[] {
  return after.layers.map(l => {
    if (!isDrawing(l)) return l;
    const [was, now] = [before, after].map(j => j.surfaces.find(s => s.id === l.surface)!), span = (s: Surface, i: 0 | 1) => { const v = s.outline.map(p => p[i]); return (most(v) + least(v)) / 2; };
    const center = l.center.map((c, i) => Math.abs(c - span(was, i as 0)) < 3 ? tidy(c + span(now, i as 0) - span(was, i as 0)) : c) as Point; if (center.every((c, i) => Math.abs(c - l.center[i]) < 0.01)) return l;
    notes.push(`${l.name} was in the middle of ${now.name} and is there again.`); return { ...l, center };
  });
}

export type Resized = { job: Job; space: SpaceSize; notes: string[]; /** Surfaces whose tile now has other cuts. */ changed: string[] };
/** The job with a space at another size, in all of its designs. Throws, with what to do about it, when something in it would no longer fit. */
export function resizeSpace(job: Job, id: string, want: NewSize): Resized {
  const was = spaceAt(job, id); if (typeof was === 'string') throw new Error(was);
  const len = (mm: number) => formatLength(mm, job.units), out = { ...want };
  if (want.depthWithCurb !== undefined) { if (want.depth !== undefined) throw new Error('Give the depth inside, or the one with the curb, not both.'); if (!was.curb) throw new Error(`${was.name} has no curb in front, so give its depth inside.`); out.depth = want.depthWithCurb - was.curb; }
  for (const k of ['width', 'depth', 'height'] as const) if (out[k] !== undefined) {
    if (k === 'depth' && was.splash) throw new Error(`${was.name} has no depth: give its width along the counter and its height over it.${was.splash.others.length ? ` The wall round the corner has a width of its own: ${was.splash.others.map(o => `“${o.id}”`).join(', ')} as the space.` : ''}`);
    if (k === 'height' && !was.can.includes(k) && onlyBase(job, job.surfaces.filter(s => was.surfaces.includes(s.id)))) throw new Error(`The walls of ${was.name} are drawn only as high as their tile base. Its height is set with wall_base.`);
    if (!was.can.includes(k)) throw new Error(k === 'height' ? `The walls of ${was.name} do not all end at one height, so it has no single height.` : `${was.name} has no ${k} that can be set.`);
    if (!(out[k]! > (was.splash && k === 'height' ? 40 : 100))) throw new Error(`A ${k} of ${len(out[k]!)} is too small. Check the number and its unit.`);
  }
  const notes: string[] = [], scan = job.scans?.find(s => s.surfaces.some(x => was.surfaces.includes(x)));
  if (scan && want.moves) throw new Error(`${was.name} came from a video. There the right side, the front and the top move, so leave out which side does.`);
  const one = (start: Job, note: string[]): Job => {
    if (was.splash) { const now = splashAt(start, was.splash.of)!, made = resizedSplash(start, now, out, want.moves?.width ?? now.splash!.moves); note.push(...made.notes); return made.job; }
    if (scan) return (['width', 'depth', 'height'] as const).reduce((j, k) => out[k] === undefined ? j : doorwaysKept(j, tape(j, scan.id, k, out[k]!)).job, start);
    // A bench that cuts the slopes comes out and goes in again, as long as its wall now is.
    const whole = grouped(start.surfaces).find(g => g.items.some(x => x.item.id === was.surfaces[0])), benches = whole && typeof sized(whole.title, whole.items.map(x => x.item)) === 'string' ? benchesIn(start).filter(b => whole.items.some(x => x.item.id === b.wall.id)) : [], bare = benches.length ? unbenched(start, whole!.items.map(x => x.item.id)) : null;
    if (bare) {
      let next = one(bare, note); for (const b of benches) try { const made = benchBack(addBench(next, b.wall.id, { depth: b.depth, up: b.up }), start); next = made.job; note.push(...made.notes.filter(n => /drain/i.test(n))); } catch (e) { throw new Error(`${b.name}: ${(e as Error).message}`); }
      const at = new Map(start.surfaces.map((s, i) => [s.id, i])); return { ...next, surfaces: [...next.surfaces].sort((p, q) => (at.get(p.id) ?? 1e9) - (at.get(q.id) ?? 1e9)) };
    }
    const own = spaceAt(start, was.surfaces[0]); if (typeof own === 'string') throw new Error(own);
    let next = spin(start, -own.turnDeg);
    for (const [k, side] of [['width', want.moves?.width ?? 'right'], ['depth', want.moves?.depth ?? 'front'], ['height', 'top']] as const) {
      if (out[k] === undefined) continue;
      const now = spaceAt(next, was.surfaces[0]); if (typeof now === 'string') throw new Error(now);
      next = moved(next, now, side, out[k]! - now[k], note);
    }
    next = spin(next, own.turnDeg);
    const untouched = new Map(start.surfaces.map(s => [s.id, s])), same = (a: Surface, b: Surface) => JSON.stringify([a.outline, a.openings]) === JSON.stringify([b.outline, b.openings]) && (['x', 'y', 'z', 'turnDeg', 'tiltDeg'] as const).every(k => Math.abs(a.place[k] - b.place[k]) < 0.005);
    next = { ...next, surfaces: next.surfaces.map(s => { const old = untouched.get(s.id)!; return same(old, s) ? old : s; }), things: next.things.map((t, i) => (['x', 'y', 'z'] as const).every(k => Math.abs(t.at[k] - start.things[i].at[k]) < 0.005) && t.size[0] === start.things[i].size[0] ? start.things[i] : t) };
    const bad = next.surfaces.flatMap(s => { const old = untouched.get(s.id)!, had = new Set(surfaceProblems(old)); return s === old ? [] : [...surfaceProblems(s).filter(p => !had.has(p)), ...crossesItself(s.outline) ? ['its outline would cross itself'] : []].map(p => `${s.name}: ${p}`); });
    if (bad.length) throw new Error(`At that size something no longer fits. ${bad.join(' ')} Move or change that first, or move the other side of the space.`);
    next = { ...next, layers: centered(start, next, note) };
    const had = new Set(misfits(start).map(m => m.layer.id)); if (misfits(next).some(m => !had.has(m.layer.id))) { const art = refitted(next); next = art.job; note.push(...art.notes); }
    const cut = next.surfaces.filter((s, i) => JSON.stringify([s.outline, s.openings]) !== JSON.stringify([start.surfaces[i].outline, start.surfaces[i].openings])).map(s => s.id), color = repaint(start, next, cut, null, true); note.push(...color.said); next = color.job;
    return next;
  };
  const old: string[] = [], first = job.surfaces.find(s => s.id === was.surfaces[0])!.id, next = designJob(job, j => one(j, j === job ? notes : []), j => j.surfaces.some(s => s.id === first), (name, why) => { const letter = name.split('.')[0]; old.push(`NOT IN EVERY DESIGN: ${name} could not take this size and still has the old one. ${why} Open it with choices {"open": "${letter}"}, put that right and give the same size there.`); }), space = spaceAt(next, was.surfaces[0]) as SpaceSize;
  // Corners go where a higher part of a backsplash is reached, so there the sides have other numbers.
  const pair = was.splash ? (m: ReturnType<typeof meetings>[number]) => [m.one.surface.id, m.other.surface.id].sort().join('|') : pairOf, now = new Set(meetings(next).map(pair)), apart = [...new Set(meetings(job).filter(m => !now.has(pair(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))];
  const changed = job.surfaces.filter((s, i) => JSON.stringify(s.outline) !== JSON.stringify(next.surfaces[i].outline)).map(s => s.id), side = new Set(changed), stay = job.things.filter((t, i) => t === next.things[i] && HANGS.has(t.kind) && job.surfaces.some(s => side.has(s.id) && s.openings.some(o => o.id === `for-${t.id}`.slice(0, 64)))).map(t => t.name);
  if (changed.length) notes.push(
    ...apart.length ? [`These no longer touch, look at them in the drawing: ${apart.join('; ')}.`] : [],
    ...stay.length ? [`${stay.join(', ')} stayed where ${stay.length > 1 ? 'they were' : 'it was'}. See if ${stay.length > 1 ? 'they still suit' : 'it still suits'} the new size.`] : [],
    ...job.things.some(t => ['tub', 'glass-door', 'glass-slider'].includes(t.kind)) || job.parts.some(p => p.count > 0 && ['shower-door', 'tub'].includes(p.fixture?.slot ?? '')) ? ['A ready door or a tub was chosen for the size before: check that it still fits.'] : [],
    ...job.glass?.length ? ['The sheet for the glass shop follows the drawing, but sizes typed or taped on it do not: check them.'] : [],
    ...job.site.sizes.some(m => side.has(m.surface) && m.measured !== null) ? ['Sizes were measured on site for some of these surfaces. Measure those again.'] : [],
    ...job.build ? ['The build-up was made for the size before: do it again, so that tray, boards and membrane fit.'] : []);
  return { job: next, space, notes: [...old, ...notes], changed };
}
