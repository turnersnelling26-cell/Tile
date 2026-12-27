// Whether a valve, a head or a spout stands in the drawn figure of a composed wall. The eye goes to the figure, and a cover plate on it is the first thing a critic names; before the wall is closed a plumber can mostly go beside it.
import { area, bounds, intersect, poly } from './geometry.ts';
import type { Job } from './job.ts';
import { layoutSurface } from './layout.ts';
import { holeRing, roundOf } from './round.ts';
import { holeId, PIPES } from './things.ts';
import { formatLength, inches } from './units.ts';
import { shortName } from './wear.ts';

/** The ground of a wall is one tile that covers at least this much of it; what covers less than the second is the figure. Between them nobody can say. Our own judgment. */
const GROUND = 0.5, FIGURE = 0.3;
/** mm: how far a free place is looked for, and in what steps. */
const REACH = inches(16), STEP = inches(0.5);

export type InFigure = { thing: string; name: string; surface: string; /** The tile of the figure that it cuts, and how much of the wall it covers. */ tile: string; share: number; /** The shortest way out of the figure, up or down first, for a pipe can be set higher more easily than in another stud bay. Null when there is none near. */ out: { side: number; up: number } | null };

/** Fittings whose hole or cover plate lies on the figure. `plate` is how wide the cover is taken when the drawing does not say (mm). */
export function inFigure(job: Job, plate = inches(3)): InFigure[] {
  const composed = new Set((job.composed ?? []).flatMap(c => c.surfaces)), out: InFigure[] = [];
  for (const s of job.surfaces) {
    if (!composed.has(s.id)) continue;
    const pipes = job.things.flatMap(t => { const o = PIPES[t.kind] && s.openings.find(o => o.id === holeId(t)), r = o && roundOf(o); return r ? [{ t, r }] : []; }); if (!pipes.length) continue;
    const tiles = layoutSurface(job, s.id).layers.flatMap(l => l.layer.type === 'field' ? l.pieces.map(p => ({ p, b: bounds([p.shape.outer]) })) : []), all = tiles.reduce((n, x) => n + x.p.area, 0), share = new Map<string, number>();
    for (const { p } of tiles) share.set(p.material.id, (share.get(p.material.id) ?? 0) + p.area / all);
    const ground = [...share].find(([, n]) => n >= GROUND)?.[0]; if (!ground) continue;
    const wall = bounds([s.outline]);
    /** The tile of the figure under a cover there that shows most. */
    const under = (x: number, y: number, d: number) => { const r = d / 2, ring = [poly(holeRing({ at: [x, y], d }))], on = new Map<string, number>(); for (const { p, b } of tiles) if (p.material.id !== ground && (share.get(p.material.id) ?? 0) < FIGURE && b.x0 < x + r && b.x1 > x - r && b.y0 < y + r && b.y1 > y - r) { const n = area(intersect(ring, [p.shape])); if (n > 1) on.set(p.material.id, (on.get(p.material.id) ?? 0) + n); } return [...on].sort((a, b) => b[1] - a[1])[0]?.[0]; };
    const clear = (x: number, y: number, d: number) => { const r = d / 2; return x - r > wall.x0 && x + r < wall.x1 && y - r > wall.y0 && y + r < wall.y1 && !s.openings.some(o => { const b = bounds([o.outline]); return !pipes.some(p => holeId(p.t) === o.id) && b.x0 < x + r && b.x1 > x - r && b.y0 < y + r && b.y1 > y - r; }) && !under(x, y, d); };
    for (const { t, r } of pipes) {
      const part = job.parts.find(p => p.id === t.part)?.fixture, d = Math.max(r.d + 2 * inches(0.25), part?.plate ?? plate), [x, y] = r.at, on = under(x, y, d); if (!on) continue;
      const ways: { side: number; up: number }[] = []; for (let n = STEP; n <= REACH; n += STEP) for (const [side, up] of [[0, n], [0, -n], [n, 0], [-n, 0]]) if (clear(x + side, y + up, d)) ways.push({ side, up });
      out.push({ thing: t.id, name: t.name, surface: s.name, tile: shortName(job.materials.find(m => m.id === on)!), share: share.get(on)!, out: ways[0] ?? null });
    }
  }
  return out;
}
/** For the answer of a tool. Empty when nothing stands in a figure. */
export function figureWords(job: Job): string[] {
  const all = inFigure(job); if (!all.length) return [];
  const len = (n: number) => formatLength(Math.abs(n), job.units);
  return ['', 'IN THE FIGURE of the composed wall, where the eye goes first:', ...all.map(f => `- ${f.name} on ${f.surface} stands on ${f.tile}, which is ${Math.max(1, Math.round(f.share * 100))}% of that wall. ${f.out ? `Clear of it ${f.out.up ? `${len(f.out.up)} ${f.out.up > 0 ? 'higher' : 'lower'}` : `${len(f.out.side)} to the ${f.out.side > 0 ? 'right' : 'left'}`}` : `No clear place within ${formatLength(REACH, job.units)}`}.`), 'Move it with edit_job (at things/<id>) and run this again for its hole; or shape the figure round it, or start the figure from it, so that it looks meant. Heights are for the user and the plumber to agree.'];
}
