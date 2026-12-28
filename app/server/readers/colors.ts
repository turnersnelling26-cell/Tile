// The average color of a tile, from the picture on its maker's site. Names say too little ("Aurora") or mislead ("Reef" is a mossy green). Allowed by the owner on 2026-12-26: one number for each color, and nothing else.
// A small copy is held in memory while it is counted and then dropped; it is never written down, shown or copied from. Pattern, veins and texture are not read.
import { lab } from '../../src/core/wear.ts';

export type Pixels = { width: number; height: number; /** Red, green, blue, alpha. */ data: Uint8ClampedArray | Uint8Array };
/** `spread`: how far the middle of its pixels lies from light to dark (L*). High where a sheet mixes several colors, and one average says little. */
export type Average = { color: string; spread: number };

/** Pages show other tile too, rooms, and people. Only a picture that is named by the code of this color, and by no room or scene, counts. */
const SCENE = /(?:^|[_\-])(?:res|rs|com|hos|gd|room|roomscene|bathroom|kitchen|pantry|basementbar|lodge|banner|animation|lifestyle|cu\d+|mf|trim|bn|bullnose|info|cornershelf|shelf)(?:\d|[_\-.]|$)/i;
export const isScene = (name: string): boolean => SCENE.test(name);
const parts = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').normalize('NFD').replace(/[\u0300-\u036f']/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
/** The best pictures of one color among the names on the maker's pages, best first. `codes` are its color codes, which lead the name of a picture of the tile itself and stand further back in that of a project; without a hit, every word of the series and the color must be in the name. */
export function picturesOf(names: { name: string; words: Set<string> }[], codes: string[], series: string, color: string): string[] {
  const code = codes.map(c => c.toLowerCase()), lead = (n: string) => n.split('/').at(-1)!.toLowerCase().split(/[_\-]/).slice(0, 3), hits = names.filter(n => lead(n.name).some(w => code.includes(w))), s = parts(series), c = parts(color), has = (n: { words: Set<string> }, l: string[]) => l.length > 0 && l.every(w => n.words.has(w));
  const all = hits.length ? hits : names.filter(n => has(n, s) && has(n, c));
  // The same code can stand for the same glaze in another series. One plain tile says more than a sheet with its joints, and a sheet more than a raised or cut piece.
  const worth = ({ name: n, words }: typeof names[number]) => (has({ words }, s) ? -2 : 0) + (has({ words }, c) ? -3 : 0) + (/swatch/i.test(n) ? -2 : 0) + (/msc|mosaic|hex|arab|picket|herring|penny/i.test(n) ? 4 : 0) + (/wave|flut|deco|struct|3d|bevel|angle|grid|\bmix/i.test(n) ? 3 : 0) + (/silo/i.test(n) ? -1 : 0);
  return all.toSorted((a, b) => worth(a) - worth(b) || a.name.length - b.name.length || (a.name < b.name ? -1 : 1)).map(n => n.name);
}
/** Names of pictures, ready for `picturesOf`, without rooms and scenes. An address is taken by its last part. */
export const listed = (names: string[]) => names.filter(n => !isScene(n.split('/').at(-1)!)).map(name => ({ name, words: new Set(parts(name.split('/').at(-1)!.replace(/\.\w+$/, ''))) }));

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
const line = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, back = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** White at least this bright, joined to the edge of the picture, is the paper it lies on and not the tile. */
const PAPER = 251;
/** Null when hardly anything but paper is in the picture. The lightest and darkest sixth (gleam, joints, shadow) do not count. */
export function averageOf({ width, height, data }: Pixels, /** The tile fills the picture: white at its edge is tile as well. */ whole = false): Average | null {
  const n = width * height, paper = new Uint8Array(n), next: number[] = [], white = (i: number) => data[i * 4 + 3] < 128 || data[i * 4] >= PAPER && data[i * 4 + 1] >= PAPER && data[i * 4 + 2] >= PAPER;
  const see = (i: number) => { if (!paper[i] && white(i)) { paper[i] = 1; next.push(i); } };
  if (!whole) { for (let x = 0; x < width; x++) { see(x); see(n - 1 - x); } for (let y = 0; y < height; y++) { see(y * width); see(y * width + width - 1); } }
  while (next.length) { const i = next.pop()!, x = i % width; if (x) see(i - 1); if (x < width - 1) see(i + 1); if (i >= width) see(i - width); if (i < n - width) see(i + width); }
  const tile: { l: number; i: number }[] = []; for (let i = 0; i < n; i++) if (!paper[i]) tile.push({ i, l: 0.2126 * line(data[i * 4]) + 0.7152 * line(data[i * 4 + 1]) + 0.0722 * line(data[i * 4 + 2]) });
  if (tile.length < n * 0.05 || tile.length < 50) return null;
  tile.sort((a, b) => a.l - b.l || a.i - b.i); const mid = tile.slice(Math.floor(tile.length / 6), Math.ceil(tile.length * 5 / 6)), sum = [0, 1, 2].map(c => mid.reduce((t, { i }) => t + line(data[i * 4 + c]), 0) / mid.length);
  const l = ({ i }: { i: number }) => lab(`#${[0, 1, 2].map(c => hex(data[i * 4 + c])).join('')}`)[0];
  return { color: `#${sum.map(v => hex(back(v))).join('')}`, spread: Math.round(l(mid.at(-1)!) - l(mid[0])) };
}
/** Opens a picture in memory only. */
export async function pixelsOf(bytes: Uint8Array): Promise<Pixels> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas'), image = await loadImage(Buffer.from(bytes)), by = Math.min(1, 240 / Math.max(image.width, image.height)), width = Math.max(1, Math.round(image.width * by)), height = Math.max(1, Math.round(image.height * by)), c = createCanvas(width, height).getContext('2d');
  c.drawImage(image, 0, 0, width, height); return { width, height, data: c.getImageData(0, 0, width, height).data };
}
