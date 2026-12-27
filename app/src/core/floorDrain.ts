// A drain in the floor of a room that is no shower: laundries, restrooms, garages, basements, commercial kitchens. The floor is drawn flat, because a floor of small tile bends into its fall
// without cuts; how far it falls is kept with the drain, and from it come the depth at every place, the mortar bed, how far a tile rocks, and the heights for the installer.
// How much fall a floor needs is for the plan, the plumber or the inspector: no number is put in here that nobody said.
import { bounds, area, type Point, type Ring } from './geometry.ts';
import { liftedDoors } from './doorways.ts';
import type { Job, Opening, Surface } from './job.ts';
import type { SurfaceLayout } from './layout.ts';
import { crossed, tileable } from './surface.ts';
import { formatCut, inches, tidy } from './units.ts';

export type Falls = NonNullable<Opening['falls']>;
export type FloorDrain = { surface: Surface; drain: Opening; falls: Falls | null; at: Point };
/** Drains in dry floors. In a floor that is marked as wet a drain makes it a shower pan, which has slopes of its own. */
export const floorDrains = (job: Job): FloorDrain[] => job.surfaces.flatMap(s => s.type !== 'floor' || s.wet || Math.abs(s.place.tiltDeg) > 5 || crossed(job, s) ? [] : s.openings.flatMap(o => { if (o.type !== 'drain') return []; const b = bounds([o.outline]); return [{ surface: s, drain: o, falls: o.falls ?? null, at: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as Point }]; }));

/** mm from a point inside a floor to its edge, in a direction. */
function toEdge([x, y]: Point, [dx, dy]: Point, r: Ring): number {
  let near = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], ex = r[i][0] - ax, ey = r[i][1] - ay, det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue;
    const t = ((ax - x) * ey - (ay - y) * ex) / det, u = ((ax - x) * dy - (ay - y) * dx) / det; if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) near = Math.min(near, t);
  }
  return near;
}
/** How the floor lies round one drain. `at`: mm that a place lies over the drain. To the walls: every line from the drain rises evenly to an edge that is level all round, and the fall that was asked for is that
 *  of the longest line, so that no line falls less. With a reach: it rises at that fall as far as the reach, and is level beyond. */
export function slopeOf({ surface: s, at }: FloorDrain, falls: Falls): { at: (p: Point) => number; /** mm from the level part down to the drain. */ drop: number; /** Percent. */ least: number; most: number; /** Whether the floor is level along its whole edge. */ level: boolean } {
  const k = falls.percent / 100, long = Math.max(...s.outline.map(p => Math.hypot(p[0] - at[0], p[1] - at[1])));
  const near = Math.min(...Array.from({ length: 360 }, (_, i) => toEdge(at, [Math.cos(i * Math.PI / 180), Math.sin(i * Math.PI / 180)], s.outline)));
  if (falls.reach !== null) { const reach = falls.reach; return { at: p => k * Math.min(reach, Math.hypot(p[0] - at[0], p[1] - at[1])), drop: k * Math.min(reach, long), least: falls.percent, most: falls.percent, level: reach <= near + 1 }; }
  const drop = k * long;
  return { drop, least: falls.percent, most: near > 0 ? drop / near * 100 : falls.percent, level: true,
    at: p => { const d = Math.hypot(p[0] - at[0], p[1] - at[1]); if (d < 0.01) return 0; const e = toEdge(at, [(p[0] - at[0]) / d, (p[1] - at[1]) / d], s.outline); return drop * Math.min(1, d / e); } };
}
/** The nearest drain counts where a floor has two. */
const nearest = (all: FloorDrain[], p: Point) => all.reduce((a, b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < Math.hypot(a.at[0] - p[0], a.at[1] - p[1]) ? b : a);

const inRing = ([x, y]: Point, r: Ring): boolean => { let hit = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[j], [bx, by] = r[i]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit; } return hit; };
export type Bed = { surface: Surface; /** mm³ without waste, mm². */ volume: number; area: number; /** Thickness at the drain and at the highest place (mm). */ low: number; high: number };
/** The sloped mortar bed of each floor that gets one. It covers the whole floor: where the floor is level it is as thick as at the top of the fall. */
export function floorBeds(job: Job): Bed[] {
  const by = Map.groupBy(floorDrains(job).filter(d => d.falls?.made === 'bed'), d => d.surface);
  return [...by].map(([s, all]): Bed => {
    const faces = tileable(s), b = bounds([s.outline]), N = 72, slopes = new Map(all.map(d => [d, slopeOf(d, d.falls!)])), low = Math.min(...all.map(d => d.falls!.low)); let sum = 0, n = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p: Point = [b.x0 + (i + 0.5) * (b.x1 - b.x0) / N, b.y0 + (j + 0.5) * (b.y1 - b.y0) / N]; if (!faces.some(f => inRing(p, f.outer) && !f.holes.some(h => inRing(p, h)))) continue; const d = nearest(all, p); sum += d.falls!.low + slopes.get(d)!.at(p); n++; }
    const all2 = area(faces); return { surface: s, volume: n ? sum / n * all2 : 0, area: all2, low, high: Math.max(...all.map(d => d.falls!.low + slopes.get(d)!.drop)) };
  });
}
/** mm: how thick the sloped bed of a floor is at a place, or at its thickest when none is named. 0 without a bed. */
export function bedAt(job: Job, surface: string, p?: Point): number {
  const all = floorDrains(job).filter(d => d.surface.id === surface && d.falls?.made === 'bed'); if (!all.length) return 0;
  if (!p) return Math.max(...all.map(d => d.falls!.low + slopeOf(d, d.falls!).drop));
  const d = nearest(all, p); return d.falls!.low + slopeOf(d, d.falls!).at(p);
}
export const bedVolume = (job: Job): number => floorBeds(job).reduce((t, b) => t + b.volume, 0);

