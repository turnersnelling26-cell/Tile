// Draws a curb the way it is bought, and the shower as high over the floor of the room as its tray or mortar bed makes it. The form of a shower starts with a curb
// of our own size, and with floor and room at one level: then the tile on the curb, on the walls beside it and at its foot is cut wrong. Works from the drawing as it is,
// so it can be pressed again after another tray, curb or mat was chosen.
import { floorBuild, bases, type Base } from '../core/base.ts';
import { workGroups, type Work } from '../core/amounts.ts';
import { type Point, type Ring } from '../core/geometry.ts';
import type { Job, Layer, Surface } from '../core/job.ts';
import { insideOf, moveOpening } from '../core/openings.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { backOf } from '../core/things.ts';
import { tidy } from '../core/units.ts';
import { follow, pairOf } from './refit.ts';
import { meetings } from '../core/sides.ts';

/** mm: points this near a line are on it, and sizes this near each other are the same. */
const NEAR = 2, SAME = 0.3;
/** mm: how far past the ends of the curb walls and floors still end in line with it: about the thickness of a wall. */
const PAST = 200;
/** mm: a pane whose foot is this near the top of the curb stands on it, on its tile. */
const FOOT = 80;

export type CurbFit = {
  name: string;
  /** Across, and its top over the shower floor at the entrance and over the face the floor of the room is tiled on (mm): as drawn, and as bought. */
  wide: [number, number]; inside: [number, number]; outside: [number, number];
  /** How much higher than drawn the shower comes to stand over the room (mm). */ lift: number;
  /** What lies on the subfloor outside, under the tile (mm); null when no floor is drawn there. */ floor: number | null;
  /** The drawing has these sizes already. */ done: boolean;
  /** Why the app cannot redraw it; empty when it can. */ hindered: string;
};
type Frame = { top: Surface; out: Surface | null; /** Level, from the shower to the room. */ n: Vec3; /** Along the curb. */ t: Vec3; /** Where its two long edges lie along `n`, and its ends along `t`. */ q: [number, number]; ends: [number, number]; z: [number, number] };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ring = (s: Surface, r: Ring = s.outline) => r.map(p => toRoom(s, p)), isFlat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
const mean = (p: Vec3[]): Vec3 => [0, 1, 2].map(i => p.reduce((sum, x) => sum + x[i], 0) / p.length) as Vec3;

/** Where the curb of a shower lies. A string says why it is not one the app can redraw. */
function frameOf(w: Work): Frame | string {
  const curb = w.groups.get('curb') ?? [], tops = curb.filter(isFlat), pan = w.groups.get('pan') ?? [];
  if (tops.length !== 1) return 'There is more than one curb, or it goes round a corner.';
  const [top] = tops, p = ring(top); if (p.length !== 4) return 'The top of the curb is not a rectangle.';
  const long = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) > Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) ? 0 : 1, [a, b, c, d] = [p[long], p[long + 1], p[(long + 2) % 4], p[(long + 3) % 4]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, 0], from = mean([a, b]), to = mean([c, d]), side: Vec3 = [-t[1], t[0], 0], middle = mean(pan.flatMap(s => ring(s))), away = dot(side, mean(p)) > dot(side, middle), n: Vec3 = away ? side : [t[1], -t[0], 0];
  const [near, far] = dot(n, from) < dot(n, to) ? [[a, b], [c, d]] : [[c, d], [a, b]];
  if ([near, far].some(e => Math.abs(dot(n, e[0]) - dot(n, e[1])) > NEAR || Math.abs(e[0][2] - e[1][2]) > NEAR)) return 'The two edges of the curb do not run side by side.';
  const q: [number, number] = [dot(n, near[0]), dot(n, far[0])], along = p.map(x => dot(t, x));
  const out = curb.find(s => !isFlat(s) && ring(s).every(x => Math.abs(dot(n, x) - q[1]) < NEAR)) ?? null;
  return { top, out, n, t, q, ends: [Math.min(...along), Math.max(...along)], z: [near[0][2], far[0][2]] };
}

/** What a ready curb changes in the drawing of this shower. Null without one whose place over the subfloor is known: Schluter's stands on the subfloor beside the tray
 *  (handbook, page 34); where others stand was not read. */
