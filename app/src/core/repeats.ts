// How a pattern without straight rows repeats, and whether the same one meets at one height on the walls round a corner.
import { heightOn, isWall } from './courses.ts';
import { rotate, type Point } from './geometry.ts';
import type { FieldLayer, Job, Layer, Surface } from './job.ts';
import { othersOf } from './mix.ts';
import { patternTiles } from './patterns.ts';
import { repeatOf } from './place.ts';
import { bothWays, meetings, type Meeting } from './sides.ts';
import { findSurface } from './surface.ts';
import { formatLength, tidy } from './units.ts';

/** The two shortest moves that bring a pattern onto itself, turned as the layer is. Null for one that never repeats. */
export function repeatsOf(job: Job, l: FieldLayer): [Point, Point] | null {
  const find = (id: string) => job.materials.find(m => m.id === id)!, m = find(l.material), others = othersOf(l.pattern).map(id => find(id).size), big = Math.max(...m.size, ...others.flat()) + l.joint;
  if (l.pattern.type === 'random-bond' || l.pattern.type === 'pebble') return null;
  for (const far of [3, 6, 12]) {
    const box = { x0: -far * big, y0: -far * big, x1: far * big, y1: far * big }, all = patternTiles(l.pattern, m.size, l.joint, box, others, undefined, m.point).tiles.map(t => ({ role: t.role, ring: t.ring, at: t.ring[0], shape: t.ring.map(p => [p[0] - t.ring[0][0], p[1] - t.ring[0][1]]) }));
    const name = (role: number, x: number, y: number) => `${role}/${Math.round(x)}/${Math.round(y)}`, there = Map.groupBy(all, t => name(t.role, ...t.at)), first = all.filter(t => t.role === 0).reduce((b, t) => Math.hypot(...t.at) < Math.hypot(...b.at) ? t : b);
    const like = (a: (typeof all)[0], b: (typeof all)[0]) => a.role === b.role && a.shape.every((p, i) => Math.abs(p[0] - b.shape[i][0]) + Math.abs(p[1] - b.shape[i][1]) < 0.02);
    const near = all.filter(t => Math.hypot(t.at[0] - first.at[0], t.at[1] - first.at[1]) < 1.5 * big), at = (t: (typeof all)[0], v: Point) => [-1, 0, 1].some(i => [-1, 0, 1].some(j => there.get(name(t.role, t.at[0] + v[0] + i * 0.5, t.at[1] + v[1] + j * 0.5))?.some(o => like(o, t) && Math.hypot(o.at[0] - t.at[0] - v[0], o.at[1] - t.at[1] - v[1]) < 0.05)));
    const moves = all.filter(t => t !== first && like(t, first)).map((t): Point => [t.at[0] - first.at[0], t.at[1] - first.at[1]]).filter(v => Math.hypot(...v) < (far - 2) * big).sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
    const found: Point[] = [];
    for (const v of moves) { if (found.length && Math.abs(found[0][0] * v[1] - found[0][1] * v[0]) < 0.05 * Math.hypot(...found[0]) * Math.hypot(...v)) continue; if (near.every(t => at(t, v))) found.push(v); if (found.length === 2) return [rotate(found[0], l.rotationDeg), rotate(found[1], l.rotationDeg)]; }
  }
  return null;
}
/** The same start as `at`, moved by whole repeats of the pattern to where it is nearest to `old`, so that a wall is not drawn from a point far outside it. */
export function nearestStart(at: Point, old: Point, [a, b]: [Point, Point]): Point {
  const [x, y] = [at[0] - old[0], at[1] - old[1]], det = a[0] * b[1] - a[1] * b[0], i = Math.round((x * b[1] - y * b[0]) / det), j = Math.round((a[0] * y - a[1] * x) / det);
  return [tidy(at[0] - i * a[0] - j * b[0]), tidy(at[1] - i * a[1] - j * b[1])];
}
/** A box of moves that holds every different start: any other is one of these and a repeat of the pattern. */
export function span([a, b]: [Point, Point]): Point {
  return ([[a, b], [b, a]] as const).flatMap(([p, q]): Point[] => { if (Math.abs(p[1]) < 0.5) return []; const k = Math.round(q[1] / p[1]), over = Math.abs(q[0] - k * p[0]); return [[over + Math.abs(p[0]), Math.abs(p[1])]]; }).sort((p, q) => p[0] * p[1] - q[0] * q[1])[0];
}

