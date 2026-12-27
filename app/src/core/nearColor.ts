// Tile by its color over the whole catalog: a designer who has a color in mind does not know which series has it, and its maker calls it “Reef” or “Destiny”.
import type { Item, Product } from './catalog.ts';
import { colorKey, colorSaid, photographed } from './looks.ts';
import { materialType, tileSeries, type Found } from './products.ts';
import { colorGap, lab } from './wear.ts';

/** Colors designers say and makers do not name tile by, so they are kept apart from the words that read a tile's name. Our own values. */
const SPOKEN: Record<string, string> = { aubergine: '#43303f', eggplant: '#43303f', oxblood: '#592a2a', wine: '#5e2c36', petrol: '#1f4a55', tobacco: '#7a5534', whisky: '#a8682e', whiskey: '#a8682e' };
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
      const key = i.name.split(',')[0], had = colors.get(key); if (had) { had.items.push(i); continue; }
      colors.set(key, { product, items: [i], color: i.color, gap: colorGap(want, i.color), read: !!seen, rank: apart(want, i.color) + (seen ? 0 : 4) });
    }
    all.push(...colors.values());
  }
  const series = new Map<string, Set<string>>();
  return all.sort((a, b) => a.rank - b.rank || Number(b.read) - Number(a.read)).filter(n => { const key = `${n.product.maker}/${tileSeries(n.product)}`, had = series.get(key) ?? new Set(), color = n.items[0].name.split(',')[0]; series.set(key, had); if (had.has(color) || had.size >= each) return false; had.add(color); return true; }).map(({ rank, ...n }) => n);
}
/** How near a color is, as a designer would say it (CIE 1976). Our own words. */
export const howNear = (gap: number): string => gap < 5 ? 'the same to the eye' : gap < 11 ? 'close' : gap < 20 ? 'a neighbor' : 'far off';
