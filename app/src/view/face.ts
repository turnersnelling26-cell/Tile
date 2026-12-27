// The same faces as in 3D, flat: a slab with its light and shade worked in, for the drawing and the pictures one chooses from. Needs no browser.
import type { Ring } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { castOf, hash, hasDirection, slabOf, type Faced, type Glazed, type Skin } from './slab.ts';

/** Whether a tile has more to show than its one color. */
export const hasFace = (m: Pick<Material, 'veins' | 'relief'>): boolean => m.veins.amount > 0 || m.veins.clouds > 0 || m.relief.height > 0;
/** Lit low from the upper left, so that relief shows. Joined up over its edges; rows from the top down, as pictures are kept. */
export function litSlab(m: Faced, px: number): Skin {
  const { color, relief } = slabOf(m, px), flat = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16)), size = color?.px ?? relief?.px ?? px, world = color?.world ?? relief?.world ?? 500, data = new Uint8Array(size * size * 4), by = m.finish === 'gloss' ? 0.55 /* waves in a glaze show by what they mirror, hardly by shade: more of it looks like crumpled paper */ : 1.2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = 4 * ((size - 1 - y) * size + x), to = 4 * (y * size + x); let light = 1;
    if (relief) {
      // The relief may repeat over another length than the color: it is stretched to the nearest whole number of times.
      const k = Math.max(1, Math.round(world / relief.world)), at = 4 * (Math.floor((size - 1 - y) * k % relief.px) * relief.px + Math.floor(x * k % relief.px)), s = relief.steepest / 127.5;
      light += Math.max(-0.45, Math.min(0.45, by * (relief.data[at + 1] - relief.data[at]) * s));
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
/** What to lay over a face of this color to give it a tone of its glaze: as thin a coat as does it, so that the pools below still show. */
export function coatOf(m: Glazed, step: number): { fill: string; opacity: number } {
  const own = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16)), cast = castOf(m, step), want = own.map((c, i) => Math.min(255, c * cast[i]));
  const opacity = Math.min(0.7, 1.15 * Math.max(0.01, ...want.map((w, i) => w < own[i] ? 1 - w / own[i] : own[i] < 255 ? (w - own[i]) / (255 - own[i]) : 0)));
  return { opacity: Math.round(opacity * 1000) / 1000, fill: `#${want.map((w, i) => Math.round(Math.min(255, Math.max(0, own[i] + (w - own[i]) / opacity))).toString(16).padStart(2, '0')).join('')}` };
}