export function curbFit(job: Job, w: Work = workGroups(job)): CurbFit | null {
  const all = bases(job, w), b = all.find(x => x.curb?.bought); if (!b || all.length !== 1) return null;
  const f = frameOf(w), plan = sizes(b, w, typeof f === 'string' ? null : f); if (!plan) return null;
  return { ...plan, hindered: typeof f === 'string' ? f : held(w, f) };
}
function sizes(b: Base, w: Work, f: Frame | null): Omit<CurbFit, 'hindered'> | null {
  const { curb, high, parts } = b; if (!curb?.bought || high === null || !parts.curb?.product?.startsWith('schluter')) return null;
  const floor = floorBuild(w), wide: [number, number] = [curb.wide, curb.bought.wide], inside: [number, number] = [curb.inside, curb.bought.high - high];
  // The top falls into the shower, so its outer edge is higher.
  const slope = f ? (f.z[1] - f.z[0]) / (f.q[1] - f.q[0]) : 0, now = curb.outside ?? curb.inside, outside: [number, number] = [now, curb.bought.high - (floor ?? 0) + slope * curb.bought.wide], lift = outside[1] - now - (inside[1] - inside[0]) - slope * (wide[1] - wide[0]);
  return { name: parts.curb.name, wide, inside, outside, lift, floor, done: [wide, inside, outside].every(([x, y]) => Math.abs(x - y) < SAME) };
}

/** The surfaces that go up with the shower: its floor, curb, walls, and what is built on or into them. */
function showerOf(w: Work): Set<Surface> {
  const pan = w.groups.get('pan') ?? [], mine = new Set([...pan, ...w.groups.get('curb') ?? []]), first = new Set(mine), outer = (s: Surface) => s.type === 'floor' && !mine.has(s), grounded = new Set(w.all.flatMap(m => outer(m.one.surface) ? [m.other.surface] : outer(m.other.surface) ? [m.one.surface] : []));
  for (let more = true; more;) {
    more = false;
    for (const m of w.all) for (const [x, y] of [[m.one.surface, m.other.surface], [m.other.surface, m.one.surface]]) if (mine.has(x) && !mine.has(y) && !outer(y) && (first.has(x) && y.type === 'wall' || !grounded.has(y) && (y.wet || y.type === 'other'))) { mine.add(y); more = true; }
  }
  return mine;
}
/** A wall that stands on both floors would have to be lifted in one part only. */
function held(w: Work, f: Frame): string {
  const mine = showerOf(w), curb = new Set(w.groups.get('curb')), both = new Set(w.all.flatMap(m => m.corner === 'flat' ? [] : [[m.one, m.other], [m.other, m.one]].flatMap(([x, y]) => mine.has(x.surface) && !curb.has(x.surface) && !mine.has(y.surface) && y.surface.type === 'floor' && y.surface !== f.top ? [x.surface.name] : [])));
  return both.size ? `${[...both].join(' and ')} ${both.size > 1 ? 'stand' : 'stands'} on the floor of the shower and on that of the room. Divide it where the curb ends first.` : '';
}

/** The job with the curb drawn as it is bought and the shower lifted to the height of its base. Walls end as high over the floor of the room as before, windows stay where they are,
 *  and tile keeps its place on the walls. Says what no longer touches. Throws when it cannot be done. */
