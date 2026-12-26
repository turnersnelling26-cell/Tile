// Lays a mural of ours on the tile of a layer. It is kept as any other picture of the job (an artwork and a print), so the drawing, 3D, sheets, kiln and papers need to know nothing of it.
import { bounds, type Box } from './geometry.ts';
import { newId, type Artwork, type FieldLayer, type Job, type Print } from './job.ts';
import { layoutSurface, type Piece } from './layout.ts';
import { drawMural, MURALS, type Mural } from './muralArt.ts';
import { artOf, layersOf, newPrint, tidyPrints } from './prints.ts';

export type MuralAsk = { id: string; way?: string };
/** Where it lies: its size in mm, or all of the tile when left out, and its lower left corner on the surface, or in the middle. */
export type MuralPlace = { size?: [number, number]; at?: [number | undefined, number | undefined]; /** End where whole tiles end; true when left out. */ whole?: boolean };
const BY = 'Drawn by this app: ';
/** Which mural a picture is, read from what is noted as its source. Null for any other picture. */
export function muralIn(a: Artwork): Required<MuralAsk> | null {
  if (!a.source.startsWith(BY)) return null; const [name, way] = a.source.slice(BY.length).split(', '), m = MURALS.find(m => m.name === name), w = m?.ways.find(w => w.name === way); return m && w ? { id: m.id, way: w.id } : null;
}
/** “koi-pond” or “koi-pond/blue”, as a program names one. */
export function muralNamed(text: string): MuralAsk | null { const [id, way, more] = text.split('/'), m = MURALS.find(m => m.id === id); return m && more === undefined ? { id, ...way ? { way } : {} } : null; }
const piecesOf = (job: Job, l: FieldLayer): Piece[] => layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? [];
const straight = (l: FieldLayer) => l.pattern.type === 'grid' && l.rotationDeg % 90 === 0;
/** The size a mural gets when nobody says one: as it looks best, but no larger than the tile, and all of the tile where little would be left round it. */
export function startSize(job: Job, layer: string, m: Mural): [number, number] {
  const own = piecesOf(job, job.layers.find(l => l.id === layer) as FieldLayer); if (!own.length) return m.best;
  const b = bounds(own.map(p => p.shape.outer)), W = b.x1 - b.x0, H = b.y1 - b.y0, k = Math.min(1, W / m.best[0], H / m.best[1]), [w, h] = [m.best[0] * k, m.best[1] * k]; return [w > W * 0.8 ? W : w, h > H * 0.8 ? H : h];
}

/** Lays it, or, with `old`, draws it anew in the place of that print, with the way it is made kept. */
export function layMural(was: Job, layers: string[], ask: MuralAsk, place: MuralPlace = {}, old: Print | null = null): { job: Job; id: string; size: [number, number] } {
  const l = was.layers.find(l => l.id === layers[0]); if (l?.type !== 'field') throw new Error('A mural lies on field tile. Lay the tile first.');
  const own = piecesOf(was, l); if (!own.length) throw new Error('There is no tile on this surface yet to lay a mural on.');
  const all = bounds(own.map(p => p.shape.outer)), [w, h] = place.size ?? [all.x1 - all.x0, all.y1 - all.y0], full = !place.size && !place.at;
  const x = place.at?.[0] ?? (old && layersOf(was, old)[0]?.id === l.id ? old.at[0] + (old.size[0] - w) / 2 : (all.x0 + all.x1 - w) / 2), y = place.at?.[1] ?? (old && layersOf(was, old)[0]?.id === l.id ? old.at[1] + (old.size[1] - h) / 2 : (all.y0 + all.y1 - h) / 2);
  let box: Box = full ? all : { x0: x, y0: y, x1: x + w, y1: y + h };
  // On tile in straight rows the panel ends where tiles end, so that none is made for a sliver of it.
  const one = bounds([(own.find(p => !p.cut) ?? own[0]).whole]), tile: [number, number] = [one.x1 - one.x0, one.y1 - one.y0], step = [tile[0] + l.joint, tile[1] + l.joint];
  if (!full && place.whole !== false && straight(l)) {
    const ends = (from: number, long: number, first: number, by: number, lo: number, hi: number) => { const a = first + Math.round((from - first) / by) * by; return [Math.max(lo, a), Math.min(hi, a + Math.max(1, Math.round((long + l.joint) / by)) * by - l.joint)]; }, [x0, x1] = ends(x, w, one.x0, step[0], all.x0, all.x1), [y0, y1] = ends(y, h, one.y0, step[1], all.y0, all.y1); if (x1 > x0 && y1 > y0) box = { x0, y0, x1, y1 };
  }
  const size: [number, number] = [box.x1 - box.x0, box.y1 - box.y0];
  const { svg, size: units, spots } = drawMural(ask.id, ...size, ask.way, straight(l) ? { step: step as [number, number], from: [one.x0 - l.joint / 2 - box.x0, box.y1 - one.y1 - l.joint / 2] } : null), m = MURALS.find(m => m.id === ask.id)!, way = m.ways.find(w => w.id === ask.way) ?? m.ways[0];
  const base = old ? { ...was, prints: was.prints!.map(p => p === old ? { ...p, art: '' } : p) } : was, art: Artwork = { id: newId(m.name, (was.artworks ?? []).map(a => a.id)), name: m.name, kind: 'svg', data: svg, size: units, source: `${BY}${m.name}, ${way.name}`,
    // A head that is larger than a tile is cut by joints wherever it lies; it is not worth a warning.
    spots: straight(l) ? spots.filter(s => s.box[2] * size[0] < tile[0] && s.box[3] * size[1] < tile[1]) : [] };
  const next = { ...base, artworks: [...base.artworks ?? [], art] }, fresh = newPrint(next, art, layers, old?.id ?? newId(m.name, (was.prints ?? []).map(p => p.id)), box, true), keep = old ? { ...fresh, joints: old.joints, method: old.method, ...old.firings ? { firings: old.firings } : {} } : fresh;
  const print: Print = { ...keep, at: [box.x0, box.y0], size, crop: [0, 0, 1, 1] };
  return { job: tidyPrints({ ...next, prints: old ? next.prints!.map(p => p.id === old.id ? print : p) : [...next.prints ?? [], print] }), id: print.id, size };
}
/** A mural that was made larger or smaller by hand is pulled along; this tells whether it is worth drawing anew. */
export function outOfShape(job: Job, p: Print): boolean { const a = artOf(job, p); return Math.abs(a.size[0] / a.size[1] / (p.size[0] / p.size[1]) - 1) > 0.02 || p.crop.some((v, i) => Math.abs(v - [0, 0, 1, 1][i]) > 0.01); }
