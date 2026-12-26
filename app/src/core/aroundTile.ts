// The tile and the niche moved together, for a niche whose left and right sides cannot reach a joint where the tile lies now: beside large tile the next joint is often further off than the studs let a niche go.
// The tile gives way side to side, in its whole row round the room where it runs on round the corners, and never for a cut at the ends of the wall that is worse than a setter would take.
import { atJoints, wholeAround, type Around } from './around.ts';
import { bounds } from './geometry.ts';
import { toWhole, NEARBY, tileAt } from './fitted.ts';
import type { FieldLayer, Job, Surface } from './job.ts';
import { isWall } from './courses.ts';
import { layerAreas, layoutSurface } from './layout.ts';
import { edgeCuts, repeatOf, runOn } from './place.ts';
import { narrowPieces } from './checks.ts';
import { roundOf } from './round.ts';
import { findSurface } from './surface.ts';
import { formatCut, tidy, type Units } from './units.ts';

/** mm between the starts that are looked at, about 1/16 in. */
const FINE = 1.5875;
/** mm: the smallest cut at the ends of a wall that is taken for a niche without any cut, where the cuts were better before: about a quarter of the tile, as where a 5 ft wall is centered in 24 in tile laid by half, and 4 in or half
 *  of a small tile. Half is what one aims for, so larger ones go first, and the words say what is lost. Our own choice. */
const leastEnd = (width: number) => Math.max(width * 0.23, Math.min(width / 2, 101.6));
/** mm that the smallest cut may lose where it is under that already, as with rows of a third on a 5 ft wall, and what has to be left of it: 1 in and 3 in. Our own choice, and the words say what is lost. */
const GIVE = 25.4, ENOUGH = 76.2;
const enough = (was: number, now: number, width: number) => now >= Math.min(was, leastEnd(width)) - 1 || now >= ENOUGH && now >= was - GIVE;
/** Starts that are laid out in full, the best ones first. */
const TRIES = 6;

export type Together = { /** The wall, and the layer whose tile moves. */ wall: string; layer: string; name: string; /** To the right (mm). */ by: number; /** Tile on other walls that went along, because it ran on round the corner. */ along: string[]; /** The smallest cut at the ends of the walls that moved, before and after (mm). */ was: number; now: number };
export type Moved = { job: Job; niches: Around[]; tile: Together[] };

/** Sides that need no cut. Where whole and half tile take turns there is no more to be had. */
const count = (n?: Pick<Around, 'sides' | 'turns'>) => n ? n.sides.length + n.turns.length : 0;
/** The smallest cut at the left and right ends of the area of a layer: openings are not looked at, the niche moves too. */
function endCut(job: Job, l: FieldLayer): number {
  const own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id); if (!own) return 0;
  const tile = repeatOf(job, l)?.tile[0] ?? 0;
  return Math.min(tile, ...edgeCuts(job, l, own.room, own.pieces).filter(c => !c.opening && (c.end === 'left' || c.end === 'right') && !c.full).flatMap(c => c.sizes));
}
const narrow = (job: Job, s: Surface): number => narrowPieces(job, layoutSurface(job, s.id)).length;
const fieldOf = (job: Job, id: string) => job.layers.find((l): l is FieldLayer => l.id === id && l.type === 'field')!;

/** For every wall with one niche built on site that has tile cut at its left or right side even after `wholeAround`: the tile moved so that the niche ends at joints all round. Null when there is none, or none that is
 *  worth it. Walls with several niches keep their tile: what suits one would cut at the other. */
export function movedAround(job: Job, only?: string[]): Moved | null {
  let next = job; const tile: Together[] = [], done = new Set<string>();
  for (const wall of job.surfaces) {
    const own = wall.openings.filter(o => o.type === 'niche'), [o] = own; if (!isWall(wall) || only && !only.includes(wall.id) || own.length !== 1 || roundOf(o) || o.outline.length !== 4 || done.has(wall.id)) continue;
    const one = together(next, wall.id, o.id); if (!one) continue;
    next = one.job; tile.push(one.tile); done.add(wall.id); for (const s of one.walls) done.add(s);
  }
  if (!tile.length) return null;
  const fit = wholeAround(next, only); return { job: fit?.job ?? next, niches: fit?.niches ?? [], tile };
}

