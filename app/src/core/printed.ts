// Cut or printed: the same drawing of an inlay, mosaic or border, made as printed tile in place of cut stone, and back again.
//
// The drawing stays the one source. Printed, its layer is taken out of the job and kept whole inside the picture (`artwork.from`); field tile takes its place, and the picture lies on that like any
// other (prints.ts). Cut again, the layer goes back where it was, and the job file is the same as before.
import { area, bounds, intersect, offset, poly, rect, rotate, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import { inlayOutline } from './inlay.ts';
import { cutFrom, isDrawing, isTile, newId, type Artwork, type FieldLayer, type Job, type Layer, type Material, type Print, type StoneSource, type Surface } from './job.ts';
import { layAnew, layerAreas, layoutSurface } from './layout.ts';
import { usedBy } from './library.ts';
import { decorated, tidyPrints } from './prints.ts';
import { newField, newJob, newMaterial, newSurface, PLACEHOLDER } from './starter.ts';
import { formatLength, inches } from './units.ts';
import { plural } from './words.ts';
import { hash } from './veins.ts';
import { colorGap } from './wear.ts';

/** What can be printed: anything cut to a drawing. A border of plain tile has none. */
export const canPrint = (l: Layer): boolean => isDrawing(l) || l.type === 'border' && l.fill.type === 'inlay';
export const isPrintedStone = (a: Artwork): a is Artwork & { from: StoneSource } => !!a.from;
/** The cut work printed on a layer of field tile, if there is any. */
export const printedOn = (job: Job, layer: string): Print | null => (job.prints ?? []).find(p => p.layers.includes(layer) && !!job.artworks!.find(a => a.id === p.art)?.from) ?? null;

/** One piece of the drawing as it is painted. */
export type Cell = { shape: Poly; /** Its own outline, before the line round it: what its place on the slab goes by. */ whole: Ring; tile: string; material: Material };
const cellsOf = new WeakMap<StoneSource, { cells: Cell[]; ground: Poly[] }>();
/** A job with nothing but this drawing on a surface without openings: what is cut away there depends on the tile and not on the picture. */
function alone(f: StoneSource): { job: Job; surface: string } {
  const b = f.box, far = 10, drawing = isDrawing(f.layer), outline: Ring = drawing ? rect(b[0] - far, b[1] - far, b[2] - b[0] + 2 * far, b[3] - b[1] + 2 * far) : f.outline;
  const s: Surface = { ...newSurface(f.layer.surface, 'Drawing', 'wall', 1000, 1000), outline }, job = newJob('print', 'Print', 'mm');
  return { surface: s.id, job: { ...job, surfaces: [s], materials: f.stones, layers: [{ ...f.layer, mortar: null, ...drawing ? { edgeJoint: 0 } : {} } as Layer] } };
}
/** Every piece of the drawing on its surface (mm, y up), grown or shrunk to the line that is wanted between them, and the area they lie in together. */
export function printCells(f: StoneSource): { cells: Cell[]; ground: Poly[] } {
  const had = cellsOf.get(f); if (had) return had;
  const { job, surface } = alone(f), layer = job.layers[0], pieces = layAnew(job, surface).layers[0]?.pieces ?? [], joint = (layer as { joint: number }).joint, grow = f.line ? (joint - f.line.width) / 2 : joint / 2 + 0.15;
  const cells = pieces.flatMap((p): Cell[] => (Math.abs(grow) < 0.01 ? [p.shape] : offset([p.shape], grow)).map(shape => ({ shape, whole: p.whole, tile: p.tile, material: p.material })));
  const made = { cells, ground: groundOf(job, layer) }; cellsOf.set(f, made); return made;
}
/** All that a drawing covers, its rim included. */
const groundOf = (job: Job, layer: Layer): Poly[] => isDrawing(layer) ? [poly(inlayOutline(layer))] : layerAreas(job, layer.surface).get(layer)?.grouted ?? [];

const lit = (hex: string, by: number) => `#${[1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 + by)))).toString(16).padStart(2, '0')).join('')}`;
const n = (v: number) => String(Math.round(v * 100) / 100), pathOf = (p: Poly, [x, , , y]: StoneSource['box']) => [p.outer, ...p.holes].map(r => `M${r.map(q => `${n(q[0] - x)} ${n(y - q[1])}`).join('L')}Z`).join('');
/** The drawing in plain colors, which is what the job keeps of it: exact, small, and good for tracing. The veins are painted when they are needed (make/stonePaint.ts). */
function plainSvg(f: StoneSource): string {
  const { cells, ground } = printCells(f), [w, h] = [f.box[2] - f.box[0], f.box[3] - f.box[1]], back = f.line?.color ?? cells[0]?.material.color ?? '#ffffff', by = Map.groupBy(cells, c => c.material.color);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none" data-look="${f.look}"><path fill="${back}" fill-rule="evenodd" d="${ground.map(p => pathOf(p, f.box)).join('')}"/>${[...by].map(([color, own]) => own.map(c => `<path fill="${lit(color, c.material.variation / 400 * (hash(`${f.layer.id}:${c.tile}`) % 5 / 2 - 1))}" fill-rule="evenodd" d="${pathOf(c.shape, f.box)}"/>`).join('')).join('')}</svg>`;
}

export type PrintAsk = { /** A tile of the job to print on, or the side of a square blank (mm). */ tile?: string | number; /** Between the tiles (mm). */ joint?: number; /** A grout of the job between the tiles; the one that hides them best when left out. */ grout?: string; look?: 'stone' | 'plain'; line?: { color?: string; width?: number } | null };
/** Blanks as they are sold for painting and firing in the US, in inches. */
export const BLANKS = [4.25, 6, 8, 12];
const TILE_JOINT = inches(1 / 16);
const blankOf = (side: number, have: Material[], units: Job['units']): Material => {
  const size = `${formatLength(side, units, false)} x ${formatLength(side, units)}`, name = `White tile to print on, ${size}`;
  return have.find(m => m.name === name && m.size[0] === side && isTile(m)) ?? { ...newMaterial('tile'), id: newId(`blank ${size}`, have.map(m => m.id)), name, type: 'tile', shape: 'rectangle', size: [side, side], thickness: inches(1 / 4), color: '#f5f3ee', finish: 'gloss', variation: 0, veins: { amount: 0, clouds: 0, spacing: 90, color: '#f5f3ee' }, verified: false, source: PLACEHOLDER };
};
/** The parts of an area as outlines without holes, because field tile covers one outline: a frame comes apart into its sides. */
function partsOf(ground: Poly[]): Ring[] {
  return ground.flatMap(p => {
    if (!p.holes.length) return [p.outer];
    const b = bounds([p.outer]), hole = bounds(p.holes), cut = [[b.x0, hole.x0], [hole.x0, hole.x1], [hole.x1, b.x1]].flatMap(([x0, x1]) => intersect([p], [poly(rect(x0, b.y0, x1 - x0, b.y1 - b.y0))]));
    return cut.map(q => q.outer);
  }).filter(r => area([poly(r)]) > 100);
}
/** Where the tile starts: whole tiles first, then cuts of half a tile or more (narrow ones at both sides look like a mistake), and of two that are as good the one whose joints keep off the lines of the drawing. */
function startOf(box: Box, side: Point, joint: number, turn: number, mid: Point, cells: Cell[]): Point {
  const step: Point = [side[0] + joint, side[1] + joint], size = [box.x1 - box.x0, box.y1 - box.y0];
  // In the drawing's own directions, from its middle.
  const edges = cells.flatMap(c => c.shape.outer.map((p, i, r): [Point, Point] => [rotate(p, -turn, mid), rotate(r[(i + 1) % r.length], -turn, mid)]));
  const along = (axis: 0 | 1, at: number): number => { let sum = 0; for (const [a, b] of edges) { const off = Math.abs(a[axis] - b[axis]), long = Math.abs(a[1 - axis] - b[1 - axis]); if (long < 4 * off || long < 3) continue; const k = ((a[axis] + b[axis]) / 2 - at + joint / 2) / step[axis]; if (Math.abs(k - Math.round(k)) * step[axis] < 3) sum += long; } return sum; };
  const best = (axis: 0 | 1): number => {
    const low = axis ? box.y0 : box.x0, long = size[axis], s = step[axis], tries = [low, low + long / 2 - side[axis] / 2, low + long / 2 + joint / 2].map(at => {
      const first = ((at - low) % s + s) % s, left = first < 0.6 ? side[axis] : first - joint, end = ((long - first) % s + s) % s, right = end < 0.6 || end > side[axis] - 0.6 ? side[axis] : end; return { at, cut: Math.min(left, right), cuts: Number(left < side[axis] - 0.6) + Number(right < side[axis] - 0.6), near: along(axis, at) };
    });
    const whole = tries.filter(t => !t.cuts); if (whole.length) return whole[0].at;
    const wide = tries.filter(t => t.cut >= Math.min(side[axis] / 2, Math.max(...tries.map(t => t.cut)) - 0.1)); return wide.toSorted((a, b) => a.near - b.near || b.cut - a.cut)[0].at;
  };
  return [best(0), best(1)];
}

/** What a printed one says of itself. */
export const NOT_STONE = 'Printed tile, not stone: a picture of the design on the face of ceramic tile. The lines between its pieces are printed too; the real joints are those of the tile.';

/** The grout of the job that shows least over a picture, going by how much of each stone is in it. The grout of the cut design was chosen to draw the lines between its
 *  pieces; between printed tiles it would lay a grid over them. That one stays unless another is clearly nearer. */
function quietest(job: Job, own: Material, cells: Cell[]): Material {
  const by = new Map<string, number>(); for (const c of cells) by.set(c.material.color, (by.get(c.material.color) ?? 0) + area([c.shape]));
  const far = (m: Material) => [...by].reduce((t, [color, a]) => t + a * colorGap(m.color, color), 0) / ([...by.values()].reduce((t, a) => t + a, 0) || 1);
  const best = job.materials.filter(m => m.type === 'grout').toSorted((a, b) => far(a) - far(b))[0]; return best && far(best) < far(own) - 5 ? best : own;
}
/** Makes a cut design as printed tile. */
export function printInstead(was: Job, id: string, ask: PrintAsk = {}): { job: Job; print: string; said: string[] } {
  const index = was.layers.findIndex(l => l.id === id), layer = was.layers[index]; if (!layer) throw new Error(`There is no layer “${id}”.`);
  if (!canPrint(layer)) throw new Error(`${layer.name} is ${layer.type === 'field' ? 'field tile' : 'a border of plain tile'}, with no drawing to print. A picture or pattern can lie on it instead.`);
  const surface = was.surfaces.find(s => s.id === layer.surface)!, ground = groundOf(was, layer); if (!ground.length) throw new Error(`${layer.name} covers nothing here, so there is nothing to print.`);
  const all = bounds(ground.map(p => p.outer)), box: StoneSource['box'] = [all.x0, all.y0, all.x1, all.y1], said: string[] = [], turn = isDrawing(layer) ? layer.rotationDeg : 0;
  let tile: Material;
  if (typeof ask.tile === 'string') { const m = was.materials.find(m => m.id === ask.tile); if (!m || !isTile(m) || m.shape !== 'rectangle') throw new Error(`“${ask.tile}” is not a rectangular tile of this job.`); tile = m; }
  else {
    // Along a border, the blank that leaves the least to cut off its width; else 6 in, the size blanks are sold in most.
    const band = layer.type === 'border' ? layer.width : null, side = ask.tile ?? inches(band === null ? 6 : BLANKS.toSorted((a, b) => over(band, inches(a)) - over(band, inches(b)) || b - a)[0]);
    if (!(side >= 25 && side <= 1200)) throw new Error('The tile to print on has to be between 1 in and 4 ft.'); tile = blankOf(side, was.materials, was.units);
  }
  const fresh = !was.materials.includes(tile), joint = ask.joint ?? TILE_JOINT, grout = was.materials.find(m => m.id === layer.grout)!;
  const from: StoneSource = { layer, index, stones: [...cutFrom(layer), layer.grout].map(m => was.materials.find(x => x.id === m)!), outline: surface.outline, box, look: ask.look ?? 'stone', line: ask.line === null ? null : { color: ask.line?.color ?? grout.color, width: ask.line?.width ?? Math.max(0.1, layer.joint) }, blank: fresh || was.artworks?.some(a => a.from?.blank === tile.id) ? tile.id : null };
  const { cells } = printCells(from); if (!cells.length) throw new Error(`${layer.name} has no pieces, so there is nothing to print.`);
  const between = ask.grout === undefined ? quietest(was, grout, cells) : was.materials.find(m => m.id === ask.grout && m.type === 'grout'); if (!between) throw new Error(`“${ask.grout}” is not a grout of this job.`);
  const mid: Point = [(all.x0 + all.x1) / 2, (all.y0 + all.y1) / 2], flat = turn % 360 ? bounds(ground.map(p => p.outer.map(q => rotate(q, -turn, mid)))) : all, start = startOf(flat, tile.size as Point, joint, turn, mid, cells), origin = turn % 360 ? rotate(start, turn, mid) : start;
  const rings = partsOf(ground), ids: string[] = [], fields = rings.map((region, i): FieldLayer => {
    const own = i ? newId(`${layer.id}-${i + 1}`, [...was.layers.map(l => l.id), ...ids]) : layer.id; ids.push(own);
    return { ...newField(own, rings.length > 1 ? `${layer.name}, part ${i + 1}` : layer.name, layer.surface, tile.id, between.id), region, mortar: layer.mortar, bed: layer.bed, pattern: { type: 'grid' }, joint, edgeJoint: rings.length > 1 ? joint / 2 : layer.edgeJoint, origin, rotationDeg: turn };
  });
  const name = `${layer.name}, printed`, shown = plainSvg(from), art: Artwork = { id: newId(name, (was.artworks ?? []).map(a => a.id)), name, kind: 'svg', data: shown, size: [+n(box[2] - box[0]), +n(box[3] - box[1])], source: 'The design of this job, painted by this app', spots: [], from };
  const print: Print = { id: newId(name, (was.prints ?? []).map(p => p.id)), name, art: art.id, layers: ids, lies: 'across', at: [box[0], box[1]], size: [box[2] - box[0], box[3] - box[1]], turnDeg: 0, crop: [0, 0, 1, 1], repeat: 'none', joints: 'hide', tiles: null, turns: [[0]], method: null };
  const job: Job = { ...was, materials: fresh ? [...was.materials, tile] : was.materials, layers: was.layers.flatMap(l => l === layer ? fields : [l]), artworks: [...was.artworks ?? [], art], prints: [...was.prints ?? [], print] };
  const tiles = fields.flatMap(l => decorated(job, print, l));
  said.push(`${layer.name} is now printed on ${plural(tiles.length, 'tile')} of ${formatLength(tile.size[0], was.units)} x ${formatLength(tile.size[1], was.units)}${tiles.some(t => t.piece.cut) ? `, ${tiles.filter(t => t.piece.cut).length} of them cut` : ''}, in place of ${plural(layoutSurface(was, layer.surface).layers.find(l => l.layer === layer)?.pieces.length ?? 0, 'cut piece')}. The drawing is kept, and it can be cut from stone again at any time.`, NOT_STONE);
  const dark = (hex: string) => [1, 3, 5].reduce((t, i) => t + parseInt(hex.slice(i, i + 2), 16), 0) / 3; if (between !== grout) said.push(`Between the tiles goes ${between.name}, which shows least over this picture; the printed lines keep the color of ${grout.name}.`); else if (dark(between.color) < 110) said.push(`The real joints are filled with ${between.name}, so a dark grid lies over the picture. A grout near the color of the ground hides it better.`);
  if (fresh) said.push('The white tile is a stand-in: choose a real blank that suits the way it is made.');
  return { job, print: print.id, said };
}
/** Layers that were just laid made as printed tile at once, for a design that is chosen printed from the start. */
export function printNew(job: Job, laid: string[], ask: PrintAsk = {}): { job: Job; prints: string[]; said: string[] } {
  const prints: string[] = [], said: string[] = []; let now = job;
  for (const l of job.layers) if (laid.includes(l.id) && canPrint(l)) { const made = printInstead(now, l.id, ask); now = made.job; prints.push(made.print); said.push(...made.said.filter(s => !said.includes(s))); }
  return { job: now, prints, said };
}
const over = (band: number, side: number) => { const k = Math.max(1, Math.ceil((band + TILE_JOINT - 0.8) / (side + TILE_JOINT))); return k * (side + TILE_JOINT) - TILE_JOINT - band; };

/** What a printed design was made with, to make it again with something changed. */
export function askOf(job: Job, print: string): PrintAsk {
  const p = job.prints!.find(p => p.id === print)!, f = job.artworks!.find(a => a.id === p.art)!.from!, l = job.layers.find(l => l.id === p.layers[0]) as FieldLayer, m = job.materials.find(m => m.id === l.material)!;
  return { tile: f.blank === m.id ? m.size[0] : m.id, joint: l.joint, grout: l.grout, look: f.look, line: f.line };
}
/** Cuts a printed design from its stones again: the layer as it was, where it was. What was chosen only for the print goes with it. */
export function cutAgain(was: Job, print: string): Job {
  const p = was.prints?.find(p => p.id === print), art = p && was.artworks!.find(a => a.id === p.art), f = art?.from; if (!p || !f) throw new Error(`“${print}” is not a cut design that is printed.`);
  const at = was.layers.findIndex(l => p.layers.includes(l.id)), rest = was.layers.filter(l => !p.layers.includes(l.id)), taken = rest.some(l => l.id === f.layer.id), layer = taken ? { ...f.layer, id: newId(f.layer.id, rest.map(l => l.id)) } : f.layer;
  const index = at < 0 ? Math.min(f.index, rest.length) : at, job = tidyPrints({ ...was, layers: [...rest.slice(0, index), layer, ...rest.slice(index)], prints: was.prints!.filter(q => q !== p) });
  const mortar = layer.mortar && job.materials.some(m => m.id === layer.mortar) ? layer.mortar : null, m = f.blank ? job.materials.find(m => m.id === f.blank) : undefined, idle = m && !m.price && !m.product && !usedBy(job, m.id).length && ![...job.stock, ...job.onHand].some(x => x.material === m.id);
  const missing = f.stones.filter(s => !job.materials.some(x => x.id === s.id));
  return { ...job, materials: [...idle ? job.materials.filter(x => x !== m) : job.materials, ...missing], ...mortar === layer.mortar ? {} : { layers: job.layers.map(l => l === layer ? { ...l, mortar } : l) } };
}
/** Prints it anew with something else chosen, keeping how it is made. */
export function printAgain(job: Job, print: string, ask: PrintAsk): { job: Job; print: string; said: string[] } {
  const old = job.prints!.find(p => p.id === print)!, start = askOf(job, print), made = printInstead(cutAgain(job, print), job.artworks!.find(a => a.id === old.art)!.from!.layer.id, { ...start, ...ask, line: ask.line === undefined ? start.line : ask.line === null ? null : { ...start.line, ...ask.line } });
  return { ...made, job: { ...made.job, prints: made.job.prints!.map(p => p.id === made.print ? { ...p, method: old.method, ...old.firings ? { firings: old.firings } : {}, joints: old.joints } : p) } };
}
