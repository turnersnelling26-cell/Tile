// Makes a space that was drawn from a video fit a size taken by tape, and takes it from the face of the old tile to that of the new board. Like the stretch
// command of a drawing program: one side of the space moves and everything beyond it, what lies nearer stays, so walls and floors grow and a niche keeps its size.
import { designJob } from '../core/choices.ts';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import type { FromScan, Job, Layer, Surface, Thing } from '../core/job.ts';
import type { BoxSize } from '../core/scanned.ts';
import { meetings } from '../core/sides.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { SIZES } from '../core/taped.ts';
import { facesOut, tearoutOf } from '../core/tearout.ts';
import { backOf } from '../core/things.ts';
import { formatLength, tidy } from '../core/units.ts';
import { follow, pairOf } from './refit.ts';

export type BoxSide = 'left' | 'right' | 'back' | 'front' | 'top';
/** Which way out is, along the axes of the room. The depth runs from the back wall towards the viewer, which is down the y axis. */
export const OUT = { left: [0, -1], right: [0, 1], back: [1, 1], front: [1, -1], top: [2, 1] } as const;
/** mm: corners this near a side belong to it. */
const NEAR = 2;
/** mm: a thing this near a side stands or hangs against it, off the face of the tile. */
const AGAINST = 80;

const find = (job: Job, id: string): FromScan => { const scan = job.scans?.find(s => s.id === id); if (!scan) throw new Error(`There is no scanned space “${id}”.`); return scan; };
/** Where a space stands and how large it is; `at` is its corner at the left end of the back wall, on the floor. */
export type Box = Pick<FromScan, 'at' | 'width' | 'depth' | 'height' | 'surfaces'>;
export const planeOf = (s: Box, side: BoxSide): number => ({ left: s.at.x, right: s.at.x + s.width, back: s.at.y, front: s.at.y - s.depth, top: s.at.z + s.height })[side];
const OPPOSITE = { left: 'right', right: 'left', back: 'front', front: 'back', top: null } as const;

