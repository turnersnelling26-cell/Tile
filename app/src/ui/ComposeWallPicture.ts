// A small, plain picture of composed walls side by side, as SVG text: made beside the screen (ComposeWallWorker.ts), so it knows nothing of the page.
import { bounds, type Ring } from '../core/geometry.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { layoutSurface, type Piece } from '../core/layout.ts';
import { motifFills } from '../core/motifs.ts';

export type Bare = { w: number; h: number; grout: string; walls: { d: string; pieces: { layer: string; p: Piece; at: (r: Ring) => string }[] }[] };
/** The walls as they are laid, before any color is chosen: this part takes the time, and is the same for every picture. */
export function bareWalls(job: Job, ids: string[]): Bare {
  let x = 0, h = 0; const plain: Job = { ...job, layers: job.layers.map(l => l.type === 'field' && ids.includes(l.surface) ? { ...l, swaps: [], mix: null, turns: undefined } as FieldLayer : l) }, tall = Math.max(...ids.map(id => { const b = bounds([job.surfaces.find(s => s.id === id)!.outline]); return b.y1 - b.y0; }));
  const walls = ids.map(id => {
    const s = job.surfaces.find(s => s.id === id)!, b = bounds([s.outline]), x0 = x, at = (r: Ring) => 'M' + r.map(([a, c]) => `${Math.round(a - b.x0 + x0)} ${Math.round(tall - c + b.y0)}`).join('L') + 'Z';
    x += b.x1 - b.x0 + 12; h = tall; return { d: at(s.outline) + s.openings.map(o => at(o.outline)).join(''), pieces: layoutSurface(plain, id).layers.flatMap(l => l.layer.type === 'field' ? l.pieces.map(p => ({ layer: l.layer.id, p, at })) : []) };
  }), field = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === ids[0]);
  return { w: Math.max(1, x - 12), h, grout: job.materials.find(m => m.id === field?.grout)?.color ?? '#bbb', walls };
}
/** The picture that these layers and materials make of it. */
export function pictureSvg(bare: Bare, layers: Job['layers'], materials: Material[]): string {
  const find = new Map(materials.map(m => [m.id, m])), by = new Map<string, string[]>(), put = (c: string, d: string) => { let l = by.get(c); if (!l) by.set(c, l = []); l.push(d); };
  const told = new Map(layers.flatMap(l => l.type === 'field' ? [[l.id, { swaps: new Map(l.swaps.map(s => [s.tile, s.material])), turns: new Map(l.turns?.map(t => [t.tile, t.turn])) }] as const] : [])), faces: string[] = [];
  for (const w of bare.walls) for (const { layer, p, at } of w.pieces) {
    const own = told.get(layer), m = find.get(own?.swaps.get(p.tile) ?? '') ?? p.material; put(m.color, [p.shape.outer, ...p.shape.holes].map(at).join(''));
    if (m.motif) for (const [c, on] of motifFills(m, [{ ...p, turn: own?.turns.get(p.tile) ?? 0 }]) ?? []) faces.push(`<path fill="${c}" d="${on.map(q => [q.outer, ...q.holes].map(at).join('')).join('')}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(bare.w)} ${Math.round(bare.h)}"><g fill-rule="evenodd"><path fill="${bare.grout}" d="${bare.walls.map(w => w.d).join('')}"/>${[...by].map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join('')}${faces.join('')}</g></svg>`;
}