/** Walls round the corner with the same tile laid the same way: they have to stay level with this one. */
export function round(job: Job, start: FieldLayer, met: Meeting[] | null = null): FieldLayer[] {
  const same = (l: Layer): l is FieldLayer => l.type === 'field' && !l.region && l.material === start.material && l.joint === start.joint && l.rotationDeg === start.rotationDeg && JSON.stringify(l.pattern) === JSON.stringify(start.pattern), found = [start];
  if (start.region || !isWall(findSurface(job, start.surface))) return found;
  const all = bothWays(met ?? meetings(job)).filter(m => m.length > 100 && isWall(m.one.surface) && isWall(m.other.surface));
  for (const here of found) for (const m of all) if (m.one.surface.id === here.surface) { const next = job.layers.find((l): l is FieldLayer => l.surface === m.other.surface.id && same(l) && !found.includes(l)); if (next) found.push(next); }
  return found;
}
/** Those walls with their pattern at the height of the first one. */
export const levelled = (job: Job, l: FieldLayer, group: FieldLayer[]): FieldLayer[] => {
  const from = findSurface(job, l.surface);
  return group.map(g => g === l || !isWall(from) ? g : { ...g, origin: [g.origin[0], heightOn(from, findSurface(job, g.surface), l.origin[1])] });
};
/** mm: a pattern closer in height than this is taken to meet, as for rows (courses.ts). */
const MEET = 1;
/** How far the pattern on one wall is above or below the same one on another (mm), the shorter way to where it repeats. 0 where it meets. */
function offLevel(job: Job, one: FieldLayer, other: FieldLayer, repeats: [Point, Point]): number {
  const by = heightOn(findSurface(job, one.surface), findSurface(job, other.surface), one.origin[1]) - other.origin[1];
  const off = Math.min(...repeats.filter(v => Math.abs(v[1]) > 0.5).map(v => { const step = Math.abs(v[1]), d = ((by % step) + step) % step; return Math.min(d, step - d); }));
  return off > MEET ? off : 0;
}
/** Herringbone, hexagons and the like that do not meet at the corners of a wall, in words for the user. */
export function patternLevelProblems(job: Job, s: Surface): string[] {
  const own = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && !l.region && !repeatOf(job, l));
  if (!own.length || !isWall(s)) return [];
  const met = meetings(job), beside = new Set(met.filter(m => m.one.surface.id === s.id && m.length > 100).map(m => m.other.surface.id));
  return own.flatMap(l => {
    const others = round(job, l, met).filter(g => g !== l && beside.has(g.surface)), repeats = others.length ? repeatsOf(job, l) : null;
    return repeats ? others.flatMap(g => { const off = offLevel(job, l, g, repeats); return off ? [`${l.name}: its pattern does not meet that on ${findSurface(job, g.surface).name}. It is ${formatLength(off, job.units)} apart in height at the corner.`] : []; }) : [];
  });
}
/** The layers of the job with the same pattern on the walls round this one at its height. The same job when there is none, or they meet already. */
export function levelPattern(job: Job, l: FieldLayer): Layer[] {
  const group = repeatOf(job, l) ? [] : round(job, l), repeats = group.length > 1 ? repeatsOf(job, l) : null;
  if (!repeats) return job.layers;
  const to = new Map(levelled(job, l, group).map((g, i) => [group[i].id, offLevel(job, l, group[i], repeats) ? g : group[i]]));
  return job.layers.map(x => to.get(x.id) ?? x);
}
/** Whether there is such a wall. */
export const hasPatternRound = (job: Job, l: FieldLayer): boolean => !repeatOf(job, l) && l.pattern.type !== 'pebble' && round(job, l).length > 1;
