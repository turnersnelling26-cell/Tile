// Field tile that starts again with whole rows past a straight strip, instead of running on behind it. It becomes two layers of the same tile.
import { inlayFill, onRow } from './border.ts';
import { isWall } from './courses.ts';
import { bounds, intersect, poly, rect, type Ring } from './geometry.ts';
import { newId, type BorderLayer, type FieldLayer, type Job, type Layer } from './job.ts';
import { evenly } from './mix.ts';
import { findSurface, toRoom } from './surface.ts';
import { tidy } from './units.ts';

const axis = (l: BorderLayer) => l.strip!.upright ? 0 : 1;
/** Where a field that starts again has its first row, and where its area begins: behind the strip, so that nothing shows between the two. */
function start(l: BorderLayer, f: FieldLayer): { row: number; edge: number } {
  const far = l.strip!.at + l.width;
  return { row: tidy(far - (inlayFill(l) ? l.joint / 2 : 0) + f.joint), edge: tidy(Math.max(l.strip!.at + 0.5, Math.min(far - l.width / 2, far - f.edgeJoint - 0.5))) };
}
/** The field that shows just past a strip: above a level one, to the right of an upright one. `own` when it begins there already. Null when
 *  the strip ends on the way, or no row of that field runs along it. */
export function pastStrip(job: Job, l: BorderLayer): { field: FieldLayer; own: boolean } | null {
  if (!l.strip || l.strip.span) return null;
  const i = axis(l), far = l.strip.at + l.width, b = bounds([findSurface(job, l.surface).outline]), row = poly(i ? rect(b.x0, far + 1, b.x1 - b.x0, 1) : rect(far + 1, b.y0, 1, b.y1 - b.y0));
  const field = job.layers.slice(0, job.layers.indexOf(l)).findLast((x): x is FieldLayer => x.type === 'field' && x.surface === l.surface && (!x.region || intersect([poly(x.region)], [row]).length > 0));
  if (!field || onRow(l, field, job.materials.find(m => m.id === field.material)!) === null) return null;
  const from = field.region && Math.min(...field.region.map(p => p[i]));
  return { field, own: from !== null && from > l.strip.at && from < far };
}

/** Starts the field again past one strip. */
function restart(job: Job, l: BorderLayer): Layer[] {
  const past = pastStrip(job, l);
  if (!past) return job.layers;
  const { field: f, own } = past, i = axis(l), { row, edge } = start(l, f), b = bounds([f.region ?? findSurface(job, l.surface).outline]), origin: FieldLayer['origin'] = i ? [f.origin[0], row] : [row, f.origin[1]];
  const half = poly(i ? rect(b.x0, edge, b.x1 - b.x0, b.y1 - edge) : rect(edge, b.y0, b.x1 - edge, b.y1 - b.y0)), region: Ring = f.region ? intersect([poly(f.region)], [half])[0].outer : half.outer;
  if (own) return job.layers.map(x => x === f ? { ...f, origin } : x);
  const next: FieldLayer = { ...evenly(f), id: newId(f.id, job.layers.map(x => x.id)), name: `${f.name}, ${i ? 'above' : 'right of'} ${l.name}`, region, origin };
  return job.layers.flatMap(x => x === f ? [f, next] : [x]);
}
/** The strips that run on round the room at the height of this one, with itself first. */
export function sameHeight(job: Job, l: BorderLayer): BorderLayer[] {
  const height = (x: BorderLayer) => toRoom(findSurface(job, x.surface), [0, x.strip!.at])[2], level = (x: BorderLayer) => x.strip !== null && !x.strip.upright && isWall(findSurface(job, x.surface));
  return [l, ...(level(l) ? job.layers.filter((x): x is BorderLayer => x !== l && x.type === 'border' && level(x) && Math.abs(height(x) - height(l)) < 1 && Math.abs(x.width - l.width) < 0.01) : [])];
}
/** Starts the tile again past a strip, and past those that run on from it on other walls, so that the rows above still meet in the corners. */
export const startAgain = (job: Job, l: BorderLayer): Layer[] => sameHeight(job, l).reduce((layers, x) => restart({ ...job, layers }, layers.find(y => y.id === x.id) as BorderLayer), job.layers);
/** Whether `startAgain` would change anything. */
export const canStartAgain = (job: Job, l: BorderLayer): boolean => sameHeight(job, l).some(x => { const p = pastStrip(job, x); return p !== null && (!p.own || Math.abs(p.field.origin[axis(x)] - start(x, p.field).row) > 0.01); });

/** Changes a border. Tile that starts again past it goes along when it is moved or gets another width. */
export function changeBorder(job: Job, l: BorderLayer, patch: Partial<BorderLayer>): Layer[] {
  const next = { ...l, ...patch }, past = pastStrip(job, l), layers = job.layers.map(x => x === l ? next : x);
  if (!past?.own || !next.strip || next.strip.span || next.strip.upright !== l.strip!.upright) return layers;
  const { field: f } = past, i = axis(l), from = Math.min(...f.region!.map(p => p[i])), to = Math.max(...f.region!.map(p => p[i])), { row, edge } = start(next, f);
  if (edge >= to - 1) return layers; // it was moved past the end of that tile
  const at = (p: Ring[number], v: number): Ring[number] => i ? [p[0], v] : [v, p[1]];
  return layers.map(x => x === f ? { ...f, origin: at(f.origin, row), region: f.region!.map(p => Math.abs(p[i] - from) < 0.01 ? at(p, edge) : p) } : x);
}