export function drawCurb(job: Job): { job: Job; notes: string[] } {
  const w = workGroups(job), fit = curbFit(job, w), f = frameOf(w);
  if (!fit) throw new Error('There is no shower with one ready Schluter curb on the buying list. Build up behind the tile first.');
  if (typeof f === 'string' || fit.hindered) throw new Error(`The curb cannot be redrawn by itself. ${fit.hindered || f as string}`);
  if (fit.done) return { job, notes: [] };
  const mine = showerOf(w), { n, t, q, ends, z, top, out } = f, by = fit.wide[1] - fit.wide[0], raise = fit.inside[1] - fit.inside[0], slope = (z[1] - z[0]) / (q[1] - q[0]), { lift } = fit, over: Vec3 = [n[0] * by, n[1] * by, 0], add = (a: Vec3, z: number): Vec3 => [a[0], a[1], a[2] + z], none: Vec3 = [0, 0, 0];
  const inLine = (p: Vec3) => { const x = dot(t, p); return Math.abs(dot(n, p) - q[1]) < NEAR && x > ends[0] - PAST && x < ends[1] + PAST; }, on = (p: Vec3, i: 0 | 1) => { const x = dot(t, p); return Math.abs(dot(n, p) - q[i]) < NEAR && Math.abs(p[2] - z[i]) < NEAR && x > ends[0] - NEAR && x < ends[1] + NEAR; };
  /** The upper end of a wall stays, unless something is built on it. */
  const capped = new Set(w.all.filter(m => m.corner !== 'flat').flatMap(m => [[m.one, m.other], [m.other, m.one]].flatMap(([x, y]) => isFlat(y.surface) && !x.opening ? [x.surface] : [])));
  const headOf = (s: Surface) => s.type === 'wall' && !isFlat(s) ? Math.max(...ring(s).map(p => p[2])) : Infinity, ceiling = new Map([...mine].map(s => { const head = headOf(s), built = capped.has(s) && w.all.some(m => [[m.one, m.other], [m.other, m.one]].some(([x, y]) => x.surface === s && !x.opening && isFlat(y.surface) && [x.a, x.b].every(p => Math.abs(toRoom(s, p)[2] - head) < NEAR))); return [s, built ? Infinity : head]; }));
  const foot = out && Math.min(...ring(out).map(p => p[2])), shift = (s: Surface, p: Vec3): Vec3 => {
    const across = inLine(p) ? over : none; if (!mine.has(s)) return across;
    if (on(p, 0)) return add(across, lift + raise);
    if (on(p, 1)) return add(across, lift + raise + slope * by);
    if (s === out && Math.abs(p[2] - foot!) < NEAR) return across;
    return add(across, p[2] > ceiling.get(s)! - NEAR ? 0 : lift);
  };
  const layers = new Map<string, Layer>(), surfaces = job.surfaces.map((s): Surface => {
    const p = ring(s), to = p.map(x => shift(s, x)), o = toRoom(s, [0, 0]), faces = toRoom(s, [0, 0], 1).map((v, i) => v - o[i]) as Vec3;
    if (to.every(d => d.every(v => Math.abs(v) < 0.001))) return s;
    // A face along the front of the curb moves as a whole, or stays; what is left over changes its outline.
    const front = Math.abs(dot(faces, n)) > 0.99, whole: Vec3 = add(front && to.every(d => d === to[0] || Math.hypot(d[0], d[1]) > 0) && p.every(inLine) ? over : none, s === top ? lift + raise : s === out || !mine.has(s) ? 0 : lift);
    const axis = (e: Point): Vec3 => toRoom(s, e).map((v, i) => v - o[i]) as Vec3, u = axis([1, 0]), v = axis([0, 1]), outline = s.outline.map((c, i): Point => { const d = to[i].map((x, k) => x - whole[k]) as Vec3; return [tidy(c[0] + dot(d, u)), tidy(c[1] + dot(d, v))]; });
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: follow(l.region, s.outline, outline) } as Layer);
    return { ...s, outline, place: { ...s.place, x: tidy(s.place.x + whole[0]), y: tidy(s.place.y + whole[1]), z: tidy(s.place.z + whole[2]) } };
  });
  // What hangs or stands in the shower goes up with it; glass on the curb goes with its top.
  const deep = [...mine].filter(s => isFlat(s) && s.type === 'floor').flatMap(s => ring(s)), box = { n0: Math.min(...deep.map(p => dot(n, p))), n1: q[1], t0: Math.min(ends[0], ...deep.map(p => dot(t, p))), t1: Math.max(ends[1], ...deep.map(p => dot(t, p))) };
  const things = job.things.map(x => {
    const c = toRoom(backOf(x), [x.size[0] / 2, x.size[2] / 2], x.size[1] / 2), [a, b] = [dot(n, c), dot(t, c)]; if (a < box.n0 - NEAR || a > box.n1 + NEAR || b < box.t0 - NEAR || b > box.t1 + NEAR || x.kind === 'door') return x;
    const curbed = a > q[0] - NEAR && Math.abs(x.at.z - z[0]) < FOOT; return { ...x, at: { ...x.at, z: tidy(x.at.z + lift + (curbed ? raise : 0)) } };
  });
  let next: Job = { ...job, surfaces, things, layers: job.layers.map(l => layers.get(l.id) ?? l) };
  // A window belongs to the house: it stays while the wall round it goes up.
  const windows = [...mine].flatMap(s => s.openings.filter(o => o.type === 'window').map(o => ({ s, o, has: insideOf(s, o, w.all) })));
  for (const { s, o } of windows) next = { ...next, ...moveOpening(next, s.id, o.id, [0, -lift]) };
  const now = new Set(meetings(next).map(pairOf)), apart = [...new Set(w.all.filter(m => !now.has(pairOf(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))];
  return { job: next, notes: apart.length ? [`These no longer touch, look at them in the drawing: ${apart.join('; ')}.`] : [] };
}

/** What will be or was drawn, in one or two sentences. */
export function curbWords(fit: CurbFit, len: (mm: number) => string): string {
  const pair = ([a, b]: [number, number]) => Math.abs(a - b) < 1 ? len(b) : `${len(b)} (drawn ${len(a)})`;
  return `${fit.name}: ${pair(fit.wide)} wide, its top ${pair(fit.inside)} over the shower floor and ${pair(fit.outside)} over ${fit.floor === null ? 'the bare subfloor outside' : 'what the floor outside is tiled on'}.${Math.abs(fit.lift) > 1 ? ` The shower ${fit.lift > 0 ? 'goes up' : 'comes down'} by ${len(Math.abs(fit.lift))}, with its niches, fittings and glass; its walls end where they did, and windows stay.` : ''}`;
}