/** Moves one side of a scanned space out by this much (mm; in when below 0), and with it what stands or hangs there. The scan's own record is left to the caller. */
export function pull(job: Job, scan: Box, side: BoxSide, by: number): Job {
  if (Math.abs(by) < 0.01) return job;
  const [axis, sign] = OUT[side], plane = planeOf(scan, side), shift: Vec3 = [0, 0, 0]; shift[axis] = by * sign;
  const beyond = (p: Vec3) => (p[axis] - plane) * sign >= -NEAR, room = (s: Surface) => [s.outline, ...s.openings.map(o => o.outline)].map(r => r.map(p => toRoom(s, p)));
  const all = meetings(job), mine = new Set(scan.surfaces), byId = new Map(job.surfaces.map(s => [s.id, s]));
  // What was built in since the scan goes along: the inside of a niche, a seat. They are no floors or walls, and touch what the scan found.
  const pairs = all.map(m => [m.one.surface.id, m.other.surface.id]);
  for (let more = true; more;) { more = false; for (const [a, b] of [...pairs, ...pairs.map(([a, b]) => [b, a])]) if (mine.has(a) && !mine.has(b) && byId.get(b)!.type === 'other') { mine.add(b); more = true; } }
  if (!job.surfaces.some(s => mine.has(s.id) && s.outline.some(p => Math.abs(toRoom(s, p)[axis] - plane) < NEAR))) throw new Error(`The ${{ left: 'width', right: 'width', back: 'depth', front: 'depth', top: 'height' }[side]} was changed in the drawing since the scan, so it cannot be set from here. Correct the walls under On site.`);
  // A bench or seat at that side goes along as it is, with the faces under its top. One that reaches the other side is stretched, such as a curb.
  const far = OPPOSITE[side] && planeOf(scan, OPPOSITE[side]), corners = (id: string) => room(byId.get(id)!)[0], flat = (id: string) => Math.abs(Math.cos(byId.get(id)!.place.tiltDeg * Math.PI / 180)) > 0.7, part = (id: string) => mine.has(id) && byId.get(id)!.type === 'other';
  const heights = (id: string) => corners(id).map(p => p[2]), topOf = (id: string) => flat(id) ? id : pairs.flatMap(([a, b]) => a === id ? [b] : b === id ? [a] : []).find(q => part(q) && flat(q) && Math.max(...heights(q)) > Math.max(...heights(id)) - NEAR) ?? id;
  const whole = new Set(job.surfaces.map(s => s.id).filter(id => { if (!part(id)) return false; const top = corners(topOf(id)); return top.some(beyond) && !(far !== null && top.some(p => (p[axis] - far) * sign <= NEAR)); }));
  // Where such a part is cut out of a wall or floor, the cut goes along with it.
  const held = [...whole].flatMap(corners), goes = (p: Vec3) => beyond(p) || held.some(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < NEAR);
  const layers = new Map<string, Layer>(), surfaces = job.surfaces.map((s): Surface => {
    if (!mine.has(s.id)) return s;
    if (whole.has(s.id) || s.outline.every(p => beyond(toRoom(s, p)))) return { ...s, place: { ...s.place, x: tidy(s.place.x + shift[0]), y: tidy(s.place.y + shift[1]), z: tidy(s.place.z + shift[2]) } };
    if (!s.outline.some(p => goes(toRoom(s, p)))) return s;
    // The shift as seen on the surface itself. On a sloped floor its height differs by the slope, which is what the slope is for.
    const [o, u, v] = [toRoom(s, [0, 0]), toRoom(s, [1, 0]), toRoom(s, [0, 1])], du = (u[0] - o[0]) * shift[0] + (u[1] - o[1]) * shift[1] + (u[2] - o[2]) * shift[2], dv = (v[0] - o[0]) * shift[0] + (v[1] - o[1]) * shift[1] + (v[2] - o[2]) * shift[2];
    const move = (r: Ring): Ring => r.map((p): Point => goes(toRoom(s, p)) ? [tidy(p[0] + du), tidy(p[1] + dv)] : p), outline = move(s.outline);
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: follow(l.region, s.outline, outline) } as Layer);
    // An opening moves whole, or not at all: a niche at the far side keeps its size. A drain along the wall stays along it, and one that runs from wall to wall gets longer.
    const n = s.outline.length, near = (p: Point, a: Point, b: Point) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l; return t > -NEAR && t < l + NEAR && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l < NEAR; };
    // The sides that move: a corner that stays is still the same point.
    const sides = s.outline.map((a, i) => [a, s.outline[(i + 1) % n]] as const).filter(([a, b]) => !outline.includes(a) && !outline.includes(b)), on = (p: Point) => sides.some(([a, b]) => near(p, a, b)), reach = (r: Ring) => Math.min(...r.map(p => toRoom(s, p)[axis] * sign));
    const shifted = ([a, b]: Point): Point => [tidy(a + du), tidy(b + dv)];
    return { ...s, outline, openings: s.openings.map(x => {
      if (x.outline.every(p => goes(toRoom(s, p)))) return { ...x, outline: x.outline.map(shifted) };
      if (x.type !== 'drain' || !x.outline.some(on)) return x;
      return { ...x, outline: x.outline.map(p => reach(x.outline) - reach(s.outline) > 3 || on(p) ? shifted(p) : p) };
    }) };
  });
  // Fittings hang off the face of the tile, so a little in front of the wall. What fills the space from side to side, such as a tub or glass, stays where it is.
  const size = side === 'top' ? scan.height : axis === 0 ? scan.width : scan.depth, against = (t: Thing) => {
    if (side === 'top') return beyond([t.at.x, t.at.y, t.at.z]);
    const own = backOf(t), feet = [0, t.size[0]].flatMap(x => [0, t.size[1]].map(out => toRoom(own, [x, 0], out))), here = feet.map(p => (p[axis] - plane) * sign), most = Math.max(...here), least = Math.min(...here);
    // Another room of the job may lie in line with this one.
    const other = axis === 0 ? 1 : 0, [lo, hi] = other === 0 ? [scan.at.x, scan.at.x + scan.width] : [scan.at.y - scan.depth, scan.at.y], within = feet.some(p => p[other] > lo - AGAINST && p[other] < hi + AGAINST);
    return within && most < 1000 && (least > -NEAR || most > -AGAINST && most - least < 0.6 * size);
  };
  const things = job.things.map(t => against(t) ? { ...t, at: { x: tidy(t.at.x + shift[0]), y: tidy(t.at.y + shift[1]), z: tidy(t.at.z + shift[2]) } } : t);
  return { ...job, surfaces, things, layers: job.layers.map(l => layers.get(l.id) ?? l) };
}
const put = (job: Job, scan: FromScan): Job => ({ ...job, scans: job.scans!.map(s => s.id === scan.id ? scan : s) });

