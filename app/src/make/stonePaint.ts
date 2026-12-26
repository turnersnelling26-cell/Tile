// Paints a cut design as a picture for printed tile: every piece with the part of its slab that it shows in 3D (`partOf` in view/slab.ts), at the resolution that is asked for and not enlarged from the screen.
// Needs no browser: the same drawing gives the same bytes on the screen, in a worker and on the server.
import { bounds, type Poly } from '../core/geometry.ts';
import type { Artwork, Material, StoneSource } from '../core/job.ts';
import { printCells } from '../core/printed.ts';
import type { Laid } from '../core/prints.ts';
import { MM_PER_IN } from '../core/units.ts';
import { paintColor, partOf, slabKey, toneOf, type Skin } from '../view/slab.ts';
import { dataUrl, jpeg } from './jpeg.ts';

/** Pixels for each mm that the veins themselves are painted with at most, about 80 dots per inch, and fewer on a slab that is very large: the edges of the pieces are as fine as the picture, and stone is softer than they
 *  are. The next finer slab takes ten seconds for each stone. */
const VEINS = 3.2, MOST_SLAB = 2048, /** To look at on a screen. */ QUICK = 1024;
const slabs = new Map<string, Skin | null>(), KEEP = 14;
function slabFor(m: Material, perMm: number, most: number): Skin | null {
  if (!m.veins.amount && !m.veins.clouds) return null;
  const world = Math.max(500, 5 * m.veins.spacing, 1.5 * Math.hypot(...m.size)), px = Math.min(most, 2 ** Math.max(9, Math.ceil(Math.log2(world * Math.min(perMm, VEINS)) - 0.4))), key = slabKey(m, px), had = slabs.get(key); if (had !== undefined) { slabs.delete(key); slabs.set(key, had); return had; }
  const made = paintColor(m, px); slabs.set(key, made); if (slabs.size > KEEP) slabs.delete(slabs.keys().next().value!); return made;
}
const light = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), srgb = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const tables = new Map<number, Uint8Array>();
/** From one byte to another, `by` times as light. */
const brighter = (by: number): Uint8Array => { const key = Math.round(by * 1000); let t = tables.get(key); if (!t) tables.set(key, t = Uint8Array.from(light, v => Math.round(srgb(Math.min(1, v * by))))); return t; };
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** Lines of a pixel row that are looked at. */
const SUB = 4;
/** How much of each pixel a shape covers, given to `each` row by row. Points are in pixels. */
function cover(shape: Poly, w: number, h: number, each: (y: number, from: number, to: number, part: Float32Array) => void): void {
  const rings = [shape.outer, ...shape.holes], b = bounds([shape.outer]), y0 = Math.max(0, Math.floor(b.y0)), y1 = Math.min(h, Math.ceil(b.y1)), x0 = Math.max(0, Math.floor(b.x0)), x1 = Math.min(w, Math.ceil(b.x1)); if (y1 <= y0 || x1 <= x0) return;
  const lines: number[][] = Array.from({ length: (y1 - y0) * SUB }, () => []);
  for (const r of rings) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], [a, c] = p[1] < q[1] ? [p, q] : [q, p]; if (a[1] === c[1]) continue; const k = (c[0] - a[0]) / (c[1] - a[1]); for (let s = Math.max(0, Math.ceil((a[1] - y0) * SUB - 0.5)); s < lines.length; s++) { const y = y0 + (s + 0.5) / SUB; if (y >= c[1]) break; lines[s].push(a[0] + (y - a[1]) * k); } }
  const part = new Float32Array(x1 - x0);
  for (let y = y0; y < y1; y++) {
    part.fill(0); let from = x1, to = x0;
    for (let s = 0; s < SUB; s++) { const xs = lines[(y - y0) * SUB + s].sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.max(x0, xs[i]), c = Math.min(x1, xs[i + 1]); if (c <= a) continue; const ia = Math.floor(a), ic = Math.min(x1 - 1, Math.floor(c)); if (ia < from) from = ia; if (ic + 1 > to) to = ic + 1;
      if (ia === ic) part[ia - x0] += (c - a) / SUB; else { part[ia - x0] += (ia + 1 - a) / SUB; for (let x = ia + 1; x < ic; x++) part[x - x0] += 1 / SUB; part[ic - x0] += (c - ic) / SUB; }
    } }
    if (to > from) each(y, from, to, part.subarray(from - x0, to - x0));
  }
}

