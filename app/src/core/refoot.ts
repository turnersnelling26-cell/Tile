// Heights on a wall count from its foot. After the foot was moved, as down to the rim of a tub, the wall is measured from its new one, so that every answer and every sheet names the same heights.
import { bounds, type Point, type Ring } from './geometry.ts';
import { COUNTED } from './compose.ts';
import type { Job, Layer, Recipe } from './job.ts';
import { toRoom } from './surface.ts';
import { tidy } from './units.ts';

/** The job with these walls measured from their own foot. Nothing moves in the room: tile, openings, prints and joints stay where they are. */
export function fromFoot(job: Job, walls: string[]): Job {
  const by = new Map(job.surfaces.flatMap(s => { const y = bounds([s.outline]).y0; return s.type === 'wall' && walls.includes(s.id) && Math.abs(y) > 0.05 ? [[s.id, y] as const] : []; })); if (!by.size) return job;
  const down = (d: number) => ([x, y]: Point): Point => [x, tidy(y - d)], ring = <T extends Ring | null>(r: T, d: number): T => r && r.map(down(d)) as T;
  const surfaces = job.surfaces.map(s => { const d = by.get(s.id); if (d === undefined) return s; const [x, y, z] = toRoom(s, [0, d]);
    return { ...s, outline: ring(s.outline, d), openings: s.openings.map(o => ({ ...o, outline: ring(o.outline, d) })), place: { ...s.place, x: tidy(x), y: tidy(y), z: tidy(z) }, movementJoints: s.movementJoints.map(j => j.runs === 'across' ? { ...j, at: tidy(j.at - d) } : j) }; });
  const layers = job.layers.map((l): Layer => { const d = by.get(l.surface); if (d === undefined) return l;
    if (l.type === 'field') return { ...l, origin: down(d)(l.origin), region: ring(l.region, d), ...l.kept ? { kept: { ...l.kept, region: ring(l.kept.region, d) } } : {} };
    if (l.type === 'border') { const s = l.strip; return { ...l, region: ring(l.region, d), strip: s && (s.upright ? { ...s, span: s.span && [tidy(s.span[0] - d), tidy(s.span[1] - d)] } : { ...s, at: tidy(s.at - d) }) }; }
    return { ...l, center: down(d)(l.center) }; });
  // Where a recipe counts its columns and rows from is noted on the surface too (compose.ts).
  const composed = job.composed?.map((r): Recipe => !r.shapes ? r : { ...r, shapes: Object.fromEntries(Object.entries(r.shapes).map(([k, s]) => {
    const on = COUNTED.test(k) && s.line?.length === 4 ? [...by].find(([id]) => k.replace(COUNTED, '') === id.replace(/[^A-Za-z0-9]/g, '_').slice(0, 60 - (k.length - k.replace(COUNTED, '').length))) : undefined;
    return on ? [k, { ...s, line: s.line!.map((p, i): Point => i < 3 ? [p[0], +(p[1] - on[1] / r.unit).toFixed(5)] : p) }] : [k, s]; })) });
  const prints = job.prints?.map(p => { const d = p.lies === 'across' ? by.get(job.layers.find(l => l.id === p.layers[0])?.surface ?? '') : undefined; return d === undefined ? p : { ...p, at: down(d)(p.at) }; });
  return { ...job, surfaces, layers, ...composed ? { composed } : {}, ...prints ? { prints } : {} };
}
