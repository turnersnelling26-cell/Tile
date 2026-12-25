// The same faces as in 3D, flat: a slab with its light and shade worked in, for the drawing and the pictures one chooses from. Needs no browser.
import type { Ring } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { hash, hasDirection, slabOf, type Faced, type Skin } from './slab.ts';

/** Whether a tile has more to show than its one color. */
export const hasFace = (m: Pick<Material, 'veins' | 'relief'>): boolean => m.veins.amount > 0 || m.veins.clouds > 0 || m.relief.height > 0;
/** Lit low from the upper left, so that relief shows. Joined up over its edges; rows from the top down, as pictures are kept. */
export function litSlab(m: Faced, px: number): Skin {
  const { color, relief } = slabOf(m, px), flat = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16)), size = color?.px ?? relief?.px ?? px, world = color?.world ?? relief?.world ?? 500, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = 4 * ((size - 1 - y) * size + x), to = 4 * (y * size + x); let light = 1;
    if (relief) {
      // The relief may repeat over another length than the color: it is stretched to the nearest whole number of times.
      const k = Math.max(1, Math.round(world / relief.world)), at = 4 * (Math.floor((size - 1 - y) * k % relief.px) * relief.px + Math.floor(x * k % relief.px)), s = relief.steepest / 127.5;
      light += Math.max(-0.45, Math.min(0.45, 1.2 * (relief.data[at + 1] - relief.data[at]) * s));
    }
    for (let c = 0; c < 3; c++) data[to + c] = Math.max(0, Math.min(255, (color ? color.data[from + c] : flat[c]) * light));
    data[to + 3] = 255;
  }
  return { px: size, world, data };
}

/** How many places of the slab the flat pictures cut their tiles from. In 3D every tile has one of its own. */
export const CUTS = 5;
/** Which of them a tile takes, and the way its long side runs (degrees), so that wood grain follows the board. */
export function cutOf(m: Faced, tile: string, whole: Ring): { cut: number; turn: number } {
  let long = 0, turn = 0;
  if (hasDirection(m)) whole.forEach(([x, y], i) => { const [u, v] = whole[(i + 1) % whole.length], l = Math.hypot(u - x, v - y); if (l > long + 0.01) { long = l; turn = Math.atan2(v - y, u - x) * 180 / Math.PI; } });
  return { cut: hash(tile) % CUTS, turn: Math.round((turn + 360) % 180) % 180 };
}
