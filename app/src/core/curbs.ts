// The runs of a curb: one across the entrance, and others that turn the corner of a shower with an open side. How long each is cut from the ready curb that is bought,
// which one goes through at a corner, and where the joint between them has to be sealed.
import type { Work } from './amounts.ts';
import { lengthMm } from './catalog.ts';
import type { Ring } from './geometry.ts';
import type { Part, Surface } from './job.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { faceOf } from './things.ts';
import { inches } from './units.ts';

/** mm: points this near a line are on it. */
export const NEAR = 2;
export type CurbRun = {
  /** Its flat side, and its face towards the room when that is drawn. */ top: Surface; out: Surface | null; /** Level, from the shower to the room. */ n: Vec3; /** Along the curb. */ t: Vec3;
  /** Where its two long edges lie along `n`, and its ends along `t`: of the whole top, and of its edge on the shower's side, which is shorter where the top is mitered. */
  q: [number, number]; ends: [number, number]; inner: [number, number]; /** Height of the two long edges. */ z: [number, number];
};
export type Bought = { wide: number; high: number; /** Of one piece; null when its name does not say. */ long: number | null };

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ring = (s: Surface, r: Ring = s.outline) => r.map(p => toRoom(s, p)), isFlat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
const mean = (p: Vec3[]): Vec3 => [0, 1, 2].map(i => p.reduce((sum, x) => sum + x[i], 0) / p.length) as Vec3;

/** Width, height and length of a ready curb, from its name; LATICRETE's height is on its data sheet: 3 3/4 in, 4 1/2 in for the one of 2 ft. */
export function curbSize(p: Part): Bought | null {
  const mm = (words: string | undefined): number | null => { try { return words ? lengthMm(words) : null; } catch { return null; } };
  const wide = mm(/([\d./-]+ in) wide/.exec(p.name)?.[1]), high = mm(/([\d./-]+ in) high/.exec(p.name)?.[1]) ?? (p.product === 'laticrete-hydro-ban-curb' ? inches(/2 ft long/.test(p.name) ? 4.5 : 3.75) : null);
  return wide && high ? { wide, high, long: mm(/([\d./-]+ (?:in|ft)) long/.exec(p.name)?.[1]) } : null;
}

