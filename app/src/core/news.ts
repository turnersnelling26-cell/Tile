// What became of the products of a job since they were chosen. A job keeps its own copy of each, which never changes by itself: this only says where the
// catalog has moved on, and what could take the place.
import { areaMm2, lengthMm, type CatalogFile, type Item, type Product } from './catalog.ts';
import type { Job, Material, Part } from './job.ts';
import { asMaterial, itemName, materialType, type Catalog } from './products.ts';
import { colorGap } from './wear.ts';

export type News = { /** The material or part of the job. */ id: string; name: string; what: 'gone' | 'changed'; /** One sentence for a person. */ says: string; /** What is nearest to it in the catalog now. */ instead: { product: string; item: string; name: string }[] };

const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by * Math.max(a, b, 1);
/** What a buyer or setter would have to know, in words. Names, colors on screen and sources are not that. */
function differs(was: Material, now: Material): string[] {
  const out: string[] = [], unlike = <K extends 'wetAreas' | 'floors' | 'exterior' | 'showerFloor'>(k: K, words: string) => { if ((was[k] ?? 'unknown') !== (now[k] ?? 'unknown') && now[k] && now[k] !== 'unknown') out.push(now[k] === 'no' ? `not listed for ${words} any more` : `now listed for ${words}`); };
  if (!near(was.size[0], now.size[0], 0.004) || !near(was.size[1], now.size[1], 0.004)) out.push('another measured size');
  if (now.thickness && was.thickness && !near(was.thickness, now.thickness, 0.02)) out.push('another thickness');
  unlike('floors', 'floors'); unlike('wetAreas', 'wet areas'); unlike('exterior', 'outdoors'); unlike('showerFloor', 'shower floors');
  if (was.joints && now.joints && was.joints.some((x, i) => !near(x, now.joints![i], 0.02))) out.push('another range of joints');
  if (was.pack.pieces && now.pack.pieces && was.pack.pieces !== now.pack.pieces) out.push(`${now.pack.pieces} pieces in a ${now.pack.kind} instead of ${was.pack.pieces}`);
  return out;
}

const same = (p: Product, x: { sku?: string; name: string }) => p.items.find(i => x.sku ? i.sku === x.sku : itemName(p, i) === x.name);
/** Every product of the job that the catalog no longer has, or has with other facts. */
export function newsOf(job: Job, c: Catalog): News[] {
  const products = new Map(c.products.map(p => [p.id, p])), numbers = new Map<string, { p: Product; i: Item }>(); // a product may be sorted differently by now, but its number stays
  for (const p of c.products) for (const i of p.items) if (i.sku) numbers.set(`${p.maker}/${i.sku}`, { p, i });
  const find = (x: { product?: string; sku?: string; name: string; maker: string }) => { const p = products.get(x.product!), i = p && same(p, x); return i ? { p: p!, i } : x.sku ? numbers.get(`${x.maker}/${x.sku}`) ?? null : null; };
  const gone = (x: Material | Part): News => ({ id: x.id, name: x.name, what: 'gone', says: `${x.maker} ${x.name} is not in the catalog any more as it was chosen. It may be discontinued: ask before ordering.`, instead: 'type' in x ? instead(x, c) : [] });
  return [
    ...job.materials.filter(m => m.product).flatMap((m): News[] => {
      const at = find(m); if (!at) return [gone(m)];
      let now: Material; try { now = asMaterial(c, at.p, at.i, m.id, m.packFor); } catch { return []; }
      const list = differs(m, now); return list.length ? [{ id: m.id, name: m.name, what: 'changed', says: `${m.maker} ${m.name} has changed since you chose it: ${list.join(', ')}. This job keeps what it had until you choose it again.`, instead: [{ product: at.p.id, item: at.i.sku ?? at.i.name, name: `${m.name}, as it is now` }] }] : [];
    }),
    ...job.parts.filter(x => x.product).flatMap((x): News[] => find(x) ? [] : [gone(x)]),
  ];
}
/** Up to three of the same kind, size and maker first, nearest in color. */
function instead(m: Material, c: Catalog): News['instead'] {
  const far = (p: Product, i: Item) => (i.color ? colorGap(i.color, m.color) : 40) + (p.maker === m.maker ? 0 : 8) + (i.size?.[1] && m.size[0] ? 60 * Math.abs(Math.log((lengthMm(i.size[0]) * lengthMm(i.size[1])) / Math.max(m.size[0] * m.size[1], 1))) : 0);
  const all = c.products.filter(p => p.items.some(i => materialType(p, i) === m.type)).flatMap(p => p.items.filter(i => materialType(p, i) === m.type).map(i => ({ p, i, d: far(p, i) }))).sort((a, b) => a.d - b.d);
  return all.slice(0, 3).map(({ p, i }) => ({ product: p.id, item: i.sku ?? i.name, name: `${p.maker} ${itemName(p, i)}` }));
}

export type Difference = { fresh: string[]; gone: string[]; changed: string[] };
/** What a newly read catalog has that the old one had not, by item number. */
export function difference(was: CatalogFile, now: CatalogFile): Difference {
  const read = (f: CatalogFile) => new Map(f.products.flatMap(p => p.items.map(i => { const key = i.sku ?? itemName(p, i); return [key, { name: `${itemName(p, i)}${i.sku ? ` (${i.sku})` : ''}`, facts: JSON.stringify([i.size?.map(s => s && Math.round(lengthMm(s) * 4)), i.thickness && Math.round(lengthMm(i.thickness) * 10), i.pack.pieces, i.pack.area && Math.round(areaMm2(i.pack.area) / 1000), p.wet, p.floors, p.exterior, p.showerFloor ?? '']) }] as const; })));
  const a = read(was), b = read(now), names = (m: ReturnType<typeof read>, keep: (key: string) => boolean) => [...m].filter(([k]) => keep(k)).map(([, x]) => x.name);
  return { fresh: names(b, k => !a.has(k)), gone: names(a, k => !b.has(k)), changed: names(b, k => a.has(k) && a.get(k)!.facts !== b.get(k)!.facts) };
}
