// Another width, depth or height for a space that is drawn already, with everything in it: “the 3 feet includes the curb”. One side moves, as a stretch in a drawing program does it, and
// what lies nearer stays (tape.ts has the stretch). Here is what a drawn space needs besides: finding it without a scan, a pan whose slopes still meet at the drain, and the room it stands in.
import { designJob } from '../core/choices.ts';
import { misfits, refitted } from '../core/artSize.ts';
import { crossesItself, type Point } from '../core/geometry.ts';
import { isDrawing, type Job, type Layer, type Surface } from '../core/job.ts';
import { meetings } from '../core/sides.ts';
import { isCeiling, surfaceProblems, toRoom, type Vec3 } from '../core/surface.ts';
import { facesOut } from '../core/tearout.ts';
import { backOf, HANGS } from '../core/things.ts';
import { formatLength, tidy } from '../core/units.ts';
import { grouped } from '../core/words.ts';
import { pairOf } from './refit.ts';
import { OUT, planeOf, pull, tape, type Box, type BoxSide } from './tape.ts';

/** mm: points this near each other are the same. */
const NEAR = 2;
/** mm: the floor of a room may end this far past a side wall that stands out into it: the wall itself, with its boards. */
const WALL = 300;
export type SpaceSize = Box & {
  /** What its surfaces have in front of their names. */ name: string; /** How the space is turned in the room. */ turnDeg: number;
  /** How far the curb stands out in front of the depth (mm), 0 without one. */ curb: number; /** Sizes that can be set. */ can: ('width' | 'depth' | 'height')[];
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
  const walls = own.filter(s => s.type === 'wall' && upright(s)), back = walls.find(s => /\bback wall$/i.test(s.name)) ?? walls[0];
  if (!back) return `${name} has no wall to measure from.`;
  const turnDeg = back.place.turnDeg, seen = spin({ surfaces: own, things: [] }, -turnDeg).surfaces, floors = seen.filter(s => s.type === 'floor'), faced = new Map<BoxSide, number[]>();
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
  const all = grouped(job.surfaces).filter(g => g.title), g = all.find(g => g.items.some(x => x.item.id === id)) ?? all.find(g => g.title.toLowerCase() === id.toLowerCase());
  return g ? sized(g.title, g.items.map(x => x.item)) : `“${id}” is not part of a whole space.`;
}
export const spacesIn = (job: Job): SpaceSize[] => grouped(job.surfaces).flatMap(g => { const s = g.title ? sized(g.title, g.items.map(x => x.item)) : ''; return typeof s === 'string' ? [] : [s]; });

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
function moved(job: Job, box: SpaceSize, side: BoxSide, by: number): Job {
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
  return { ...next, things: next.things.map((t, i) => t !== job.things[i] && reach(job.things[i]) > outer + 80 ? job.things[i] : t) };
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
    if (!was.can.includes(k)) throw new Error(k === 'height' ? `The walls of ${was.name} do not all end at one height, so it has no single height.` : `${was.name} has no ${k} that can be set.`);
    if (!(out[k]! > 100)) throw new Error(`A ${k} of ${len(out[k]!)} is too small. Check the number and its unit.`);
  }
  const notes: string[] = [], scan = job.scans?.find(s => s.surfaces.some(x => was.surfaces.includes(x)));
  if (scan && want.moves) throw new Error(`${was.name} came from a video. There the right side, the front and the top move, so leave out which side does.`);
  const one = (start: Job, note: string[]): Job => {
    if (scan) return (['width', 'depth', 'height'] as const).reduce((j, k) => out[k] === undefined ? j : tape(j, scan.id, k, out[k]!), start);
    const own = spaceAt(start, was.surfaces[0]); if (typeof own === 'string') throw new Error(own);
    let next = spin(start, -own.turnDeg);
    for (const [k, side] of [['width', want.moves?.width ?? 'right'], ['depth', want.moves?.depth ?? 'front'], ['height', 'top']] as const) {
      if (out[k] === undefined) continue;
      const now = spaceAt(next, was.surfaces[0]); if (typeof now === 'string') throw new Error(now);
      next = moved(next, now, side, out[k]! - now[k]);
    }
    next = spin(next, own.turnDeg);
    const untouched = new Map(start.surfaces.map(s => [s.id, s])), same = (a: Surface, b: Surface) => JSON.stringify([a.outline, a.openings]) === JSON.stringify([b.outline, b.openings]) && (['x', 'y', 'z', 'turnDeg', 'tiltDeg'] as const).every(k => Math.abs(a.place[k] - b.place[k]) < 0.005);
    next = { ...next, surfaces: next.surfaces.map(s => { const old = untouched.get(s.id)!; return same(old, s) ? old : s; }), things: next.things.map((t, i) => (['x', 'y', 'z'] as const).every(k => Math.abs(t.at[k] - start.things[i].at[k]) < 0.005) ? start.things[i] : t) };
    const bad = next.surfaces.flatMap(s => { const old = untouched.get(s.id)!, had = new Set(surfaceProblems(old)); return s === old ? [] : [...surfaceProblems(s).filter(p => !had.has(p)), ...crossesItself(s.outline) ? ['its outline would cross itself'] : []].map(p => `${s.name}: ${p}`); });
    if (bad.length) throw new Error(`At that size something no longer fits. ${bad.join(' ')} Move or change that first, or move the other side of the space.`);
    next = { ...next, layers: centered(start, next, note) };
    const had = new Set(misfits(start).map(m => m.layer.id)); if (misfits(next).some(m => !had.has(m.layer.id))) { const art = refitted(next); next = art.job; note.push(...art.notes); }
    return next;
  };
  const first = job.surfaces.find(s => s.id === was.surfaces[0])!.id, next = designJob(job, j => one(j, j === job ? notes : []), j => j.surfaces.some(s => s.id === first)), space = spaceAt(next, was.surfaces[0]) as SpaceSize;
  const now = new Set(meetings(next).map(pairOf)), apart = [...new Set(meetings(job).filter(m => !now.has(pairOf(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))];
  const changed = job.surfaces.filter((s, i) => JSON.stringify(s.outline) !== JSON.stringify(next.surfaces[i].outline)).map(s => s.id), side = new Set(changed), stay = job.things.filter((t, i) => t === next.things[i] && HANGS.has(t.kind) && job.surfaces.some(s => side.has(s.id) && s.openings.some(o => o.id === `for-${t.id}`.slice(0, 64)))).map(t => t.name);
  if (changed.length) notes.push(
    ...apart.length ? [`These no longer touch, look at them in the drawing: ${apart.join('; ')}.`] : [],
    ...stay.length ? [`${stay.join(', ')} stayed where ${stay.length > 1 ? 'they were' : 'it was'}. See if ${stay.length > 1 ? 'they still suit' : 'it still suits'} the new size.`] : [],
    ...job.things.some(t => ['tub', 'glass-door', 'glass-slider'].includes(t.kind)) || job.parts.some(p => p.count > 0 && ['shower-door', 'tub'].includes(p.fixture?.slot ?? '')) ? ['A ready door or a tub was chosen for the size before: check that it still fits.'] : [],
    ...job.glass?.length ? ['The sheet for the glass shop follows the drawing, but sizes typed or taped on it do not: check them.'] : [],
    ...job.site.sizes.some(m => side.has(m.surface) && m.measured !== null) ? ['Sizes were measured on site for some of these surfaces. Measure those again.'] : [],
    ...job.build ? ['The build-up was made for the size before: do it again, so that tray, boards and membrane fit.'] : []);
  return { job: next, space, notes, changed };
}