function together(job: Job, w: string, id: string): { job: Job; tile: Together; walls: string[] } | null {
  const wall = findSurface(job, w), o = wall.openings.find(x => x.id === id)!, b = bounds([o.outline]), l = tileAt(job, wall, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), r = l && repeatOf(job, l);
  if (!l || l.region || o.ready || !r?.even[0]) return null; // a ready-made one has its own size: two sides are the most it can get
  // What can be had without touching the tile.
  const still = wholeAround(job, [w]), at = still?.niches.find(n => n.id === id) ?? null, now = at ? count(at) : count(atJoints(job, w, id)); if (now >= 4) return null;
  // Tile that runs on round the corners as it is goes on doing so.
  const ran = runOn(job, l).every((x, i) => { const y = job.layers[i]; return x === y || x.type === 'field' && y.type === 'field' && Math.hypot(x.origin[0] - y.origin[0], x.origin[1] - y.origin[1]) < 1; });
  const shift = (by: number): Job => { const start: FieldLayer = { ...l, origin: [tidy(l.origin[0] + by), l.origin[1]] }, moved = { ...job, layers: job.layers.map(x => x === l ? start : x) }; return ran ? { ...moved, layers: runOn(moved, start) } : moved; };
  const area = layerAreas(job, w).get(l)!.room, wide = (j: Job) => { const to = toWhole(j, fieldOf(j, l.id), id, NEARBY, area); return to?.across ? { off: Math.abs(to.box.x0 + to.box.x1 - b.x0 - b.x1) / 2 + Math.abs(to.box.x1 - to.box.x0 - b.x1 + b.x0) } : null; };
  // The cut at both ends of the wall for a start, by its edges alone; the few best are laid out afterwards.
  const ends = bounds(area.map(p => p.outer)), step = r.step[0], width = r.tile[0], mod = (n: number) => ((n % step) + step) % step, rows = l.pattern.type === 'running-bond' ? l.pattern.offset % 1 : 0;
  const offs = rows ? [...new Set(Array.from({ length: 12 }, (_, k) => Math.round(mod(k * rows * step))))] : [0];
  const rough = (by: number) => Math.min(width / 2, ...offs.flatMap(f => { const low = r.low[0] + by + f, first = mod(low + width - ends.x0 - 0.5) + 0.5, last = mod(ends.x1 - low - 0.5) + 0.5; return [first, last].map(c => Math.min(c, width)); }));
  const tries: { by: number; cut: number; off: number }[] = [];
  for (let k = 0; k * FINE <= step / 2 + FINE; k++) for (const by of k ? [k * FINE, -k * FINE] : [0]) { if (!by) continue; const cut = rough(by); if (!enough(rough(0), cut, width)) continue; const to = wide(shift(by)); if (to) tries.push({ by, cut, off: to.off }); }
  // Larger cuts at the ends first, to about half an inch; then the niche that goes least.
  tries.sort((p, q) => Math.round(q.cut / 12) - Math.round(p.cut / 12) || p.off - q.off || Math.abs(p.by) - Math.abs(q.by));
  const walls = (j: Job) => j.layers.filter((x, i): x is FieldLayer => x.type === 'field' && x !== job.layers[i]), slim = (j: Job, ids: string[]) => ids.reduce((sum, s) => sum + narrow(j, findSurface(j, s)), 0);
  for (const { by } of tries.slice(0, TRIES)) {
    const moved = shift(by), fit = wholeAround(moved, [w]), end = fit?.job ?? moved, got = fit?.niches.find(n => n.id === id), sides = got ? count(got) : count(atJoints(end, w, id)); if (sides <= now) continue;
    const went = walls(moved), on = [...new Set(went.map(x => x.surface))], before = Math.min(...went.map(x => endCut(job, fieldOf(job, x.id)))), after = Math.min(...went.map(x => endCut(end, fieldOf(end, x.id))));
    if (!(sides >= 4 ? enough(before, after, width) : after > Math.min(before, width / 2) - 2) || slim(end, on) > slim(job, on)) continue;
    return { job: moved, walls: on, tile: { wall: w, layer: l.id, name: wall.name, by, along: on.filter(s => s !== w).map(s => findSurface(job, s).name), was: before, now: after } };
  }
  return null;
}
/** What the tile does, in words. */
export function togetherWords({ name, by, along, was, now }: Together, units: Units): string {
  const f = (n: number) => formatCut(n, units), same = Math.abs(was - now) < 2;
  return `${name}: the tile goes ${f(Math.abs(by))} to the ${by > 0 ? 'right' : 'left'}${along.length ? `, and with it ${along.join(' and ')}, where it runs on round the corner` : ''}; the smallest cut at the ends of the wall ${same ? `stays ${f(now)}` : `is then ${f(now)}, now ${f(was)}`}`;
}
