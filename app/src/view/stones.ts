// Pieces of veined stone in a flat picture, each showing the part of its slab that it shows in 3D: for the drawing, the library and the tool that makes sample
// sheets. Works on any canvas, on screen or off.
import type { Poly } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { hasFace, litSlab } from './face.ts';
import { partOf, toneOf, type Skin } from './slab.ts';

export type StonePiece = { tile: string; material: Material; whole: [number, number][]; shape: Poly };
type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** A slab as something to fill with; null for stone of one plain color. */
export type Slabs = Map<string, { pattern: CanvasPattern; world: number; px: number } | null>;
/** Paints on a canvas whose units are millimetres with y up already. `slabs` must hold every material. */
export function paintStones(g: Brush, layer: string, pieces: StonePiece[], slabs: Slabs): void {
  for (const p of pieces) {
    const { material: m, whole, shape } = p, slab = slabs.get(m.id);
    if (slab) {
      const { turn, u, v } = partOf(m, layer, p, true), cos = Math.cos(turn), sin = Math.sin(turn), k = slab.world / slab.px, [x0, y0] = whole[0];
      // From pixels of the slab, whose rows run down, to millimetres on the surface: the reverse of what 3D does.
      slab.pattern.setTransform(new DOMMatrix([cos * k, sin * k, sin * k, -cos * k, x0 - (u * cos - v * sin) * 1000, y0 - (u * sin + v * cos) * 1000]));
      g.fillStyle = slab.pattern;
    } else g.fillStyle = m.color;
    g.beginPath(); for (const r of [shape.outer, ...shape.holes]) { r.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
    g.fill('evenodd');
    const tone = m.variation / 100 * toneOf(layer, p.tile); if (Math.abs(tone) > 0.004) { g.fillStyle = tone > 0 ? '#fff' : '#000'; g.globalAlpha = Math.abs(tone); g.fill('evenodd'); g.globalAlpha = 1; }
  }
}
export const slabSkin = (m: Material, px: number): Skin | null => hasFace(m) ? litSlab(m, px) : null;
/** Rows of `litSlab` run from the top down, so the slab's own bottom row, where 3D begins, is its last: a repeat of it starts one slab higher, which is the same place. */
export function slabPattern(g: Brush, picture: CanvasImageSource): CanvasPattern { return g.createPattern(picture, 'repeat')!; }