/** The furthest a whole tile rocks on the sloped floor (mm): how far one corner stands off the plane of the other three, halved, as a setter shares it out. Only four-sided tile. */
export function rocks(d: FloorDrain, layout: SurfaceLayout | null): { by: number; size: Point } | null {
  if (!layout || !d.falls) return null;
  const { at } = slopeOf(d, d.falls), all = floorAll(layout); let worst: { by: number; size: Point } | null = null;
  for (const r of all) { const h = r.map(at), by = Math.abs(h[0] - h[1] + h[2] - h[3]) / 2; if (!worst || by > worst.by) worst = { by, size: [Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1])] }; }
  return worst;
}
const floorAll = (l: SurfaceLayout): Ring[] => l.layers.flatMap(x => x.layer.type === 'field' ? x.pieces.filter(p => !p.cut && p.shape.outer.length === 4).map(p => p.shape.outer) : []);

/** What is open or wrong about the drains of a floor, in words. `ada`: the slope that the 2010 ADA Standards (304.2, 305.2) allow where a wheelchair turns or stands, 1:48. */
const ADA = 100 / 48;
export function drainNotes(job: Job, s: Surface, layout: SurfaceLayout | null): { wrong: string[]; unsure: string[] } {
  const wrong: string[] = [], unsure: string[] = liftedDoors(job, s), len = (n: number) => formatCut(n, job.units);
  for (const d of floorDrains(job)) {
    if (d.surface !== s) continue; const { drain: o, falls: f } = d;
    if (!f) { wrong.push(`${o.name}: nobody has said how the floor falls to it, so it is drawn flat and no mortar bed is counted. Ask for the fall, and whether the slab has it already.`); continue; }
    const m = slopeOf(d, f), rock = rocks(d, layout);
    if (f.made === 'unknown') wrong.push(`${o.name}: the floor falls ${len(m.drop)} to it, but nobody has said whether the slab has that fall or a mortar bed makes it. Until then no bed is counted.`);
    if (rock && rock.by > job.rules.maxStep) wrong.push(`${o.name}: a tile of ${len(rock.size[0])} x ${len(rock.size[1])} does not lie flat on this fall. Its corners stand up to ${len(rock.by)} off. Take smaller tile, or cut it along lines from the corners of the room to the drain, which are not drawn.`);
    if (!m.level) unsure.push(`${o.name}: the fall reaches further than the nearest wall, so the floor is not level along that wall, and a base there needs its lower edge cut to it.`);
    if (m.most > ADA + 0.01) unsure.push(`${o.name}: the floor falls up to ${m.most.toFixed(1)}%. Where a wheelchair turns or stands, the 2010 ADA Standards allow 1:48 (2.08%). ${f.reach === null ? 'A fall that starts closer to the drain, or less fall, keeps it lower.' : 'Less fall keeps it lower.'}`);
  }
  return { wrong, unsure };
}

export type Mark = { at: Point; /** mm over the drain. */ up: number };
/** Heights to set the screeds by: about every 2 ft, wall to wall, and at the drain. */
export function drainMarks(d: FloorDrain): Mark[] {
  if (!d.falls) return []; const { surface: s, at } = d, b = bounds([s.outline]), step = Math.max(inches(24), Math.max(b.x1 - b.x0, b.y1 - b.y0) / 8), m = slopeOf(d, d.falls);
  // From the drain out, so that a row and a column run through it.
  const line = (from: number, lo: number, hi: number) => { const out = [lo, hi, from]; for (let v = from + step; v < hi - step * 0.35; v += step) out.push(v); for (let v = from - step; v > lo + step * 0.35; v -= step) out.push(v); return out.sort((p, q) => p - q); };
  const inside = (p: Point) => inRing([p[0] + (p[0] <= b.x0 ? 1 : p[0] >= b.x1 ? -1 : 0), p[1] + (p[1] <= b.y0 ? 1 : p[1] >= b.y1 ? -1 : 0)], s.outline);
  return line(at[1], b.y0, b.y1).flatMap(y => line(at[0], b.x0, b.x1).flatMap((x): Mark[] => inside([x, y]) ? [{ at: [tidy(x), tidy(y)], up: m.at([x, y]) }] : []));
}
