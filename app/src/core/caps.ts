// Ceramic trim that covers a part of the wall itself, such as a chair rail or bullnose on top of a wainscot: where it is, how high its face is and how it looks.
// A metal profile stands beside the tile and shows a hair of itself; a cap takes the place of the last few inches of tile.
import { intersect, subtract, bounds, type Poly } from './geometry.ts';
import type { Job, Material, Surface } from './job.ts';
import type { LayerPieces, SurfaceLayout } from './layout.ts';
import { beside, edgeAt, freeEnds, meetings, metBy, sidesOf, sideWhere, stretchesOf, type Side } from './sides.ts';
import { tileable } from './surface.ts';
import { formatLength } from './units.ts';

/** The gray of a strip whose color is not known. */
export const NO_COLOR = '#b9bcbd';
/** Whether it covers a part of the wall. */
export const isCap = (m: Material | undefined): m is Material & { covers: number } => m?.type === 'strip' && !!m.covers;
export type Cap = { side: Side; shapes: Poly[]; material: Material; /** Its own, or where its maker names none that of the tile it ends: such trim is ordered by the color of the tile. */ color: string; finish: Material['finish'] };
/** The caps along the free edges of a surface, as high as their face and just inside the edge. Where two meet in a corner the first one goes through. */
export function capsOn(job: Job, s: Surface): Cap[] {
  if (s.type === 'floor' || !s.edges.some(e => e.free && e.strips.length)) return [];
  const caps = sidesOf(s).flatMap(side => { const e = edgeAt(side), material = e.free && e.laps === null ? job.materials.find(m => e.strips.includes(m.id) && isCap(m)) : undefined; return isCap(material) ? [{ side, material }] : []; }); if (!caps.length) return [];
  const tile = job.materials.find(m => m.id === job.layers.flatMap(l => l.surface === s.id && l.type === 'field' ? [l.material] : [])[0]), bare = tileable(s), taken: Poly[] = [];
  return caps.map(({ side, material }) => {
    const unsaid = material.color === NO_COLOR && tile, shapes = subtract(intersect(stretchesOf(side).map(([from, to]) => beside(side, 0, material.covers, from, to)), bare), taken); taken.push(...shapes);
    return { side, shapes, material, color: unsaid ? tile.color : material.color, finish: unsaid ? tile.finish : material.finish };
  });
}
/** The same as areas that no tile is laid on. */
export const underCaps = (job: Job, s: Surface): Poly[] => capsOn(job, s).flatMap(c => c.shapes);

/** mm: our own limit for how high a course can be and still be a cap, not a panel. */
const CAP_HIGH = 200;
/** Whether a layer is a course along the free top of the tile of a wall, with the other layer under it. A cap stands out from the tile below it: that is what it is for. */
export function crowns(job: Job, s: Surface, upper: LayerPieces, lower: LayerPieces): boolean {
  if (s.type === 'floor' || !upper.room.length || !lower.room.length || Math.abs(s.place.tiltDeg - 90) > 20) return false;
  const a = bounds([upper.room.flatMap(p => p.outer)]), b = bounds([lower.room.flatMap(p => p.outer)]);
  if (a.y1 - a.y0 > CAP_HIGH || a.x1 - a.x0 < a.y1 - a.y0 || b.y1 > a.y0 + Math.max(upper.layer.joint, lower.layer.joint) + 2) return false;
  const top = sidesOf(s).filter(x => !x.opening && sideWhere(x) === 'top' && Math.abs(x.a[1] - a.y1) < 10 && Math.min(x.a[0], x.b[0]) < a.x1 && Math.max(x.a[0], x.b[0]) > a.x0);
  if (!top.length) return freeEnds(job, upper.layer).some(e => sideWhere(e.side) === 'top');
  const all = top.every(x => edgeAt(x).free) ? [] : meetings(job);
  return top.every(x => edgeAt(x).free || !metBy(x, all).length);
}
/** Said of a cap that is laid as a course of its own: no fault, but its lower edge shows. */
export function capNotes(job: Job, s: Surface, layout: SurfaceLayout | null): string[] {
  const laid = layout?.layers.filter(l => l.pieces.length) ?? [], out = (l: LayerPieces) => l.depth + l.layer.bed, step = (n: number) => formatLength(n, job.units);
  return [...laid.flatMap(a => laid.flatMap(b => a !== b && out(a) - out(b) > job.rules.maxStep + 0.01 && crowns(job, s, a, b) ? [`${a.layer.name} stands ${step(out(a) - out(b))} out over ${b.layer.name}, as a cap does. Its lower edge shows: see that it is glazed or finished.`] : [])),
    ...[...new Set(capsOn(job, s).filter(c => !c.material.thickness).map(c => c.material))].map(m => `How thick ${m.name} is, its source does not say, so it is drawn level with the tile. Ask its maker how far it stands out.`)];
}
