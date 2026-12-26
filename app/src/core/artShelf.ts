// How the drawn designs are sorted, named and measured against a surface, for the picker on the screen and for the tools an LLM uses.
import { bounds } from './geometry.ts';
import { drainFloor } from './floorArt.ts';
import { GEO_ART, geoArt, type Family, type GeoArt } from './geoArt.ts';
import { PICTURE_ART, type PictureArt } from './pictureArt.ts';
import { BLOOM_ART } from './bloomArt.ts';
import { VINE_ART } from './vineArt.ts';
import { LOCK_ART } from './lockArt.ts';
import { designSize, type InlayDesign } from './inlayDesign.ts';
import { newId, type BorderLayer, type InlayLayer, type Job, type Material, type MosaicLayer, type Surface } from './job.ts';
import { borderArt } from './borderArt.ts';
import type { BorderDesign } from './borderDesign.ts';
import { newBorder, newInlay, newMosaic } from './starter.ts';
import { inches } from './units.ts';
import { MAT } from './inlay-engine.js';

export const SHELVES = { geometric: 'Geometric', field: 'All-over patterns', flowers: 'Flowers', leaves: 'Leaves and trees', water: 'Water and sea', animals: 'Animals and birds', sky: 'Land and sky', borders: 'Runners', other: 'Other' } as const;
export type Shelf = keyof typeof SHELVES;
export const FAMILIES: Record<Family, string> = { cosmatesque: 'Cosmatesque', roman: 'Roman', islamic: 'Islamic', deco: 'Art deco', modern: 'Modern' };
/** Everything drawn by rule for the size of a surface: geometry and pictures. */
export type MadeArt = GeoArt | PictureArt;
/** Drawn by rule and named as pictures are. */
const DRAWN: PictureArt[] = [...LOCK_ART, ...BLOOM_ART, ...VINE_ART, ...PICTURE_ART];
/** The library begins with these: the best blooms, vines and locking sheets, as judged beside the pictures the owner sent (docs/REVIEWS.md). The others come last. */
export const FRONT = ['iris-bed', 'vine-blue-court', 'magnolia', 'vine-rose-mist', 'water-lily', 'garden-rose', 'lock-night', 'vine-ivory-garden'];
const FLOWING = [...LOCK_ART, ...BLOOM_ART, ...VINE_ART];
export const MADE_ART: MadeArt[] = [...FRONT.map(id => FLOWING.find(a => a.id === id)!), ...GEO_ART, ...PICTURE_ART, ...FLOWING.filter(a => !FRONT.includes(a.id))];
export const madeShelf = (g: MadeArt): Shelf => g.family === 'picture' ? g.shelf : 'geometric';
/** Whether its joints are meant to be dark, as a drawn line, or pale, round darker petals. */
export const lineOf = (g: MadeArt): 'dark' | 'pale' | null => g.family === 'picture' ? g.line ?? null : null;
/** Whether a drawing asks for a joint of its own color. */
export const wantsLine = (d: InlayDesign): boolean => MADE_ART.some(g => g.id === d.id && lineOf(g));
/** How many ways one can be drawn. */
export const waysOf = (g: MadeArt): number => g.family === 'picture' ? g.ways ?? 1 : 1;
/** What kind of drawing it is, in a word or two. */
export const madeKind = (g: MadeArt): string => g.family === 'picture' ? 'Picture' : FAMILIES[g.family];
/** Draws one of them for a size in inches. */
export function madeArt(id: string, w: number, h: number, way = 1): InlayDesign {
  const one = DRAWN.find(a => a.id === id);
  if (!one) return geoArt(id, w, h);
  if (!(w >= one.least[0] && h >= one.least[1])) throw new Error(`${one.name} needs at least ${one.least[0]} x ${one.least[1]} in, and this is ${w} x ${h} in.`);
  const made = one.make(w, h, way);
  return way > 1 ? { ...made, request: `Way ${way}` } : made; // so that it can be drawn again for another size
}

