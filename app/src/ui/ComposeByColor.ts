// From a color to tile a wall can be composed of: the catalog's own search by color (core/nearColor.ts), narrowed to tile that comes in several tones, each made into what the ready colors of the composer are (Family).
import type { Found } from '../core/products.ts';
import { asMaterial, calledSize, findProducts, materialType, tileSeries, type Catalog } from '../core/products.ts';
import type { Item, Product } from '../core/catalog.ts';
import type { Material } from '../core/job.ts';
import { byColor, howNear } from '../core/nearColor.ts';
import { sameFace } from '../core/mix.ts';
import { firstTones, type Family } from '../core/readyCompositions.ts';
import { colorGap, lab, usualPattern } from '../core/wear.ts';

/** One real tile near the color, and how a wall of it begins. */
export type ColorTile = { family: Family; m: Material; /** Such as “close”. */ near: string };
/** Our own choice: fewer tones make no passage; more cards than this are not looked through. */
const TONES = 3, MOST = 24, IN = 25.4, /** Smaller chips (mm²) lie by the thousand on a wall, and none of them is seen; larger tile (mm) is a wall of a few pieces. */ SMALLEST = 3 * IN * IN, LARGEST = 9 * IN;
/** How far a size is from one that shows a picture on a wall well: about 4 in on its short side, and no longer than 12. */
const offSize = (m: Material) => { const [short, long] = m.size.toSorted((a, b) => a - b); return Math.abs(Math.log(short / (3.6 * IN))) + 2 * Math.max(0, Math.log(long / (12.5 * IN))) + 3 * Math.max(0, Math.log(2 * IN / short)); };

/** Whether a tone stands beside the color asked for without taking the wall from it: what is nearly gray goes with all, a paler one may be a warm neutral, any other must be of its own hue (CIELAB). Without this sage came with a pinkish brown,
 *  and orange with teal. Our own measure. */
const akin = (own: string, other: string): boolean => { const [[l, a, b], [m, c, d]] = [lab(own), lab(other)], strong = Math.hypot(a, b), its = Math.hypot(c, d), turn = Math.abs(Math.atan2(b, a) - Math.atan2(d, c)) * 180 / Math.PI, apart = Math.min(turn, 360 - turn); return its <= 7 || (strong <= 8 ? its <= 14 : apart <= 35 || m > l + 5 && its <= 13 && apart <= 60); };
/** Where the ready picture Fade has its middle (percent of the height) so that the color asked for takes most of the wall. */
export const middleFor = (f: Family): number => { const k = f.tones.findIndex(t => t[0].split(',')[0] === f.name); return Math.round((80 - 60 * k / (f.tones.length - 1)) / 5) * 5; };
/** The colors of its product in one size that make an even passage with it, from dark to light. */
function familyOf(catalog: Catalog, p: Product, item: Item): { family: Family; m: Material } | null {
  const own = asMaterial(catalog, p, item, 'by-color'); if (own.motif || own.shape !== 'rectangle' && own.shape !== 'hexagon' || Math.max(...own.size) > 16 * IN || own.size[0] * own.size[1] < SMALLEST) return null;
  const seen = new Set([item.name]), others = p.items.flatMap(i => { if (!i.color || seen.has(i.name) || !akin(item.color!, i.color) || !materialType(p, i)) return []; seen.add(i.name); const m = asMaterial(catalog, p, i, 'by-color'); return m.motif || !sameFace(m, own) ? [] : [{ i, color: i.color }]; });
  if (others.length < TONES - 1) return null;
  const tones = firstTones({ i: item, color: item.color! }, others), [short, long] = own.size.toSorted((a, b) => a - b), tall = own.shape === 'rectangle' && long / short >= 2.5, size = calledSize(item); if (tones.length < TONES || tones.some((t, i) => i && colorGap(t.color, tones[i - 1].color) < 4)) return null;
  return { m: own, family: { id: `${p.id}/${item.name}`, name: item.name.split(',')[0], tile: `${p.maker} ${tileSeries(p)}${size ? `, ${size}` : ''}`, product: p.id, tones: tones.map(t => [t.i.name, t.color]),
    // Laid as such tile usually is; long tile stands, as in the ready colors.
    pattern: (own.shape === 'rectangle' ? long / short >= 1.8 ? 'running-bond' : 'grid' : usualPattern(own)) as Family['pattern'], turned: tall ? 90 : 0, ready: 'fade' } };
}
/** The nearest tile first. `wet`: only what its source says suits wet walls. */
export function tilesByColor(catalog: Catalog, color: string, wet: boolean): ColorTile[] {
  const all = findProducts(catalog, { text: '', shelf: 'tile', suits: wet ? ['wet'] : [] }).filter((f: Found) => f.product.kind !== 'tile-trim' && f.items.length >= TONES), out: ColorTile[] = [], had = new Map<string, Material[]>();
  // One card for each color of a series, in the size that shows a picture best. The same glaze on another line of its maker is another card only when the tile has another form.
  for (const n of byColor(all, color, 2)) {
    if (n.gap >= 20 && out.length >= 8) break;
    const [best] = n.items.map(i => familyOf(catalog, n.product, i)).filter(f => !!f).sort((a, b) => offSize(a.m) - offSize(b.m) || b.family.tones.length - a.family.tones.length); if (!best) continue;
    const key = `${n.product.maker}/${n.color}`, form = (m: Material) => `${m.shape}/${Math.max(...m.size) / Math.min(...m.size) >= 1.8}`, same = had.get(key) ?? []; if (same.some(m => form(m) === form(best.m))) continue; had.set(key, [...same, best.m]);
    out.push({ ...best, near: howNear(n.gap) });
  }
  const fine = out.filter(t => Math.min(...t.m.size) <= LARGEST); return (fine.length >= 6 ? fine : out).slice(0, MOST);
}
