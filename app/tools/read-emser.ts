// Reads Emser's tile from the lists its own shop pages load (public, without a login), 48 products at a time: under a hundred requests, and some four hundred for the answers those lists leave out, instead of one for each of its 3900 pages. Raw answers are kept in runs/emser and
// not asked for again; --fresh reads anew. What the catalog needs goes into server/readers/known/emser.json.gz.
//   node tools/read-emser.ts [--fresh] [--kept]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { politePages, type Get } from '../server/readers/polite.ts';

const SITE = 'https://www.emser.com', folder = new URL('../runs/emser/', import.meta.url), known = new URL('../server/readers/known/emser.json.gz', import.meta.url), fresh = process.argv.includes('--fresh'), only = process.argv.includes('--kept'), today = new Date().toISOString().slice(0, 10);
mkdirSync(folder, { recursive: true });
/** The service answers in XML unless JSON is asked for. */
const json: Get = async url => { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; tile-catalog-reader)', accept: 'application/json' }, signal: AbortSignal.timeout(120_000) }); return { status: r.status, body: new Uint8Array(await r.arrayBuffer()) }; };
const pages = politePages({ folder: '', pause: 6000, get: json });
async function ask(name: string, path: string): Promise<any> {
  const at = new URL(`${name}.json.gz`, folder); if (existsSync(at) && !fresh) return JSON.parse(gunzipSync(readFileSync(at)).toString('utf8')); if (only) throw new Error(`${name} was not read yet`);
  const b = await pages.bytes(SITE + path); if (!b) throw new Error(`${path} has nothing`); const text = Buffer.from(b).toString('utf8'), made = JSON.parse(text); writeFileSync(at, gzipSync(text)); return made;
}
type Shelf = { id: string; name: string; shortDescription: string; subCategories: Shelf[] | null };
const deep = (l: Shelf[] | null): Shelf[] => (l ?? []).flatMap(c => [c, ...deep(c.subCategories)]), shelves = deep((await ask('categories', '/api/v1/categories?maxDepth=3')).categories), called = (n: string) => shelves.find(c => (c.shortDescription || c.name) === n)!;
/** Vinyl is no tile. */
const read = [...called('Shop by Material').subCategories!.filter(c => !/vinyl/i.test(c.shortDescription || c.name)), called('Trim')], rows = new Map<string, object>(), ids = new Map<string, string>(), saysOf = (p: { attributeTypes?: { label: string; attributeValues: { valueDisplay: string }[] }[] }) => Object.fromEntries((p.attributeTypes ?? []).map(a => [a.label, a.attributeValues.map(v => v.valueDisplay).join('; ')]));
for (const c of read) {
  const shelf = c.shortDescription || c.name, slug = shelf.toLowerCase().replace(/[^a-z]+/g, '-'); let last = 1, had = 0, all = 0;
  for (let n = 1; n <= last; n++) {
    const l = await ask(`${slug}-${n}`, `/api/v2/products?categoryId=${c.id}&page=${n}&pageSize=48&sort=2&expand=attributes`); last = l.pagination.numberOfPages; all = l.pagination.totalItemCount;
    for (const p of l.products ?? []) {
      had++; ids.set(p.productNumber, p.id); const old = rows.get(p.productNumber) as { shelves: string[] } | undefined; if (old) { if (!old.shelves.includes(shelf)) old.shelves.push(shelf); continue; }
      rows.set(p.productNumber, { sku: p.productNumber, title: p.productTitle, path: p.canonicalUrl, shelves: [shelf], units: (p.unitOfMeasures ?? []).map((u: { unitOfMeasure: string; qtyPerBaseUnitOfMeasure: number }) => [u.unitOfMeasure, u.qtyPerBaseUnitOfMeasure]), image: p.mediumImagePath ?? '', says: saysOf(p) });
    }
  }
  console.log(`${shelf}: ${had} of ${all}`);
}
// Some lists leave the answers out (where it may go, thickness, slip). They do not depend on the color, so one item of each size and finish is asked for by itself, and what it says is kept in runs/emser/items.json.
type Told = { sku: string; title: string; shelves: string[]; says: Record<string, string> }; const items = new URL('items.json', folder), told: Record<string, Record<string, string>> = existsSync(items) && !fresh ? JSON.parse(readFileSync(items, 'utf8')) : {}, sizes = Map.groupBy([...rows.values()] as Told[], r => r.title.replace(/, .*(?=, )/, ''));
for (const list of sizes.values()) {
  if (list[0].shelves.includes('Trim') || list.some(r => r.says['Shower Wall'])) continue; const r = list.find(x => told[x.sku]) ?? list[0];
  if (!told[r.sku]) { if (only) continue; const b = await pages.bytes(`${SITE}/api/v2/products/${ids.get(r.sku)}?expand=attributes`); told[r.sku] = b ? saysOf(JSON.parse(Buffer.from(b).toString('utf8'))) : {}; writeFileSync(items, JSON.stringify(told)); }
  r.says = { ...r.says, ...told[r.sku] };
}
/** What only the warehouse needs. */
for (const r of rows.values() as Iterable<Told>) for (const k of Object.keys(r.says)) if (/EDI|IMGLPT|IMLNTY|IMPRP|IMSRP|IMSTKT|by CT|Pallet|Case |Carton Thickness|Supplier|Manufacturer ID|Lot Assign|Freight|ABC Code|Receipt/.test(k)) delete r.says[k];
writeFileSync(known, gzipSync(JSON.stringify({ read: today, rows: [...rows.values()].sort((a: any, b: any) => a.sku < b.sku ? -1 : 1) }), { level: 9 }));
console.log(`${rows.size} products, ${pages.asked()} requests`);