/** The first that fits counts: a runner of gardenias is a runner. Names of the first batch are single things, so they are looked up by word. */
const BY_NAME: [Shelf, RegExp][] = [
  ['borders', /runner|greek-key/], ['animals', /koi|turtle|hummingbird|butterfly|dragonfly|bees|peacock/], ['water', /wave|nautilus|starfish|lotus.*pond|palm-beach/],
  ['sky', /lake|moon$|pine-moon|snowflake|mountain/], ['geometric', /deco-fan|rings|compass|fleur/], ['field', /zellige|scallop|damask|ogee|^vine/],
  ['leaves', /monstera|agave|bamboo|ginkgo|wheat|tropical/], ['flowers', /gardenia|camellia|lily|five|rosette|mix|magnolia|peony|lotus|tulip|rose|sunflower|hibiscus|flower/],
];
/** `b7-magnolia-night-moon` is a flower with a moon, so batches of flowers go by their second word. */
export const shelfOf = (id: string): Shelf => { const name = id.replace(/^b\d+-/, ''); return name !== id && !/runner/.test(name) ? /^tropical/.test(name) ? 'leaves' : 'flowers' : BY_NAME.find(([, r]) => r.test(name))?.[0] ?? 'other'; };
/** `b6-camellia-mist-side` as a person says it: Camellia mist side. */
export const spokenName = (id: string): string => { const n = id.replace(/^b\d+-/, '').replaceAll('-', ' '); return n[0].toUpperCase() + n.slice(1); };

/** How much larger or smaller than drawn a design may be laid and still look as it was meant: our own choice. */
const LEAST_SCALE = 0.5;
export const MOST_MADE = 180;
export const fillOf = (s: Surface, pan?: { size: [number, number] } | null): [number, number] => { if (pan) return pan.size.map(n => Math.floor(n / inches(1) * 1000) / 1000) as [number, number]; const b = bounds([s.outline]), g = 2 * inches(1 / 8); return [b.x1 - b.x0 - g, b.y1 - b.y0 - g].map(n => Math.floor(n / inches(1) * 1000) / 1000) as [number, number]; };
export const madeFits = (g: MadeArt, [w, h]: [number, number]): boolean => w >= g.least[0] && h >= g.least[1] && w <= MOST_MADE && h <= MOST_MADE;
/** Whether a drawing goes on a surface at half its size or more. */
export const drawingFits = (d: InlayDesign, [w, h]: [number, number]): boolean => { const [a, b] = designSize(d); return Math.min(w / a, h / b) >= LEAST_SCALE; };

/** Limits a made design starts with: a joint that can be grouted, and pieces as long as they are drawn. The rest are the usual ones of the shop. */
export const MADE_SHOP = { joint: inches(1 / 16), maxPiece: inches(24) };
/** The same for one design: where the joint is the drawn line, dark or pale, it is a little wider, or it would be lost from across a room. */
export const shopOf = (id: string): typeof MADE_SHOP => { const g = MADE_ART.find(x => x.id === id); return g && lineOf(g) ? { ...MADE_SHOP, joint: inches(lineOf(g) === 'dark' ? 1 / 8 : 3 / 32) } : MADE_SHOP; };

