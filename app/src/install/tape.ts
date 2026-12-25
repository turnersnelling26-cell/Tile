// Makes a space that was drawn from a video fit a size taken by tape. Like the stretch command of a drawing program: everything from the far side on moves,
// what lies nearer stays, so walls and floors grow and a niche keeps its size.
import type { Point, Ring } from '../core/geometry.ts';
import type { Job, Layer, Surface } from '../core/job.ts';
import type { BoxSize } from '../core/scanned.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { SIZES } from '../core/taped.ts';
import { formatLength, tidy } from '../core/units.ts';
import { follow } from './refit.ts';

const AXIS = { width: 0, depth: 1, height: 2 } as const;
/** mm: corners this near the far side belong to it. */
const NEAR = 2;

/** The job with one size of a scanned space as the tape says it. Throws when the drawing was changed so that the size is no longer in it. */
export function tape(job: Job, id: string, size: BoxSize, mm: number): Job {
  const scan = job.scans?.find(s => s.id === id); if (!scan) throw new Error(`There is no scanned space “${id}”.`);
  if (!(mm > 100)) throw new Error('A room is wider than that. Check the number and its unit.');
  const by = mm - scan[size], done = { ...scan, [size]: mm, taped: SIZES.filter(k => k === size || scan.taped.includes(k)) }, scans = job.scans!.map(s => s === scan ? done : s);
  if (Math.abs(by) < 0.01) return { ...job, scans };
  if (Math.abs(by) > scan[size] * 0.3) throw new Error(`${formatLength(mm, job.units)} is very far from the ${formatLength(scan[size], job.units)} of the video. Check the number, or scan the room again.`);
  // The depth runs from the back wall towards the viewer, which is down the y axis of the room.
  const axis = AXIS[size], sign = size === 'depth' ? -1 : 1, plane = [scan.at.x + scan.width, scan.at.y - scan.depth, scan.at.z + scan.height][axis];
  const beyond = (p: Vec3) => (p[axis] - plane) * sign >= -NEAR, shift: Vec3 = [0, 0, 0]; shift[axis] = by * sign;
  const mine = job.surfaces.filter(s => scan.surfaces.includes(s.id));
  if (!mine.some(s => s.outline.some(p => Math.abs(toRoom(s, p)[axis] - plane) < NEAR))) throw new Error(`The ${size} was changed in the drawing since the scan, so it cannot be set from here. Correct the walls under On site.`);
  const layers = new Map<string, Layer>(), surfaces = job.surfaces.map((s): Surface => {
    if (!mine.includes(s)) return s;
    if (s.outline.every(p => beyond(toRoom(s, p)))) return { ...s, place: { ...s.place, x: tidy(s.place.x + shift[0]), y: tidy(s.place.y + shift[1]), z: tidy(s.place.z + shift[2]) } };
    if (!s.outline.some(p => beyond(toRoom(s, p)))) return s;
    // The shift as seen on the surface itself. On a sloped floor its height differs by the slope, which is what the slope is for.
    const [o, u, v] = [toRoom(s, [0, 0]), toRoom(s, [1, 0]), toRoom(s, [0, 1])], du = (u[0] - o[0]) * shift[0] + (u[1] - o[1]) * shift[1] + (u[2] - o[2]) * shift[2], dv = (v[0] - o[0]) * shift[0] + (v[1] - o[1]) * shift[1] + (v[2] - o[2]) * shift[2];
    const move = (r: Ring): Ring => r.map((p): Point => beyond(toRoom(s, p)) ? [tidy(p[0] + du), tidy(p[1] + dv)] : p), outline = move(s.outline);
    for (const l of job.layers) if (l.surface === s.id && 'region' in l && l.region) layers.set(l.id, { ...l, region: follow(l.region, s.outline, outline) } as Layer);
    // An opening moves whole, or not at all: a niche at the far side keeps its size.
    return { ...s, outline, openings: s.openings.map(x => x.outline.every(p => beyond(toRoom(s, p))) ? { ...x, outline: move(x.outline) } : x) };
  });
  const things = job.things.map(t => { const at: Vec3 = [t.at.x, t.at.y, t.at.z]; return beyond(at) ? { ...t, at: { x: tidy(at[0] + shift[0]), y: tidy(at[1] + shift[1]), z: tidy(at[2] + shift[2]) } } : t; });
  return { ...job, scans, surfaces, things, layers: job.layers.map(l => layers.get(l.id) ?? l) };
}