/** The runs of the curb, the longest first. A string says why the app cannot work with it. */
export function curbRuns(w: Work): CurbRun[] | string {
  const curb = w.groups.get('curb') ?? [], tops = curb.filter(isFlat), middle = mean((w.groups.get('pan') ?? []).flatMap(s => ring(s))), runs: CurbRun[] = [];
  if (!tops.length) return 'There is no curb.';
  for (const top of tops) {
    const p = ring(top); if (p.length !== 4) return 'The top of the curb is not a rectangle.';
    // Its two long edges run side by side; a short run mitered at both ends can be shorter than it is wide at the miter.
    const way = (i: number): Vec3 => { const u = p[i], v = p[(i + 1) % 4], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l, 0]; }, pair = [0, 1].map(i => Math.abs(dot(way(i), way(i + 2)) + 1) < 1e-3);
    const long = pair[0] !== pair[1] ? pair[0] ? 0 : 1 : Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) > Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) ? 0 : 1, [a, b, c, d] = [p[long], p[long + 1], p[(long + 2) % 4], p[(long + 3) % 4]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, 0], from = mean([a, b]), to = mean([c, d]), side: Vec3 = [-t[1], t[0], 0], n: Vec3 = dot(side, mean(p)) > dot(side, middle) ? side : [t[1], -t[0], 0];
    const [near, far] = dot(n, from) < dot(n, to) ? [[a, b], [c, d]] : [[c, d], [a, b]];
    if ([near, far].some(e => Math.abs(dot(n, e[0]) - dot(n, e[1])) > NEAR || Math.abs(e[0][2] - e[1][2]) > NEAR)) return 'The two edges of the curb do not run side by side.';
    const q: [number, number] = [dot(n, near[0]), dot(n, far[0])], span = (e: Vec3[]): [number, number] => { const v = e.map(x => dot(t, x)); return [Math.min(...v), Math.max(...v)]; };
    const front = (s: Surface) => !isFlat(s) && ring(s).every(x => Math.abs(dot(n, x) - q[1]) < NEAR && dot(t, x) > span(p)[0] - NEAR && dot(t, x) < span(p)[1] + NEAR);
    runs.push({ top, out: curb.find(front) ?? w.job.surfaces.find(s => s.type === 'other' && !isFlat(s) && ring(s).some(x => p.some(y => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < NEAR)) && front(s)) /* not tiled yet */ ?? null, n, t, q, ends: span(p), inner: span(near), z: [near[0][2], far[0][2]] });
  }
  if (runs.length > 1) {
    if (cornersOf(runs).length !== runs.length - 1) return 'There is more than one curb, and they do not meet at a corner.';
    const [a] = runs; if (runs.some(r => Math.abs(r.q[1] - r.q[0] - a.q[1] + a.q[0]) > NEAR || r.z.some((z, i) => Math.abs(z - a.z[i]) > NEAR))) return 'The runs of the curb are not equally wide and high.';
  }
  const long = (r: CurbRun) => r.inner[1] - r.inner[0]; return runs.sort((a, b) => Math.abs(long(b) - long(a)) < NEAR ? 0 : long(b) - long(a));
}
type Corner = { i: number; j: number; /** By how much the curb turns there, in degrees: 90 at a square corner, 45 beside the entrance of most neo-angle showers. */ turn: number; /** Where their edges on the shower's side meet. */ at: Vec3 };
const turnOf = (a: CurbRun, b: CurbRun) => Math.acos(Math.max(-1, Math.min(1, dot(a.n, b.n)))) * 180 / Math.PI, square = (c: Corner) => Math.abs(c.turn - 90) < 0.6, onward = (c: Corner) => Math.tan(c.turn * Math.PI / 360);
function cornersOf(runs: CurbRun[]): Corner[] {
  const edge = (r: CurbRun): Vec3[] => r.inner.map((u): Vec3 => [r.n[0] * r.q[0] + r.t[0] * u, r.n[1] * r.q[0] + r.t[1] * u, r.z[0]]);
  return runs.flatMap((a, i) => runs.flatMap((b, j): Corner[] => { const at = j > i && Math.abs(dot(a.n, b.n)) < 0.99 ? edge(a).find(p => edge(b).some(o => Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) < NEAR)) : undefined; return at ? [{ i, j, at, turn: turnOf(a, b) }] : []; }));
}

/** Corners of the curb that are not square, as the two beside the entrance of a neo-angle shower. */
export const slantedCorners = (w: Work): number => { const runs = curbRuns(w); return typeof runs === 'string' ? 0 : cornersOf(runs).filter(c => !square(c)).length; };

export type CurbCut = { run: CurbRun; /** A, B and C, the longest first; empty for a curb of one run. */ label: string; /** Cut from the ready curb (mm). */ length: number; /** The runs that butt against it at a corner. */ through: string[]; /** Corners that are not square: there both runs are cut slanted, by this many degrees from a square cut, and `length` is that of the long edge, on the side of the room. */ slanted: { to: string; by: number }[] };
export type CurbPlan = { cuts: CurbCut[]; /** Ready curbs to buy. */ count: number; /** Joints within a run, where one piece is too short. */ joined: number; /** The butting run and the one that goes through, at each corner. */ corners: { butts: CurbCut; past: CurbCut; at: Vec3; /** Neither goes through: both are cut slanted by this many degrees. */ miter?: number }[] };
/** How the runs are cut. At a corner one goes through, over the end of the other, which butts against it: whichever way needs the fewest joints within a run and then the fewest ready curbs;
 *  the longer one when that is the same. At a corner that is not square, as beside the entrance of a neo-angle shower, both are cut slanted by half of the turn. No maker's drawing of a curb that turns a corner was read, so this is our own choice. */