/** Whether a design drawn to size takes the whole surface, so that nothing that lies there now would still be seen. */
export function coversAll(job: Job, design: InlayDesign, p: Pick<Place, 'surface' | 'center' | 'turned'>): boolean {
  const s = job.surfaces.find(x => x.id === p.surface);
  if (!s || p.turned || !('rect' in design.canvas) || !MADE_ART.some(g => g.id === design.id)) return false;
  const pan = drainFloor(job, s), [w, h] = pan ? pan.size.map(n => n / inches(1)) : fillOf(s), b = bounds([s.outline]), middle = pan?.center ?? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  return near(design.canvas.rect[0], w) && near(design.canvas.rect[1], h) && (!p.center || near(p.center[0], middle[0]) && near(p.center[1], middle[1]));
}
/** How far a color is from a joint that reads as a dark line, or as a pale one. */
const far = (hex: string, to: number[]) => Math.hypot(...[1, 3, 5].map((i, k) => parseInt(hex.slice(i, i + 2), 16) - to[k]));
/** The grout of the job that comes nearest to the joint a design is drawn for. Null when it is drawn for none, or the job has nothing near it. */
function jointFor(job: Job, id: string): string | null {
  const made = MADE_ART.find(g => g.id === id), line = made && lineOf(made);
  return line ? groutFor(job, line) : null;
}
function groutFor(job: Job, line: 'dark' | 'pale'): string | null {
  const to = line === 'dark' ? [88, 86, 84] : [236, 232, 222], best = job.materials.filter(m => m.type === 'grout').sort((a, b) => far(a.color, to) - far(b.color, to))[0];
  return best && far(best.color, to) < 90 ? best.id : null;
}
/** A picture the user brought has quiet joints: many of them only divide a large area, and in another color they would be seen before the picture. */
function quietGrout(job: Job, ground: string): string | null {
  const c = Object.hasOwn(MAT, ground) ? MAT[ground].c : null, to = c && [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  return to ? job.materials.filter(m => m.type === 'grout').sort((a, b) => far(a.color, to) - far(b.color, to))[0]?.id ?? null : null;
}
export const BROUGHT = 'my-picture';
export class ArtError extends Error {}
export type Place = { surface: string; as: 'inlay' | 'mosaic'; /** Middle on the surface (mm); the middle of it when left out. */ center?: [number, number]; /** Overall width (mm) of a drawing. Its own when left out, or less where that is too big. */ width?: number; turned?: number; name?: string; grout?: string; /** A layer it takes the place of. */ instead?: string };
/** Puts a design on a surface, in front of what lies there. */
export function placeArt(job: Job, design: InlayDesign, p: Place): { job: Job; layer: InlayLayer | MosaicLayer; materials: Material[] } {
  const s = job.surfaces.find(x => x.id === p.surface);
  if (!s) throw new ArtError(`There is no surface “${p.surface}”. The surfaces are ${job.surfaces.map(x => x.id).join(', ')}.`);
  const there = job.layers.filter(l => l.surface === s.id), grout = p.grout ?? jointFor(job, design.id) ?? (design.id === BROUGHT ? quietGrout(job, design.ground) : null) ?? there[0]?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
  if (!grout || job.materials.find(m => m.id === grout)?.type !== 'grout') throw new ArtError(p.grout ? `“${p.grout}” is not a grout of this job.` : 'The job has no grout yet. Add one first.');
  const b = bounds([s.outline]), pan = drainFloor(job, s), made = MADE_ART.some(g => g.id === design.id), n = job.layers.filter(l => l.type === p.as).length + 1;
  const { layer, materials } = (p.as === 'inlay' ? newInlay : newMosaic)(newId(p.as, job.layers.map(l => l.id)), p.name ?? (made ? MADE_ART.find(g => g.id === design.id)!.name : `${p.as === 'inlay' ? 'Inlay' : 'Mosaic'} ${n}`), s.id, design, p.center ?? (made && pan ? pan.center : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), [b.x1 - b.x0, b.y1 - b.y0], job.materials, grout);
  const width = inches(designSize(design)[0]), full = { ...layer, ...(made || design.id === BROUGHT) && p.as === 'inlay' ? shopOf(design.id) : {}, ...p.width ? { scale: p.width / width } : {}, rotationDeg: p.turned ?? 0, mortar: there[0]?.mortar ?? null } as InlayLayer | MosaicLayer;
  const layers = p.instead ? job.layers.filter(l => l.id !== p.instead) : job.layers;
  return { job: { ...job, layers: [...layers, full], materials: [...job.materials, ...materials] }, layer: full, materials };
}
export type BorderPlace = { surface: string; /** Of the band (mm); as drawn when left out. */ width?: number; /** From the edge of the surface to the band (mm); 4 in when left out. */ inset?: number; joint?: number; name?: string; grout?: string; /** Straight across instead of round: level or upright, with the middle of the band this far up or from the left (mm). */ strip?: { upright: boolean; middle: number }; instead?: string };
/** Lays a border round a surface, or straight across it, in front of what lies there. */
export function placeBorder(job: Job, design: BorderDesign, p: BorderPlace): { job: Job; layer: BorderLayer; materials: Material[] } {
  const s = job.surfaces.find(x => x.id === p.surface);
  if (!s) throw new ArtError(`There is no surface “${p.surface}”. The surfaces are ${job.surfaces.map(x => x.id).join(', ')}.`);
  const there = job.layers.filter(l => l.surface === s.id), ours = borderArt().some(b => b.id === design.id), grout = p.grout ?? (ours ? groutFor(job, 'pale') : null) ?? there[0]?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
  if (!grout || job.materials.find(m => m.id === grout)?.type !== 'grout') throw new ArtError(p.grout ? `“${p.grout}” is not a grout of this job.` : 'The job has no grout yet. Add one first.');
  const { layer, materials } = newBorder(newId('border', job.layers.map(l => l.id)), p.name ?? `Border ${job.layers.filter(l => l.type === 'border').length + 1}`, s.id, design, job.materials, grout), width = p.width ?? layer.width;
  // No narrower than the grout may be used, where its maker says so.
  const of = job.materials.find(m => m.id === grout), least = of?.joints?.[0] ?? 0;
  const full: BorderLayer = { ...layer, width, joint: p.joint ?? Math.max(ours ? inches(1 / 16) : layer.joint, least), inset: p.inset ?? layer.inset, mortar: there[0]?.mortar ?? null, strip: p.strip ? { upright: p.strip.upright, at: p.strip.middle - width / 2, span: null } : null };
  return { job: { ...job, layers: [...p.instead ? job.layers.filter(l => l.id !== p.instead) : job.layers, full], materials: [...job.materials, ...materials] }, layer: full, materials };
}
export { GEO_ART, geoArt };