/** What such a change touches, as a change to a job. */
export const spaceOf = ({ surfaces, things, layers, scans, choices }: Job): Partial<Job> => ({ surfaces, things, layers, scans, ...choices ? { choices } : {} });

/** The job with one size of a scanned space as the tape says it, in all of its designs. Throws when the drawing was changed so that the size is no longer in it. */
export const tape = (job: Job, id: string, size: BoxSize, mm: number): Job => designJob(job, j => tapeOne(j, id, size, mm), j => Boolean(j.scans?.some(s => s.id === id)));
function tapeOne(job: Job, id: string, size: BoxSize, mm: number): Job {
  const scan = find(job, id);
  if (!(mm > 100)) throw new Error('A room is wider than that. Check the number and its unit.');
  const by = mm - scan[size], done: FromScan = { ...scan, [size]: mm, taped: SIZES.filter(k => k === size || scan.taped.includes(k)) };
  if (Math.abs(by) < 0.01) return put(job, done);
  if (Math.abs(by) > scan[size] * 0.3) throw new Error(`${formatLength(mm, job.units)} is very far from the ${formatLength(scan[size], job.units)} ${size !== 'height' && scan.board ? 'worked out for the new board' : 'of the video'}. Check the number, or scan the room again.`);
  return put(pull(job, scan, ({ width: 'right', depth: 'front', height: 'top' } as const)[size], by), done);
}

// ---- From the old tile to the new board ----
type Sides = Record<'left' | 'right' | 'back' | 'front', number>;
export type BoardPlan = {
  scan: FromScan; /** How far each side goes out from the old tile (mm). */ out: Sides; /** What the drawing would have then; a size taped on the new board stays. */ width: number; depth: number;
  /** The drawing is at the new board already, by these thicknesses. */ done: boolean;
};
/** For every scanned space with walls that come out: where its walls will be when the new board is up. */
export function boardPlans(job: Job): BoardPlan[] {
  const t = job.tearout, sum = t && tearoutOf(job); if (!t || !sum) return [];
  return (job.scans ?? []).flatMap((scan): BoardPlan[] => {
    const out: Sides = { left: 0, right: 0, back: 0, front: 0 }, most: Sides = { ...out }; let any = false;
    for (const r of sum.rows) {
      const s = job.surfaces.find(x => x.id === r.surface); if (!s || r.kind !== 'wall' || !scan.surfaces.includes(s.id)) continue;
      const n = facesOut(s), side = (['left', 'right', 'back', 'front'] as const).find(k => { const [axis, sign] = OUT[k]; return n[axis] * sign < -0.999 && s.outline.every(p => Math.abs(toRoom(s, p)[axis] - planeOf(scan, k)) < NEAR); });
      // Where one side has several walls, the largest says how thick it was.
      if (side && r.now > most[side]) { any = true; most[side] = r.now; out[side] = tidy(r.deep - (r.behind === 'stays' ? 0 : t.board)); }
    }
    if (!any && !scan.board) return [];
    const was = scan.board, set = (k: 'width' | 'depth') => Boolean(was && scan.taped.includes(k)), old = was ?? scan;
    const width = set('width') ? scan.width : tidy(old.width + out.left + out.right), depth = set('depth') ? scan.depth : tidy(old.depth + out.back + out.front), same = (a: number, b: number) => Math.abs(a - b) < 0.05;
    return [{ scan, out, width, depth, done: was !== undefined && (set('width') || same(was.left, out.left) && same(was.right, out.right)) && (set('depth') || same(was.back, out.back) && same(was.front, out.front)) }];
  });
}
/** The job with a scanned space drawn to the face of the new board, or, with `back`, to the old tile again, in all of its designs. The height stays: how high the
 *  new floor comes depends on its pan. Says what no longer touches, and what was chosen for the size before. */
