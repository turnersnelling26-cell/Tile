// Edge trim of the catalog that goes with a tile: each profile in each finish once, in the lowest height that is not under the tile.
import type { Item, Product } from './catalog.ts';
import { cutFrom, isTile, type Job, type Material, type Surface } from './job.ts';
import { lengthMm } from './catalog.ts';
import type { Catalog } from './products.ts';
import { lowOf } from './raised.ts';

/** mm a profile may be lower than the tile, and higher: mortar evens out what is left. Makers sell the 6 mm size as 1/4 in, which is 0.35 mm more, so that much is no difference. */
export const TRIM_UNDER = 0.36, TRIM_OVER = 3.2;
export type TrimFit = { p: Product; i: Item; /** mm */ high: number };
/** The thickest tile laid on a surface, which its trim has to reach; 0 where nothing is laid. */
export function trimHeight(job: Job, s: Surface): number {
  const ids = job.layers.flatMap(l => l.surface === s.id && (l.type === 'field' || l.type === 'border') ? l.type === 'field' ? [l.material] : l.fill.type === 'tile' ? [l.fill.material] : l.fill.stones.map(x => x.material) : []);
  return Math.max(0, ...job.materials.filter(m => isTile(m) && ids.includes(m.id)).map(m => m.thickness));
}
/** The tile laid in a job that a profile of this height goes with, and that it does not, where the profile may lie; the usual heights of its finish that go with the second. */
export function trimAgainst(job: Job, p: Product, i: Item): { fits: Material[]; not: Material[]; heights: Item[] } {
  const high = i.thickness ? lengthMm(i.thickness) : 0, laid = new Set(job.layers.flatMap(l => l.type === 'field' && !(p.floors === 'no' && job.surfaces.find(s => s.id === l.surface)?.type === 'floor') ? cutFrom(l) : [])), tiles = p.kind === 'edge-profile' && high ? job.materials.filter(m => isTile(m) && laid.has(m.id)) : [];
  const goes = (n: number, m: Material) => n >= lowOf(m) - TRIM_UNDER && n <= m.thickness + TRIM_OVER, not = tiles.filter(m => !goes(high, m)), finish = i.name.split(', ')[0];
  return { fits: tiles.filter(m => goes(high, m)), not, heights: p.items.filter(x => x.name.split(', ')[0] === finish && x.thickness && not.some(m => goes(lengthMm(x.thickness!), m)) && !/ length$/.test(x.name)) };
}
/** What fits, one of each profile first and then its other finishes, so that the first dozen shows the whole range. `words`: only what says all of them. */
export function trimFits(c: Catalog, thick: number, floor: boolean, words = ''): TrimFit[] {
  if (!thick) return [];
  const asked = words.toLowerCase().split(/\s+/).filter(Boolean), rows = c.products.filter(p => p.kind === 'edge-profile' && !(floor && p.floors === 'no')).map(p => {
    const by = new Map<string, TrimFit>();
    for (const i of p.items) {
      const high = i.thickness ? lengthMm(i.thickness) : 0, finish = i.name.split(', ')[0];
      if (!high || high < thick - TRIM_UNDER || high > thick + TRIM_OVER || !asked.every(w => `${p.maker} ${p.name} ${i.name} ${i.sku ?? ''}`.toLowerCase().includes(w))) continue;
      const had = by.get(finish); // the usual length before special ones
      if (!had || high < had.high || high === had.high && / length$/.test(had.i.name) && !/ length$/.test(i.name)) by.set(finish, { p, i, high });
    }
    return [...by.values()];
  }).filter(r => r.length);
  const out: TrimFit[] = [], most = Math.max(0, ...rows.map(r => r.length));
  for (let n = 0; n < most; n++) for (const r of rows) if (r[n]) out.push(r[n]);
  return out;
}

/** The same profile in the same finish, in the height that goes with the tile of this surface: thinner tile on a curb than on the walls takes a lower one. Null where this height goes, where nothing is laid, and where its maker has none that does. */
export function heightFor(job: Job, p: Product, i: Item, s: Surface): Item | null {
  const tiles = job.materials.filter(m => isTile(m) && job.layers.some(l => l.surface === s.id && l.type === 'field' && cutFrom(l).includes(m.id))), high = (x: Item) => x.thickness ? lengthMm(x.thickness) : 0; if (p.kind !== 'edge-profile' || !high(i) || !tiles.length) return null;
  const goes = (n: number) => tiles.every(m => n >= lowOf(m) - TRIM_UNDER && n <= m.thickness + TRIM_OVER), finish = i.name.split(', ')[0]; if (goes(high(i))) return null;
  return p.items.filter(x => x.name.split(', ')[0] === finish && high(x) && goes(high(x)) && !/ length$/.test(x.name)).sort((a, b) => high(a) - high(b))[0] ?? null;
}
