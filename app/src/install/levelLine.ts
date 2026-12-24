// One level line for all the walls of a room that meet: where to mark it on each wall, and how the rows of tile lie to it.
import { courses, isWall } from '../core/courses.ts';
import { bounds, ringArea } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import type { Piece, SurfaceLayout } from '../core/layout.ts';
import { meetings } from '../core/sides.ts';
import { toRoom } from '../core/surface.ts';
import { guide, type Guide } from './setout.ts';

export type LevelLine = {
  /** Where it runs on this wall. */ line: Guide;
  /** The other walls it runs on. */ others: string[];
  /** For the tile it crosses: how far above the line the next row starts (mm); 0 when a row starts on it. */ rows: { name: string; above: number }[];
};
/** Walls lower or narrower than this (mm), such as the sides of a niche, are set out from the wall they are in. A choice of our own. */
const SMALL = 400;
/** Rows that start this close to the line (mm) are taken to start on it, the same as for rows that meet at a corner. */
const ON = 1;

/** The heights on a surface that these pieces take up with their joints, each row once. */
const spansOf = (pieces: Piece[], joint: number): [number, number][] => [...new Map(pieces.map(p => { const b = bounds([p.shape.outer]); return [`${Math.round(b.y0)} ${Math.round(b.y1)}`, [b.y0 - joint, b.y1 + joint] as [number, number]]; })).values()];
/** The line is put near this height above the lowest wall (mm), where a laser stands and a tape reaches, or half way up lower walls. A choice of our own. */
const HANDY = 1200;

/** The level lines of a job, by surface. A line lies where a row of tile starts: at a height that takes in the most wall, then where rows start on the
 *  most walls, then as near as can be to a handy height. */
export function levelLines(job: Job, laid: { surface: Surface; layout: SurfaceLayout | null }[], all = meetings(job)): Map<string, LevelLine> {
  const walls = laid.filter(({ surface: s, layout }) => { const b = bounds([s.outline]); return layout?.layers.some(l => l.pieces.length) && isWall(s) && Math.min(b.x1 - b.x0, b.y1 - b.y0) >= SMALL; });
  const found = new Map<string, LevelLine>(), seen = new Set<Surface>(), beside = (s: Surface) => all.flatMap(m => {
    const upright = Math.abs(toRoom(m.one.surface, m.one.b)[2] - toRoom(m.one.surface, m.one.a)[2]) > 0.9 * m.one.length;
    return !upright || m.one.opening || m.other.opening ? [] : m.one.surface === s ? [m.other.surface] : m.other.surface === s ? [m.one.surface] : [];
  });
  for (const { surface } of walls) {
    if (seen.has(surface)) continue;
    const group = [surface]; seen.add(surface);
    for (const s of group) for (const t of beside(s)) if (!seen.has(t) && walls.some(w => w.surface === t)) { seen.add(t); group.push(t); }
    const own = walls.filter(w => group.includes(w.surface)).map(w => ({ ...w, size: ringArea(w.surface.outline), tile: w.layout!.layers.flatMap(({ layer, pieces }) => { const c = courses(job, layer); return c && pieces.length ? [{ layer, c, spans: spansOf(pieces, layer.joint) }] : []; }) })), climb = (s: Surface) => toRoom(s, [0, 1])[2] - toRoom(s, [0, 0])[2];
    const at = (z: number) => own.flatMap(({ surface: s, size, tile }) => {
      const b = bounds([s.outline]), up = (z - s.place.z) / climb(s), line = up > b.y0 && up < b.y1 ? guide(s.outline, [(b.x0 + b.x1) / 2, up], 0) : null;
      return !line ? [] : [{ surface: s, size, line, rows: tile.filter(t => t.spans.some(([low, high]) => low <= up && up <= high)).map(({ layer: l, c }) => {
        const above = (((c.z + l.joint / 2 * climb(s) - z) % c.pitch) + c.pitch) % c.pitch;
        return { name: l.name, above: above < ON || c.pitch - above < ON ? 0 : above };
      }) }];
    });
    const ends = own.map(({ surface: s }) => { const z = s.outline.map(p => toRoom(s, p)[2]); return [Math.min(...z), Math.max(...z)]; }), low = Math.min(...ends.map(e => e[0])), high = Math.max(...ends.map(e => e[1])), handy = low + Math.min(HANDY, (high - low) / 2);
    const heights = own.flatMap(({ surface: s, tile }) => tile.flatMap(({ layer: l, c }) => { const z = c.z + l.joint / 2 * climb(s), first = Math.ceil((low - z) / c.pitch); return Array.from({ length: Math.max(0, Math.floor((high - z) / c.pitch) - first + 1) }, (_, k) => z + (first + k) * c.pitch); }));
    const best = heights.map(z => { const on = at(z); return { on, size: on.reduce((n, w) => n + w.size, 0), start: on.flatMap(w => w.rows).filter(r => !r.above).length, off: Math.abs(z - handy) }; }).sort((p, q) => Math.sign(Math.round(q.size - p.size)) || q.start - p.start || p.off - q.off)[0];
    if (best && best.on.length > 1) for (const w of best.on) found.set(w.surface.id, { line: w.line, rows: w.rows, others: best.on.filter(o => o !== w).map(o => o.surface.name) });
  }
  return found;
}
