// Tile by its color over the whole catalog: a designer who has a color in mind does not know which series has it, and its maker calls it “Reef” or “Destiny”.
import type { Item, Product } from './catalog.ts';
import { colorKey, colorSaid, photographed } from './looks.ts';
import { materialType, tileSeries, type Found } from './products.ts';
import { colorGap, lab } from './wear.ts';

/** Colors designers say and makers do not name tile by, so they are kept apart from the words that read a tile's name. Our own values. */
const SPOKEN: Record<string, string> = { aubergine: '#43303f', eggplant: '#43303f', oxblood: '#592a2a', wine: '#5e2c36', petrol: '#1f4a55', tobacco: '#7a5534', whisky: '#a8682e', whiskey: '#a8682e' };
/** A plain word means a clear color of that name, not the grayish middle that tile called so has in its maker's pictures. Only the bare word: “pale green” and “sage” stay what they are. */
const PLAIN: Record<string, string> = { green: '#3f7f57', blue: '#2f6199', yellow: '#e5bd42', pink: '#dc9da3', red: '#a83029', orange: '#d9712c', purple: '#5f477c' };
const WORD = new Map(Object.entries(PLAIN).map(([word, hex]) => [hex, word]));
/** How far a tile is from a plain word of color, on the scale of `colorGap`: its hue counts, and that it is clear and not grayish; light or dark hardly, for a bottle green is as green as a grass one. Null when `want` is no plain word. */
export function plainOff(want: string, has: string, called = ''): number | null {
  const word = WORD.get(want); if (!word) return null;
  const [p, q] = [lab(want), lab(has)], hue = (x: readonly number[]) => Math.atan2(x[2], x[1]) * 180 / Math.PI, turned = Math.abs(hue(p) - hue(q)) % 360, clear = (x: readonly number[]) => Math.hypot(x[1], x[2]) / Math.hypot(...x), pale = p[0] > 65; // pink and yellow are light, or they are brown
  const off = Math.min(turned, 360 - turned); return off * 0.35 + Math.max(0, off - 45) * 0.6 /* past that it is another color */ + 60 * Math.max(0, Math.min(0.6, clear(p)) - clear(q)) + Math.max(0, 18 - Math.hypot(q[1], q[2])) + Math.abs(p[0] - q[0]) * (pale ? 0.8 : 0.2) + Math.max(0, 20 - q[0]) * 0.8 - (new RegExp(`\\b${word}\\b`, 'i').test(called.split(',')[0]) ? 5 : 0);
}
/** Between blue and green, however it is said: one color, and not a blue with a green beside it. */
export const BLUE_GREEN = /\b(?:(?:blue|bluish|blueish)[ -]+(?:green|greenish)|(?:green|greenish)[ -]+blue)\b/gi;
const SEA_GREEN = /\b(?:sea|ocean)[ -]?green\b/i, between = (a: string, b: string) => `#${[1, 3, 5].map(k => Math.round((parseInt(a.slice(k, k + 2), 16) + parseInt(b.slice(k, k + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`;
/** As a hex color: “#5f7f63” itself, or the words “pale sage”, “dark moss green”. Null when no word is a color. */
export function wantedColor(words: string): { color: string; said: string } | null {
  const hex = /^#?([0-9a-f]{6})$/i.exec(words.trim()); if (hex) return { color: `#${hex[1].toLowerCase()}`, said: '' };
  const spoken = words.toLowerCase().split(/[^a-z]+/).find(w => Object.hasOwn(SPOKEN, w)); if (spoken) return { color: SPOKEN[spoken], said: spoken };
  const both = words.replace(BLUE_GREEN, 'teal'), said = colorSaid(both); if (!said) return null;
  // Sea green leans to green, and is still no plain green: halfway to a light teal.
  if (SEA_GREEN.test(both)) return { color: between(said.color, colorSaid(both.replace(SEA_GREEN, 'light teal'))!.color), said: said.words };
  if (Object.hasOwn(PLAIN, said.words) && both === words) return { color: PLAIN[said.words], said: said.words };
  return { color: said.color, said: both !== words ? said.words.replace('teal', 'blue-green') : said.words };
}
export type Near = { product: Product; /** One color in every size it is sold in. */ items: Item[]; color: string; gap: number; /** Read from its maker's picture, not worked out from its name. */ read: boolean };
/** Light or dark counts for less than hue: a tile a little paler is still the color asked for, one that is greener is not. Our own judgment. */
const apart = (want: string, has: string): number => { const [p, q] = [lab(want), lab(has)]; return Math.hypot((p[0] - q[0]) * 0.7, p[1] - q[1], p[2] - q[2]); };
/** What was found, by nearness of its color. No series fills the list: each gives `each` colors at most. Blends, which are no one color, are left out. */
export function byColor(found: Found[], want: string, each = 2): Near[] {
  const all: (Near & { rank: number })[] = [];
  for (const { product, items } of found) {
    if (product.kind !== 'tile' && product.kind !== 'mosaic') continue;
    const colors = new Map<string, Near & { rank: number }>();
    for (const i of items) {
      if (!i.color || !materialType(product, i)) continue; const seen = photographed(colorKey(product, i)); if (seen?.mixed) continue;
      const key = i.name.split(',')[0], had = colors.get(key); if (had) { had.items.push(i); continue; } const plain = plainOff(want, i.color, i.name);
      colors.set(key, { product, items: [i], color: i.color, gap: plain === null ? colorGap(want, i.color) : Math.max(6, plain) /* a word is no sample to be the same as */, read: !!seen, rank: (plain ?? apart(want, i.color)) + (seen ? 0 : 4) });
    }
    all.push(...colors.values());
  }
  const series = new Map<string, Set<string>>();
  return all.sort((a, b) => a.rank - b.rank || Number(b.read) - Number(a.read)).filter(n => { const key = `${n.product.maker}/${tileSeries(n.product)}`, had = series.get(key) ?? new Set(), color = n.items[0].name.split(',')[0]; series.set(key, had); if (had.has(color) || had.size >= each) return false; had.add(color); return true; }).map(({ rank, ...n }) => n);
}
/** How near a color is, as a designer would say it (CIE 1976). Our own words. */
export const howNear = (gap: number): string => gap < 5 ? 'the same to the eye' : gap < 11 ? 'close' : gap < 20 ? 'a neighbor' : 'far off';