export function toBoard(job: Job, id: string, back = false): { job: Job; notes: string[] } {
  const plan = boardPlans(job).find(p => p.scan.id === id); find(job, id);
  if (!plan) throw new Error('Nothing is listed that comes out of the walls of this space. List what comes out first.');
  if (back && !plan.scan.board) return { job, notes: [] };
  const next = designJob(job, j => boardOne(j, id, plan.out, back), j => Boolean(j.scans?.some(s => s.id === id))), now = new Set(meetings(next).map(pairOf));
  const apart = [...new Set(meetings(job).filter(m => !now.has(pairOf(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))], fitted = next.things.filter(t => ['glass', 'glass-door', 'glass-slider', 'tub'].includes(t.kind)).map(t => t.name.toLowerCase());
  const long = (o: { outline: Ring }) => { const b = bounds([o.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; };
  if (next.surfaces.some((s, i) => s.openings.some((o, k) => o.type === 'drain' && long(o).some((n, j) => Math.abs(n - long(job.surfaces[i].openings[k])[j]) > 1)))) fitted.push('the drain from wall to wall');
  return { job: next, notes: [...apart.length ? [`These no longer touch, look at them in the drawing: ${apart.join('; ')}.`] : [], ...fitted.length ? [`Chosen for the size before, so check that it still fits: ${[...new Set(fitted)].join(', ')}.`] : [], ...job.build ? ['Look at the build-up again: a ready tray was chosen for the size before.'] : []] };
}
function boardOne(job: Job, id: string, want: Sides, back: boolean): Job {
  const scan = find(job, id), was = scan.board ?? { left: 0, right: 0, back: 0, front: 0, width: scan.width, depth: scan.depth, taped: scan.taped.filter(k => k !== 'height') };
  let next = job, now = scan; const board = { ...was };
  for (const [size, near, far] of [['width', 'left', 'right'], ['depth', 'back', 'front']] as const) {
    if (!back && scan.board && scan.taped.includes(size)) continue; // measured on the new board: nothing to work out
    const to = back ? { [near]: 0, [far]: 0 } : want, first = to[near] - was[near], full = tidy(was[size] + to[near] + to[far]);
    next = pull(next, now, near, first); now = { ...now, at: { ...now.at, ...near === 'left' ? { x: tidy(now.at.x - first) } : { y: tidy(now.at.y + first) } }, [size]: tidy(now[size] + first) };
    next = pull(next, now, far, full - now[size]); now = { ...now, [size]: full }; board[near] = to[near]; board[far] = to[far];
  }
  const { board: _, ...rest } = now, taped = back ? SIZES.filter(k => k === 'height' ? scan.taped.includes(k) : was.taped.includes(k)) : scan.board ? scan.taped : scan.taped.filter(k => k === 'height');
  return put(next, back ? { ...rest, taped } : { ...rest, taped, board });
}