export type Picture = { px: [number, number]; rgb: Uint8Array };
/** Paints part of a design. `to` lays the surface (mm, y up) on the pixels (y down); `under` is what lies where the design does not reach. */
export function paint(f: StoneSource, to: Laid, [w, h]: [number, number], under = '#ffffff', slab = MOST_SLAB): Picture {
  const { cells, ground } = printCells(f), rgb = new Uint8Array(w * h * 3), [a, b, c, d, e, g] = to, at = ([x, y]: [number, number]): [number, number] => [a * x + c * y + e, b * x + d * y + g], on = (s: Poly): Poly => ({ outer: s.outer.map(at), holes: s.holes.map(r => r.map(at)) }), det = a * d - b * c, perMm = Math.sqrt(Math.abs(det));
  const fill = (s: Poly, hue: [number, number, number]) => cover(s, w, h, (y, from, end, part) => { for (let x = from; x < end; x++) { const k = Math.min(1, part[x - from]), i = 3 * (y * w + x); for (let j = 0; j < 3; j++) rgb[i + j] += (hue[j] - rgb[i + j]) * k + 0.5; } });
  const base = rgbOf(under); for (let i = 0; i < rgb.length; i += 3) { rgb[i] = base[0]; rgb[i + 1] = base[1]; rgb[i + 2] = base[2]; }
  for (const s of ground) fill(on(s), rgbOf(f.line?.color ?? cells[0]?.material.color ?? under));
  const seen = (s: Poly) => { const q = bounds([s.outer]); return q.x1 > 0 && q.y1 > 0 && q.x0 < w && q.y0 < h; }, cut = f.layer.type !== 'mosaic';
  for (const cell of cells) {
    const s = on(cell.shape); if (!seen(s)) continue;
    const m = cell.material, by = 1 + m.variation / 100 * toneOf(f.layer.id, cell.tile), shade = brighter(by), skin = f.look === 'stone' ? slabFor(m, perMm, slab) : null;
    if (!skin) { fill(s, rgbOf(m.color).map(v => shade[v]) as [number, number, number]); continue; }
    const { turn, u, v } = partOf(m, f.layer.id, { tile: cell.tile, whole: cell.whole }, cut), cos = Math.cos(turn), sin = Math.sin(turn), [x0, y0] = cell.whole[0], { px, data } = skin, k = px / skin.world, mask = px - 1;
    // From a pixel back to the surface, and on to the slab.
    const ux = d / det, uy = -c / det, vx = -b / det, vy = a / det, su = (ux * cos + vx * sin) * k, sv = (vx * cos - ux * sin) * k;
    cover(s, w, h, (y, from, end, part) => {
      const X = (from + 0.5 - e) * ux + (y + 0.5 - g) * uy - x0, Y = (from + 0.5 - e) * vx + (y + 0.5 - g) * vy - y0; let U = (u * 1000 + X * cos + Y * sin) * k - 0.5, V = (v * 1000 + Y * cos - X * sin) * k - 0.5;
      for (let x = from; x < end; x++, U += su, V += sv) {
        const q = Math.min(1, part[x - from]), iu = Math.floor(U), iv = Math.floor(V), fu = U - iu, fv = V - iv, p00 = 4 * ((iv & mask) * px + (iu & mask)), p10 = 4 * ((iv & mask) * px + (iu + 1 & mask)), p01 = 4 * ((iv + 1 & mask) * px + (iu & mask)), p11 = 4 * ((iv + 1 & mask) * px + (iu + 1 & mask)), i = 3 * (y * w + x);
        for (let j = 0; j < 3; j++) { const hue = shade[(data[p00 + j] * (1 - fu) + data[p10 + j] * fu) * (1 - fv) + (data[p01 + j] * (1 - fu) + data[p11 + j] * fu) * fv + 0.5 | 0]; rgb[i + j] = q >= 1 ? hue : rgb[i + j] + (hue - rgb[i + j]) * q + 0.5; }
      }
    });
  }
  return { px: [w, h], rgb };
}
/** From the surface to the pixels of the whole picture. */
export const wholeOf = (f: StoneSource, [w, h]: [number, number]): Laid => { const [x0, y0, x1, y1] = f.box, sx = w / (x1 - x0), sy = h / (y1 - y0); return [sx, 0, 0, -sy, -x0 * sx, y1 * sy]; };
/** The whole design as a JPEG, `most` pixels along its longer side and never finer than 200 dots per inch. */
export function paintWhole(a: Artwork & { from: StoneSource }, most: number): Uint8Array {
  const [x0, y0, x1, y1] = a.from.box, k = Math.min(200 / MM_PER_IN, most / Math.max(x1 - x0, y1 - y0)), px: [number, number] = [Math.max(1, Math.round((x1 - x0) * k)), Math.max(1, Math.round((y1 - y0) * k))]; return jpeg(paint(a.from, wholeOf(a.from, px), px, '#ffffff', QUICK).rgb, ...px, 90, k * MM_PER_IN);
}
export const wholeUrl = (a: Artwork & { from: StoneSource }, most: number): string => dataUrl(paintWhole(a, most));
/** What is painted for all tiles of a design together, in pixels: more takes minutes and makes a file nobody can send. */
const MOST_PRINTED = 2.4e8;
/** Dots per inch of tiles that are printed: 200, and less where the design is large. */
export const printDpi = (mm2: number): number => Math.min(200, Math.floor(Math.sqrt(MOST_PRINTED / (mm2 / MM_PER_IN ** 2))));
/** One tile as an address: `art` lays the used part of the picture (1 by 1, y up) on the face of the tile, `box` is what is wanted of that face (mm). */
export function paintTile(f: StoneSource, crop: [number, number, number, number], art: Laid, box: { x0: number; y0: number; x1: number; y1: number }, dpi: number): string {
  const k = dpi / MM_PER_IN, px: [number, number] = [Math.max(1, Math.round((box.x1 - box.x0) * k)), Math.max(1, Math.round((box.y1 - box.y0) * k))], kx = px[0] / (box.x1 - box.x0), ky = px[1] / (box.y1 - box.y0), [x0, y0, x1, y1] = f.box, [cx, cy, cw, ch] = crop, [a, b, c, d, e, g] = art;
  // From the surface to the used part of the picture, from there to the tile, and to its pixels.
  const su = 1 / (x1 - x0) / cw, u0 = (-x0 / (x1 - x0) - cx) / cw, sv = 1 / (y1 - y0) / ch, v0 = 1 - (y1 / (y1 - y0) - cy) / ch;
  return dataUrl(jpeg(paint(f, [kx * a * su, -ky * b * su, kx * c * sv, -ky * d * sv, kx * (a * u0 + c * v0 + e - box.x0), ky * (box.y1 - b * u0 - d * v0 - g)], px).rgb, ...px, 92, dpi));
}
