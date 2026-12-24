// Leans a wall as it was found with a level, about its foot. The sides of the surfaces that stop against it follow in their own planes, so the cuts in those
// corners taper as they have to. What cannot follow is named.
import { isWall } from '../core/courses.ts';
import { bounds, type Point } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { insideOf } from '../core/openings.ts';
import { meetings, type Meeting, type Side } from '../core/sides.ts';
import { onSurface } from '../core/things.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { tidy } from '../core/units.ts';
import { follow, pairOf } from './refit.ts';

/** How far the top of an upright level this long stands from the wall as drawn (mm): above 0 when the wall leans into the room. */
export const leanOf = (s: Surface, length: number): number => tidy(length * Math.tan((s.place.tiltDeg - 90) * Math.PI / 180));
/** More than this for each mm of height is no longer a wall that is out of plumb. A choice of our own. */
export const MOST_LEAN = 0.1;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Ends of a side closer than this to the plane they stop at stay where they are (mm). */
const THERE = 0.01;

/** The outline of a surface with the ends of one side brought to the plane of another, each along the side next to it. Null when an end cannot get there. */
function bring(s: Surface, side: number, to: Surface, most: number): Point[] | null {
  const n = s.outline.length, o = toRoom(to, [0, 0]), out = minus(toRoom(to, [0, 0], 1), o), off = (p: Point) => dot(minus(toRoom(s, p), o), out), ring = [...s.outline];
  for (const [i, next] of [[side, (side + n - 1) % n], [(side + 1) % n, (side + 2) % n]]) {
    const p = s.outline[i], q = s.outline[next], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, way: Point = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], now = off(p);
    if (Math.abs(now) < THERE) continue;
    const t = -now / (off([p[0] + way[0], p[1] + way[1]]) - now);
    if (!Number.isFinite(t) || Math.abs(t) > most || t > l - 1) return null;
    ring[i] = [tidy(p[0] + way[0] * t), tidy(p[1] + way[1] * t)];
  }
  return ring;
}

export type Leaned = { patch: Partial<Job>; /** Surfaces whose side at this wall changed. */ cut: string[]; /** Those that moved along whole, such as the parts of a niche in it. */ moved: string[]; /** Pairs that touched before and do not now. */ apart: string[] };
/** The job with a wall that stands `lean` mm out of plumb over an upright level `length` mm long. Null when it is no wall, or leans too far to be one. */
export function leanTo(job: Job, id: string, lean: number, length: number, /** The height on the wall that stays where it is, its foot when left out. */ still?: number): Leaned | null {
  const was = job.surfaces.find(s => s.id === id)!;
  if (!isWall(was) || !(length > 0) || Math.abs(lean) > MOST_LEAN * length) return null;
  const foot = still ?? Math.min(...was.outline.map(p => p[1])), turned: Surface = { ...was, place: { ...was.place, tiltDeg: tidy(90 + Math.atan2(lean, length) * 180 / Math.PI) } }, by = minus(toRoom(was, [0, foot]), toRoom(turned, [0, foot]));
  return stand(job, was, { ...turned, place: { ...turned.place, x: tidy(was.place.x + by[0]), y: tidy(was.place.y + by[1]), z: tidy(was.place.z + by[2]) } });
}

/** The job with a wall swung like a door about one of its upright ends, so that its other end, `length` mm away, stands `out` mm from where it was: above 0 is behind
 *  the wall as it was, away from the room. What stops against it is cut to it. */
export function swingTo(job: Job, id: string, hinge: 'left' | 'right', out: number, length: number): Leaned | null {
  const was = job.surfaces.find(s => s.id === id)!;
  if (!isWall(was) || !(length > 0) || Math.abs(out) > MOST_LEAN * length) return null;
  const b = bounds([was.outline]), deg = Math.atan2(out, length) * 180 / Math.PI, pin: Point = [hinge === 'left' ? b.x0 : b.x1, b.y0];
  const turned: Surface = { ...was, place: { ...was.place, turnDeg: tidy(was.place.turnDeg + (hinge === 'left' ? deg : -deg)) } }, by = minus(toRoom(was, pin), toRoom(turned, pin));
  return stand(job, was, { ...turned, place: { ...turned.place, x: tidy(was.place.x + by[0]), y: tidy(was.place.y + by[1]), z: tidy(was.place.z + by[2]) } });
}

/** Puts a wall where it was found, with its neighbors cut to it and what belongs to it moved along. */
function stand(job: Job, was: Surface, mine: Surface): Leaned {
  const id = was.id;
  const shifted = (p: Point): Vec3 => minus(toRoom(mine, p), toRoom(was, p)), before = meetings(job), of = (m: Meeting): [Side, Side] | null => m.one.surface === was ? [m.one, m.other] : m.other.surface === was ? [m.other, m.one] : null;
  const next = new Map<string, Surface>(), cut = new Set<string>(), moved: string[] = [];
  // Corners keep their height: each moves along the other side that ends there, by a little more than the wall itself did where the corner is not square.
  const most = 10 * Math.max(1, ...was.outline.map(p => Math.hypot(...shifted(p))));
  for (const m of before) {
    const pair = of(m);
    if (!pair || pair[0].opening || pair[1].opening || m.corner === 'flat') continue;
    const [own, other] = pair, now = next.get(other.surface.id) ?? other.surface, ring = bring(now, other.side, mine, most);
    if (ring?.some((p, i) => p !== now.outline[i])) { next.set(now.id, { ...now, outline: ring }); cut.add(now.name); }
    const own2 = bring(mine, own.side, next.get(other.surface.id) ?? other.surface, most);
    if (own2) mine = { ...mine, outline: own2 };
  }
  // What hangs together with an opening and with no other part of the job, such as the sides and back of a niche, goes along whole.
  for (const o of was.openings) {
    const group = insideOf(was, o, before);
    if (!group.length) continue;
    const b = bounds([o.outline]), [x, y, z] = shifted([(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
    for (const g of group) { const s = next.get(g) ?? job.surfaces.find(s => s.id === g)!; next.set(g, { ...s, place: { ...s.place, x: tidy(s.place.x + x), y: tidy(s.place.y + y), z: tidy(s.place.z + z) } }); moved.push(s.name); }
  }
  next.set(id, mine);
  const surfaces = job.surfaces.map(s => next.get(s.id) ?? s), now = new Set(meetings({ ...job, surfaces }).map(pairOf));
  // A mirror or a valve on the wall goes with it, or the wall would swallow it.
  const things = job.things.map(t => { const [u, v, off] = onSurface(was, [t.at.x, t.at.y, t.at.z]), b = bounds([was.outline]), flat = Math.abs(((t.turnDeg - was.place.turnDeg) % 360 + 540) % 360 - 180) < 1;
    if (!flat || off < -10 || off > 80 || u < b.x0 - t.size[0] || u > b.x1 || v < b.y0 - 1 || v > b.y1) return t;
    const [x, y] = shifted([u, v]); return { ...t, at: { x: tidy(t.at.x + x), y: tidy(t.at.y + y), z: t.at.z } }; });
  return {
    patch: { surfaces, things, layers: job.layers.map(l => { const a = job.surfaces.find(s => s.id === l.surface)!, b = next.get(l.surface); return b && 'region' in l && l.region && b.outline !== a.outline ? { ...l, region: follow(l.region, a.outline, b.outline) } : l; }) },
    cut: job.surfaces.map(s => s.name).filter(n => cut.has(n)), moved, apart: [...new Set(before.filter(m => !now.has(pairOf(m))).map(m => `${m.one.surface.name} and ${m.other.surface.name}`))],
  };
}