export function curbCuts(runs: CurbRun[], { wide, long }: Pick<Bought, 'wide' | 'long'>): CurbPlan {
  const every = cornersOf(runs), corners = every.filter(square), slanted = every.filter(c => !square(c)), piece = long ?? Infinity, bare = runs.map((r, i) => r.inner[1] - r.inner[0] + slanted.reduce((t, c) => t + (c.i === i || c.j === i ? wide * onward(c) : 0), 0));
  const tries = Array.from({ length: 2 ** corners.length }, (_, k) => {
    const past = corners.map((c, i) => k >> i & 1 ? c.j : c.i), lengths = bare.map((l, i) => l + wide * past.filter(p => p === i).length), whole = lengths.map(l => Math.max(0, Math.ceil(l / piece - 0.01) - 1));
    // What is left of a piece serves another run.
    const rests: number[] = []; let count = whole.reduce((a, b) => a + b, 0);
    for (const rest of lengths.map((l, i) => l - (whole[i] ? whole[i] * piece : 0)).sort((a, b) => b - a)) { const at = rests.findIndex(r => r >= rest); if (at >= 0) rests[at] -= rest; else { count++; rests.push(piece - rest); } }
    return { past, lengths, joined: whole.reduce((a, b) => a + b, 0), count };
  }), best = tries.reduce((a, b) => b.joined < a.joined || b.joined === a.joined && b.count < a.count ? b : a);
  const label = (i: number) => runs.length > 1 ? 'ABCDEFGH'[i] : '', cuts = runs.map((run, i): CurbCut => ({ run, label: label(i), length: best.lengths[i], through: corners.flatMap((c, k) => best.past[k] !== i ? [] : [label(c.i === i ? c.j : c.i)]), slanted: slanted.flatMap(c => c.i === i || c.j === i ? [{ to: label(c.i === i ? c.j : c.i), by: Math.round(c.turn * 5) / 10 }] : []) }));
  return { cuts, count: best.count, joined: best.joined, corners: [...corners.map((c, k) => ({ past: cuts[best.past[k]], butts: cuts[best.past[k] === c.i ? c.j : c.i], at: c.at })), ...slanted.map(c => ({ past: cuts[c.i], butts: cuts[c.j], at: c.at, miter: Math.round(c.turn * 5) / 10 }))] };
}
/** The curb of the job as it is cut from the ready one on the list. Null without one, or when its runs are not such. */
export function curbPlan(w: Work): CurbPlan | null {
  const part = w.job.parts.find(p => p.role === 'curb' && p.count > 0), size = part && curbSize(part), runs = size ? curbRuns(w) : ''; return size && typeof runs !== 'string' ? curbCuts(runs, size) : null;
}
export type CurbJoint = { surface: Surface; a: Vec3; b: Vec3 };
/** The lines where one run butts against another, over its top and down its face to the room. Towards the shower the joint is in the corner, which has its band already. */
export const curbJoints = (w: Work): CurbJoint[] => curbPlan(w)?.corners.flatMap(({ butts: { run: r }, past, at, miter }): CurbJoint[] => {
  const by = r.q[1] - r.q[0], n: Vec3 = miter === undefined ? r.n : [0, 1, 2].map(i => (r.n[i] + past.run.n[i]) / (1 + dot(r.n, past.run.n))) as Vec3, over: Vec3 = [at[0] + n[0] * by, at[1] + n[1] * by, r.z[1]], foot = r.out && Math.min(...ring(r.out).map(p => p[2]));
  return [{ surface: r.top, a: at, b: over }, ...r.out && foot !== null ? [{ surface: r.out, a: over, b: [over[0], over[1], foot] as Vec3 }] : []];
}) ?? [];
/** Glass on a curb that turns a corner, which no maker of the catalog sells ready: how long it is on every run, along the middle of the curb from the finished wall, or from the corner of the glass (mm). */
export function cornerGlass(w: Work, runs = curbRuns(w)): { run: CurbRun; length: number; /** Where its end is held. */ walls: Surface[] }[] {
  if (typeof runs === 'string' || runs.length < 2) return [];
  const corners = cornersOf(runs), level = (s: Surface): Vec3 => { const o = toRoom(s, [0, 0]), n = toRoom(s, [0, 0], 1); return [n[0] - o[0], n[1] - o[1], 0]; };
  return runs.map((run, i) => {
    const ends = new Set(w.all.flatMap(m => m.one.surface === run.top ? [m.other.surface] : m.other.surface === run.top ? [m.one.surface] : []).filter(s => s.type === 'wall' && !isFlat(s) && Math.abs(dot(level(s), run.t)) > 0.9));
    return { run, length: run.inner[1] - run.inner[0] + corners.filter(c => c.i === i || c.j === i).reduce((t, c) => t + onward(c), 0) * (run.q[1] - run.q[0]) / 2 - [...ends].reduce((t, s) => t + faceOf(w.job, s), 0), walls: [...ends] };
  });
}
