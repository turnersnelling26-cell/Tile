// A small, plain picture of composed walls side by side, as SVG text: made beside the screen (ComposeWallWorker.ts), so it knows nothing of the page.
import { bounds, type Ring } from '../core/geometry.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { layoutSurface, type Piece } from '../core/layout.ts';
import { motifFills } from '../core/motifs.ts';
import { toRoom } from '../core/surface.ts';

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

/** mm of the wall above the floor, and of the floor beyond the shower, that a picture of the whole room shows. */
const WALL = 1050, BEYOND = 420;
/** The room unfolded: the foot of a wall and, below it, everything that lies flat in front of it as seen from above, so that one sees how wall and floor meet. */
export function foldedSvg(job: Job, wall: string, /** The shower floor and its curb: some of the floor beyond is shown too. */ near: string[]): string {
  const s = job.surfaces.find(s => s.id === wall)!, b = bounds([s.outline]), w = b.x1 - b.x0, o = toRoom(s, [b.x0, b.y0]), [u, v, out] = [toRoom(s, [b.x0 + 1, b.y0]), toRoom(s, [b.x0, b.y0 + 1]), toRoom(s, [b.x0, b.y0], 1)].map(q => q.map((c, k) => c - o[k])), on = (p: number[], d: number[]) => d.reduce((n, c, k) => n + c * (p[k] - o[k]), 0);
  const tall = Math.min(WALL, b.y1 - b.y0), upOn = (x: Job['surfaces'][number]) => (r: Ring) => r.map(q => { const p = toRoom(x, q); return [on(p, u), tall - on(p, v)] as const; }), up = upOn(s);
  // The backs of niches in this wall, seen from the front.
  const backs = job.surfaces.filter(x => /niche-back/.test(x.id) && x.outline.every(q => { const p = toRoom(x, q), far = on(p, out), at = on(p, u); return far < 1 && far > -300 && at > -20 && at < w + 20; })).map(x => ({ x, at: upOn(x) }));
  const flat = job.surfaces.filter(x => x.id !== wall && Math.abs(x.place.tiltDeg) < 45 && x.type !== 'countertop').map(x => ({ x, at: (r: Ring) => r.map(q => { const p = toRoom(x, q); return [on(p, u), tall + Math.max(0, on(p, out))] as const; }), z: toRoom(x, x.outline[0])[2] })).filter(({ x, at }) => { const q = at(x.outline), h = q.map(p => p[0]); return job.layers.some(l => l.surface === x.id) && Math.min(...h) < w - 1 && Math.max(...h) > 1; }).sort((p, q) => p.z - q.z);
  const reach = (ids: typeof flat) => Math.max(tall, ...ids.flatMap(f => f.at(f.x.outline).map(p => p[1]))), first = reach(flat.filter(f => near.includes(f.x.id))), h = Math.min(reach(flat), first > tall ? first + BEYOND : tall + 2 * BEYOND);
  const path = (r: readonly (readonly [number, number])[]) => 'M' + r.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L') + 'Z', parts: string[] = [];
  for (const { x, at } of [{ x: s, at: up }, ...backs, ...flat]) {
    const by = new Map<string, string[]>(), put = (c: string, d: string) => { let l = by.get(c); if (!l) by.set(c, l = []); l.push(d); }, field = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === x.id);
    for (const l of layoutSurface(job, x.id).layers) for (const p of l.pieces) {
      const outer = at(p.shape.outer); if (outer.every(q => q[1] < 0 || q[1] > h || q[0] < 0 || q[0] > w) || x === s && outer.every(q => q[1] > tall + 1)) continue;
      put(p.material.color, [p.shape.outer, ...p.shape.holes].map(r => path(at(r))).join('')); if (p.material.motif) for (const [c, fill] of motifFills(p.material, [p]) ?? []) put(c, fill.map(q => [q.outer, ...q.holes].map(r => path(at(r))).join('')).join(''));
    }
    parts.push(`<g fill-rule="evenodd"><path fill="${job.materials.find(m => m.id === field?.grout)?.color ?? x.color}" d="${path(at(x.outline))}"/>${[...by].map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join('')}</g>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(w)} ${Math.round(h)}">${parts.join('')}<path d="M0 ${Math.round(tall)}H${Math.round(w)}" stroke="#000" stroke-opacity=".35" stroke-width="9"/></svg>`;
}
