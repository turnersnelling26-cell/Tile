// What is painted or printed on tile, as one picture for the 3D view: painted from the same drawing as the flat view (core/prints.ts) onto the color of the tile. Painting needs a browser; what was painted is kept
// until something else lies there.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, type MeshPhysicalMaterial, RGBAFormat, SRGBColorSpace } from 'three';
import type { Box } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { fingerprint, artMark } from '../core/marks.ts';
import { artUrl, decoratedTiles, drawn, reachOf } from '../core/prints.ts';
import { dataUrl } from '../make/jpeg.ts';
import { asFired } from './fired.ts';
import { hasStone, stonePicture } from './stoneFile.ts';

/** Pixels of the longer side at most: more than a screen shows of a wall, and 64 MB on the graphics card. */
const MOST = 4096, /** And for each mm: 200 dots per inch. */ FINEST = 8, MANY = 4;
export type Painted = { key: string; tiles: Set<string>; box: Box; px: [number, number]; data: Uint8Array };
const kept = new Map<string, Painted>();

/** What lies on a layer, named by its content: large pictures are not read again for it. */
function wanted(job: Job, layer: string): { key: string; svg: string; box: Box } | null {
  const box = reachOf(job, layer); if (!box) return null;
  const l = job.layers.find(l => l.id === layer)!, color = l.type === 'field' ? job.materials.find(m => m.id === l.material)!.color : '#ffffff';
  const short = drawn(job, layer, 'p', a => `#${artMark(a)}`);
  return { key: fingerprint(`${color}/${[box.x0, box.y0, box.x1, box.y1]}/${short}`), box, svg: `<rect x="${box.x0}" y="${-box.y1}" width="${box.x1 - box.x0}" height="${box.y1 - box.y0}" fill="${color}"/>` };
}
/** Paints whatever lies on the tile of a job and is not painted yet. A picture that cannot be read leaves its tile plain. */
export async function paintPrints(own: Job): Promise<void> {
  const job = asFired(own);
  for (const layer of new Set((job.prints ?? []).flatMap(p => p.layers))) {
    let w: ReturnType<typeof wanted>; try { w = wanted(job, layer); } catch { continue; } // a surface that cannot be laid out
    if (!w) continue;
    const had = kept.get(w.key); if (had) { kept.delete(w.key); kept.set(w.key, had); continue; }
    const { box } = w, wide = box.x1 - box.x0, high = box.y1 - box.y0, scale = Math.min(FINEST, MOST / Math.max(wide, high)), px: [number, number] = [Math.max(1, Math.round(wide * scale)), Math.max(1, Math.round(high * scale))];
    try {
      const stone = new Map<string, string>(); for (const a of job.artworks ?? []) if (hasStone(a) && job.prints!.some(p => p.art === a.id && p.layers.includes(layer))) { const b = await stonePicture(a); if (b) stone.set(a.id, dataUrl(b)); }
      const data = await raster(`<svg xmlns="http://www.w3.org/2000/svg" width="${px[0]}" height="${px[1]}" viewBox="${box.x0} ${-box.y1} ${wide} ${high}" preserveAspectRatio="none">${w.svg}${drawn(job, layer, 'p', a => stone.get(a.id) ?? artUrl(a))}</svg>`, px);
      kept.set(w.key, { key: w.key, tiles: decoratedTiles(job, layer), box, px, data }); for (const old of [...kept.keys()].slice(0, -MANY)) kept.delete(old);
    } catch (e) { console.warn('A picture on the tile could not be painted.', e); }
  }
}
/** An SVG drawing as pixels, row by row from the top. */
export async function raster(svg: string, [w, h]: [number, number]): Promise<Uint8Array> {
  const c = await svgCanvas(svg, [w, h]), d = c.getContext('2d')!.getImageData(0, 0, w, h).data; return new Uint8Array(d.buffer);
}
export async function svgCanvas(svg: string, [w, h]: [number, number]): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), img = new Image();
  try {
    img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, w, h); return c;
  } finally { URL.revokeObjectURL(url); }
}
/** What was painted for a layer, or null when nothing lies there or it is not painted. */
export function paintedOn(own: Job, layer: string): Painted | null {
  if (!own.prints?.some(p => p.layers.includes(layer))) return null;
  const job = asFired(own), w = wanted(job, layer); return w && kept.get(w.key) || null;
}
/** The look of the tile with the picture on it. A point of the tile is found by its place on the surface in metres. */
export function printedLook(tile: MeshPhysicalMaterial, { box, px, data }: Painted, textures: DataTexture[]): MeshPhysicalMaterial {
  const t = new DataTexture(data, px[0], px[1], RGBAFormat), w = box.x1 - box.x0, h = box.y1 - box.y0;
  t.colorSpace = SRGBColorSpace; t.wrapS = t.wrapT = ClampToEdgeWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.repeat.set(1000 / w, -1000 / h); t.offset.set(-box.x0 / w, box.y1 / h); t.needsUpdate = true; textures.push(t);
  const m = tile.clone(); m.map = t; return m;
}
