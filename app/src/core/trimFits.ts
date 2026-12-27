// Edge trim of the catalog that goes with a tile: each profile in each finish once, in the lowest height that is not under the tile.
import type { Item, Product } from './catalog.ts';
import { isTile, type Job, type Surface } from './job.ts';
import { lengthMm } from './catalog.ts';
import type { Catalog } from './products.ts';

/** mm a profile may be lower than the tile, and higher: mortar evens out what is left. Makers sell the 6 mm size as 1/4 in, which is 0.35 mm more, so that much is no difference. */
export const TRIM_UNDER = 0.36, TRIM_OVER = 3.2;
export type TrimFit = { p: Product; i: Item; /** mm */ high: number };
/** The thickest tile laid on a surface, which its trim has to reach; 0 where nothing is laid. */
export function trimHeight(job: Job, s: Surface): number {
  const ids = job.layers.flatMap(l => l.surface === s.id && (l.type === 'field' || l.type === 'border') ? l.type === 'field' ? [l.material] : l.fill.type === 'tile' ? [l.fill.material] : l.fill.stones.map(x => x.material) : []);
  return Math.max(0, ...job.materials.filter(m => isTile(m) && ids.includes(m.id)).map(m => m.thickness));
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
