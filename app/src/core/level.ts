// Whether tile will lie level with even joints: how much the tiles differ in size and flatness, long tile in running bond, and layers of different
// thickness side by side. The limits are the user's own (`rules`); where their starting values come from is told in job.ts.
import { crowns } from './caps.ts';
import { cutFrom, isTile, type Job, type Layer, type Material, type Surface } from './job.ts';
import { area, intersect, offset } from './geometry.ts';
import type { LayerPieces, SurfaceLayout } from './layout.ts';
import { formatLength } from './units.ts';

/** How far a row moves, as the shorter way round: 0.7 of a tile is 0.3 the other way. 0 where the pattern has no such rows. */
export const rowShift = (l: Layer): number => { const f = (l.type === 'field' && l.pattern.type === 'running-bond' ? l.pattern.offset : l.type === 'field' && l.pattern.type === 'random-bond' ? l.pattern.most : l.type === 'border' && l.fill.type === 'tile' ? l.fill.offset : 0) % 1; return Math.min(f, 1 - f); };
/** The step between two edges (mm) that comes from bowed tile alone: the end of one lies beside a place `shift` along the next. Taken as an even
 *  curve from end to end, which is our own estimate. */
export const stepFromBow = (bow: number, shift: number): number => 4 * shift * (1 - shift) * bow;

const listed = (all: string[]): string => all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0];
/** How far the faces of a layer stand off the bare surface (mm). */
const face = (l: LayerPieces) => l.depth + l.layer.bed;
const touching = (a: LayerPieces, b: LayerPieces) => area(intersect(offset(a.room, Math.max(a.layer.joint, b.layer.joint) + 1), b.room)) > 1;

/** What to expect of joints and level faces on a surface, in words for the user. */
export function levelProblems(job: Job, layout: SurfaceLayout): string[] {
  const on = job.surfaces.find(s => s.id === layout.layers[0]?.layer.surface);
  const out: string[] = [], { jointPerSpread, longTile, longOffset, maxStep } = job.rules, len = (n: number) => formatLength(n, job.units);
  for (const { layer: l } of layout.layers) {
    if (l.type !== 'field' && !(l.type === 'border' && l.fill.type === 'tile')) continue; // pieces cut from larger stone take their size from the cut
    const shift = rowShift(l);
    for (const m of cutFrom(l).map(id => job.materials.find(x => x.id === id)!)) {
      const least = (m.spread.size ?? 0) * jointPerSpread;
      if (l.joint < least - 0.01) out.push(`${l.name}: ${m.name} differs by up to ${len(m.spread.size!)} in size, and your limit asks for a joint of ${jointPerSpread} times that, ${len(least)}. It is ${len(l.joint)}.`);
      const across = l.type === 'border' && l.fill.type === 'tile' && l.fill.across, long = m.size[across ? 1 : 0];
      if (shift > longOffset + 0.005 && long > longTile + 0.01) out.push(`${l.name}: rows of ${m.name} move by ${l.type === 'field' && l.pattern.type === 'random-bond' ? 'up to ' : ''}${Math.round(shift * 100)}%. For tile over ${len(longTile)} long your limit is ${Math.round(longOffset * 100)}%, because the bow of long tile makes edges stand out. Ask the tile's maker, or change the pattern.`);
      const step = stepFromBow(m.spread.bow ?? 0, shift);
      if (step > maxStep + 0.01) out.push(`${l.name}: ${m.name} is up to ${len(m.spread.bow!)} out of flat, so with these rows some edges can stand about ${len(step)} apart, before any unevenness of the setting. Your limit is ${len(maxStep)}.`);
    }
  }
  for (const { layer: l, pieces } of layout.layers) if (l.type === 'field' || (l.type === 'border' && l.fill.type === 'tile')) {
    const used = [...new Set(pieces.map(p => p.material))].sort((a, b) => b.thickness - a.thickness), step = (m: Material) => used[0].thickness - m.thickness, thin = used.filter(m => step(m) > maxStep + 0.01).reverse(), alike = new Set(thin.map(m => len(step(m)))).size === 1;
    if (thin.length) out.push(`${l.name}: ${listed(thin.map(m => alike ? m.name : `${m.name} (${len(step(m))})`))} ${thin.length > 1 ? 'are' : 'is'} ${alike ? `${len(step(thin[0]))} ` : ''}thinner than ${used[0].name}. Bed each thinner tile that much thicker, or its face lies lower.`);
  }
  const laid = layout.layers.filter(l => l.pieces.length);
  laid.forEach((a, i) => laid.slice(i + 1).forEach(b => {
    const step = face(a) - face(b);
    if (Math.abs(step) > maxStep + 0.01 && touching(a, b) && !(on && (step > 0 ? crowns(job, on, a, b) : crowns(job, on, b, a)) /* capNotes says it */)) out.push(`${(step > 0 ? a : b).layer.name} stands ${len(Math.abs(step))} proud of ${(step > 0 ? b : a).layer.name} next to it. Under Setting, bed the lower one thicker, or leave it if it is meant to stand out.`);
  }));
  return out;
}

/** The layers of a surface bedded so that all faces are level with the one that stands out most now. */
export function levelled(job: Job, s: Surface): Layer[] {
  const depth = (l: Layer) => Math.max(...cutFrom(l).map(id => job.materials.find(m => m.id === id)!.thickness)), own = job.layers.filter(l => l.surface === s.id), top = Math.max(...own.map(l => depth(l) + l.bed));
  return job.layers.map(l => own.includes(l) ? { ...l, bed: Math.min(100, +(top - depth(l)).toFixed(6)) } : l);
}
/** What is known of how even a tile is, in words. */
export const evenness = (m: Material, units: Job['units']): string | null => !isTile(m) || (m.spread.size === null && m.spread.bow === null) ? null
  : [m.spread.size === null ? '' : `size differs by up to ${formatLength(m.spread.size, units)}`, m.spread.bow === null ? '' : `up to ${formatLength(m.spread.bow, units)} out of flat`].filter(Boolean).join(', ');
