// The color of a glaze itself, for pictures whose plain average says little: a glossy, hand-made tile throws back white light, and its joints and edges lie in shadow. Averaged in, they make a deep green nearly gray.
// Still one color for each tile and nothing else (server/readers/colors.ts): the picture is counted in memory and dropped.
import { lab } from '../../src/core/wear.ts';
import type { Average, Pixels } from './colors.ts';

const line = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, back = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055), hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
/** A pixel this far from gray (a*b*) has a hue; so many of them, a quarter of the tile, and the tile has one too. */
const HUED = 8, ENOUGH = 0.25;
/** The glaze is taken from the most common lightness, so much from dark to light (L*). */
const BAND = 16;
/** `share`: how much of the tile (all but paper and pure white gleam) the color was taken from. A small one says that there is no one tone to speak of. */
export type OwnTone = Average & { share: number };
/** Pixels of one hue where the tile has a hue, since gleam and joints are grayer than the glaze; of those (or of all, for black, white and gray) the most common band of lightness, and its average. */
export function ownTone({ width, height, data }: Pixels): OwnTone | null {
  const tile: { c: number[]; l: number; a: number; b: number }[] = [], known = new Map<number, number[]>();
  for (let i = 0; i < width * height; i++) {
    const c = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]; if (data[i * 4 + 3] < 128 || c.every(v => v >= 251)) continue;
    const k = c[0] << 16 | c[1] << 8 | c[2], [l, a, b] = known.get(k) ?? known.set(k, lab(`#${c.map(hex).join('')}`)).get(k)!; tile.push({ c, l, a, b });
  }
  if (tile.length < width * height * 0.05 || tile.length < 50) return null;
  // The hue most of the colored pixels share, by twelfths of the circle, each with its neighbors.
  const hued = tile.filter(p => Math.hypot(p.a, p.b) >= HUED), twelfth = (p: { a: number; b: number }) => Math.floor((Math.atan2(p.b, p.a) / Math.PI + 1) * 6) % 12, hues = Array<number>(12).fill(0); for (const p of hued) hues[twelfth(p)]++;
  const three = hues.map((n, i) => n + hues[(i + 1) % 12] + hues[(i + 11) % 12]), hue = three.indexOf(Math.max(...three)), same = hued.filter(p => [0, 1, 11].includes((twelfth(p) - hue + 12) % 12)), own = same.length >= tile.length * ENOUGH ? same : tile;
  const at = Array<number>(101).fill(0); for (const p of own) at[Math.max(0, Math.min(100, Math.floor(p.l)))]++;
  let from = 0, most = 0; for (let l = 0; l + BAND <= 101; l++) { const n = at.slice(l, l + BAND).reduce((t, x) => t + x, 0); if (n > most) { most = n; from = l; } }
  const kept = own.filter(p => Math.floor(p.l) >= from && Math.floor(p.l) < from + BAND).sort((a, b) => a.l - b.l), sum = [0, 1, 2].map(c => kept.reduce((t, p) => t + line(p.c[c]), 0) / kept.length);
  return { color: `#${sum.map(v => hex(back(v))).join('')}`, spread: Math.round(kept.at(-1)!.l - kept[0].l), share: Math.round(kept.length / tile.length * 100) / 100 };
}
