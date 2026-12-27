// Finding real products in the catalog and putting them into a job. A product becomes a material when the drawings count it (tile, grout, mortar,
// membrane, trim), and a part when it is bought by the piece (drain, corner, pipe seal, tool). Nothing is filled in that its source does not say.
import { NO_COLOR } from './caps.ts';
import { groutFor, lab } from './wear.ts';
import { areaMm2, lengthMm, type CatalogFile, type Item, type Kind, type Product, type Source } from './catalog.ts';
import { newId, newPack, plainLook, plainMake, plainStone, type Job, type Material, type Part } from './job.ts';
import { conflict } from './library.ts';
import { edgeSaid, finishSaid } from './finishes.ts';
import { colorKey, correct, lookFromWords, tileLookOf } from './looks.ts';
import { tileable } from './surface.ts';
import { area } from './geometry.ts';
import { formatLength, tidy, type Units } from './units.ts';
import { perWords } from './words.ts';
import { layingOf, mateOf, sheetCover } from './sheeted.ts';
import { steamHit, steamText } from './steam.ts';

/** A price as the user's own list gives it. A pack is the box, bag, pail or roll. */
export type OwnPrice = { amount: number; per: 'sqft' | 'm2' | 'piece' | 'sheet' | 'pack' | 'ft' | 'm' };
export type Catalog = { products: Product[]; sources: Map<string, Source>; /** What the user pays, by `ownKey`, with the list and day it is from. Only on this PC. */ own?: Map<string, OwnPrice & { from: string }> };
/** Finds the price of an item again: by maker and item number, or by name where it has none. */
export const ownKey = (p: Pick<Product, 'maker' | 'id'>, i: Pick<Item, 'sku' | 'name'>): string => i.sku ? `${tight(p.maker)}/${tight(i.sku)}` : `${p.id}/${i.name}`;
/** Tile gets the color of looks.ts, whatever a file holds: the average of its maker's picture, else what its name says. Null where neither is known. */
const inWords = (p: Product): Product => p.kind === 'tile' || p.kind === 'mosaic' ? { ...p, items: p.items.map(i => { const look = tileLookOf(p, i)!; return { ...i, color: look.told ? look.color : null }; }) } : p;
/** Tiles the user keeps in their library with another color or pattern than the words gave: every size of that color is drawn their way from then on. Jobs keep what they have. */
export function withLooks(c: Catalog, mine: Material[]): Catalog {
  const all = new Map<string, Pick<Material, 'color' | 'variation' | 'veins' | 'relief' | 'marks' | 'bumps' | 'motif'>>(), looks = ({ color, variation, veins, relief, marks, bumps, motif }: Pick<Material, 'color' | 'variation' | 'veins' | 'relief' | 'marks' | 'bumps' | 'motif'>) => ({ color, variation, veins, relief, ...marks ? { marks } : {}, ...bumps ? { bumps } : {}, ...motif ? { motif } : {} });
  for (const m of mine) {
    const p = m.product ? c.products.find(p => p.id === m.product) : undefined, i = p?.items.find(i => m.sku ? i.sku === m.sku : itemName(p, i) === m.name), was = i && lookFromWords(p!, i);
    if (was && JSON.stringify(looks(m)) !== JSON.stringify(looks(was)) && !flat(m)) all.set(colorKey(p!, i!), looks(m));
  }
  correct(all);
  return { ...c, products: c.products.map(inWords) };
}
/** Kept before there were looks: its one color says nothing against the pattern. */
const flat = (m: Material) => !m.veins.amount && !m.veins.clouds && !m.relief.height && m.variation === 3;
/** Puts the files together. Ids are only unique within a file for sources, so those of all files must agree. */
export const joinCatalog = (files: CatalogFile[]): Catalog => ({ products: files.flatMap(f => f.products.map(inWords)), sources: new Map(files.flatMap(f => f.sources.map(s => [s.id, s] as const))) });

/** Adds the price lists the user brought (brand.ts): their products, their prices, and what a box holds where a maker's page did not say. The later list wins. */
export function withLists(c: Catalog, lists: { maker: string; file: string; read: string; catalog: CatalogFile | null; own: { key: string; price: OwnPrice | null; pieces: number | null; area: string | null }[] }[]): Catalog {
  if (!lists.length) return c;
  const own = new Map<string, OwnPrice & { from: string }>(), packs = new Map<string, { pieces: number | null; area: string | null; source: Source }>(), all = joinCatalog(lists.flatMap(l => l.catalog ?? []));
  for (const [n, l] of [...lists.entries()].sort((a, b) => a[1].read.localeCompare(b[1].read))) for (const o of l.own) {
    if (o.price) own.set(o.key, { ...o.price, from: `${l.file}, read ${l.read}` });
    if (o.pieces || o.area) packs.set(o.key, { pieces: o.pieces, area: o.area, source: { id: `own-pack-${n}`, title: `Your list “${l.file}”`, url: `file:${encodeURIComponent(l.file)}`, by: 'own', dated: '', read: l.read } });
  }
  const sources = new Map([...c.sources, ...all.sources]), makers = new Set(lists.map(l => l.maker));
  const products = !packs.size ? c.products : c.products.map(p => {
    if (!makers.has(p.maker)) return p;
    const from = new Set<Source>(), items = p.items.map(i => { const k = packs.get(ownKey(p, i)); if (!k || i.pack.area || i.pack.pieces || i.pack.kg || i.pack.litres) return i; from.add(k.source); return { ...i, pack: { ...i.pack, kind: i.pack.kind === 'sheet' && (k.pieces ?? 1) > 1 ? 'box' as const : i.pack.kind, pieces: k.pieces, area: k.area } }; });
    if (!from.size) return p;
    for (const s of from) sources.set(s.id, s);
    return { ...p, items, proof: [...p.proof, ...[...from].map(s => ({ source: s.id, page: '', says: 'What a box holds', for: ['pack' as const] }))] };
  });
  return { products: [...products, ...all.products], sources, own };
}
/** Its price as the job needs it, or null when there is none or it is for something the drawings do not count. */
export function listPrice(c: Catalog, p: Product, i: Item, type: Material['type']): Material['price'] {
  const own = c.own?.get(ownKey(p, i)); if (!own) return null;
  const { amount, per } = own, k = i.pack, tile = type === 'tile' || type === 'stone' || type === 'glass' || type === 'set', times = (n: number) => +(amount * n).toFixed(4);
  if (per === 'pack') return { amount, per: 'pack' };
  if (type === 'strip') return per === 'piece' ? { amount, per: k.kind === 'box' ? 'piece' : 'pack' } : per === 'ft' || per === 'm' ? { amount, per } : null;
  if (per === 'sqft' || per === 'm2') return tile || type === 'mortar' || type === 'waterproofing' ? { amount, per } : null;
  if (per === 'ft' || per === 'm') return null;
  // A mosaic is laid by the small piece but sold by the sheet.
  if (p.kind === 'mosaic') return k.kind === 'sheet' ? { amount, per: 'pack' } : k.pieces ? { amount: times(k.pieces), per: 'pack' } : null;
  return tile ? per === 'piece' ? { amount, per } : null : { amount: times(k.pieces ?? 1), per: 'pack' };
}
/** The same for what is bought by the piece: for one of what the part counts. */
export function listPartPrice(c: Catalog, p: Product, i: Item): number | null {
  const own = c.own?.get(ownKey(p, i)); if (!own) return null;
  const { amount, per } = own, k = i.pack, cents = (n: number) => +(amount * n).toFixed(4);
  if (per === 'pack') return amount;
  if (per === 'piece' || per === 'sheet') return cents(k.pieces ?? 1);
  if (per === 'sqft' || per === 'm2') return k.area ? cents(areaMm2(k.area) / (per === 'sqft' ? 304.8 ** 2 : 1e6)) : null;
  return i.size ? cents(lengthMm(i.size[0]) / (per === 'ft' ? 304.8 : 1000)) : null;
}
/** Whether a material carries just what the user's list says, so nobody typed it. */
export function isListPrice(c: Catalog, m: Material): boolean {
  const p = c.own?.size && m.price ? c.products.find(p => p.id === m.product) : undefined, i = p?.items.find(i => m.sku ? i.sku === m.sku : itemName(p, i) === m.name), price = i && listPrice(c, p!, i, m.type);
  return !!price && price.per === m.price!.per && price.amount === m.price!.amount;
}
export type Priced = { id: string; name: string; part: boolean; /** What the job has. */ was: string | null; /** What the list says. */ now: string; from: string; price: Material['price'] | number };
/** Everything in the job that one of the user's lists has a price for, where it is not the price the job has. */
export function listPrices(job: Job, c: Catalog): { empty: Priced[]; other: Priced[] } {
  const out = { empty: [] as Priced[], other: [] as Priced[] }; if (!c.own?.size) return out;
  const byId = new Map(c.products.map(p => [p.id, p])), byNumber = new Map(c.products.flatMap(p => p.items.flatMap(i => i.sku ? [[ownKey(p, i), { p, i }] as const] : []))), find = (x: { product?: string; sku?: string; name: string; maker: string }) => { const p = byId.get(x.product ?? ''), i = p?.items.find(i => x.sku ? i.sku === x.sku : itemName(p, i) === x.name); return i ? { p: p!, i } : x.sku ? byNumber.get(`${tight(x.maker)}/${tight(x.sku)}`) : undefined; };
  const say = (amount: number, per: string) => `${job.currency}${amount} per ${per}`;
  for (const m of job.materials) { const at = find(m), price = at && listPrice(c, at.p, at.i, m.type); if (!price || m.price && m.price.per === price.per && Math.abs(m.price.amount - price.amount) < 0.005) continue; (m.price ? out.other : out.empty).push({ id: m.id, name: m.name, part: false, was: m.price && say(m.price.amount, perWords(m)), now: say(price.amount, perWords(m, price.per)), from: c.own.get(ownKey(at.p, at.i))!.from, price }); }
  for (const x of job.parts) { const at = find(x), price = at && listPartPrice(c, at.p, at.i); if (price === null || price === undefined || x.price !== null && Math.abs(x.price - price) < 0.005) continue; (x.price !== null ? out.other : out.empty).push({ id: x.id, name: x.name, part: true, was: x.price === null ? null : say(x.price, x.unit), now: say(price, x.unit), from: c.own.get(ownKey(at!.p, at!.i))!.from, price }); }
  return out;
}
export const takePrices = (job: Job, list: Priced[]): Job => ({ ...job, materials: job.materials.map(m => { const p = list.find(x => !x.part && x.id === m.id); return p ? { ...m, price: p.price as Material['price'] } : m; }), parts: job.parts.map(x => { const p = list.find(y => y.part && y.id === x.id); return p ? { ...x, price: p.price as number } : x; }) });

/** The kinds in the order a job is built, as the shelves of a tile shop. */
export const SHELVES: { id: string; name: string; kinds: Kind[] }[] = [
  { id: 'tile', name: 'Tile and stone', kinds: ['tile', 'mosaic', 'tile-trim'] },
  { id: 'profiles', name: 'Trim and profiles', kinds: ['edge-profile', 'transition-profile', 'movement-profile', 'cove-profile', 'stair-profile', 'profile-part'] },
  { id: 'setting', name: 'Mortar and grout', kinds: ['mortar', 'epoxy-mortar', 'grout', 'epoxy-grout', 'sealant'] },
  { id: 'waterproofing', name: 'Waterproofing and backing', kinds: ['waterproof-sheet', 'waterproof-liquid', 'band', 'corner', 'seal', 'board', 'fastener', 'uncoupling'] },
  { id: 'shower', name: 'Drains, pans and niches', kinds: ['kit', 'tray', 'curb', 'drain', 'grate', 'niche', 'bench'] },
  { id: 'floor', name: 'Floor prep and warming', kinds: ['primer', 'leveler', 'heat', 'heat-control'] },
  { id: 'fixtures', name: 'Fixtures and glass', kinds: ['shower-set', 'valve-trim', 'valve', 'shower-head', 'shower-arm', 'hand-shower', 'hand-shower-part', 'tub-spout', 'shower-door', 'tub', 'toilet', 'basin', 'faucet', 'sink', 'kitchen-faucet', 'bath-accessory'] },
  { id: 'tools', name: 'Tools and care', kinds: ['spacer', 'leveling', 'trowel', 'blade', 'bit', 'tool', 'sealer', 'cleaner'] },
];
export const KIND_NAMES: Record<Kind, string> = {
  tile: 'Tile', mosaic: 'Mosaic', 'tile-trim': 'Bullnose or trim tile', mortar: 'Mortar', 'epoxy-mortar': 'Epoxy mortar', grout: 'Grout', 'epoxy-grout': 'Epoxy grout', sealant: 'Caulk or sealant', sealer: 'Sealer', cleaner: 'Cleaner', primer: 'Primer', leveler: 'Self-leveler or patch',
  'waterproof-sheet': 'Sheet waterproofing', 'waterproof-liquid': 'Liquid waterproofing', uncoupling: 'Uncoupling membrane', board: 'Backer board', band: 'Seam band', corner: 'Waterproof corner', seal: 'Pipe or valve seal', tray: 'Shower tray', curb: 'Curb', drain: 'Drain', grate: 'Drain grate', niche: 'Niche', bench: 'Bench', kit: 'Whole kit',
  heat: 'Floor warming', 'heat-control': 'Thermostat or sensor', 'edge-profile': 'Edge trim', 'transition-profile': 'Transition', 'movement-profile': 'Movement joint', 'cove-profile': 'Cove', 'stair-profile': 'Stair nosing', 'profile-part': 'Corner or end cap', fastener: 'Screws and washers', spacer: 'Spacers', leveling: 'Leveling clips', trowel: 'Trowel', blade: 'Blade', bit: 'Bit', tool: 'Tool',
  valve: 'Valve behind the wall', 'valve-trim': 'Shower valve trim', 'shower-set': 'Shower set', 'shower-head': 'Shower head', 'shower-arm': 'Shower arm', 'hand-shower': 'Hand shower', 'hand-shower-part': 'Hand shower part', 'tub-spout': 'Tub spout', 'shower-door': 'Glass shower door', tub: 'Bathtub', toilet: 'Toilet',
  basin: 'Wash basin', faucet: 'Bathroom faucet', sink: 'Kitchen sink', 'kitchen-faucet': 'Kitchen faucet', 'bath-accessory': 'Bath accessory',
};

export type Query = { /** Words, sizes ("12 x 24") or an item number, in any order. */ text?: string; shelf?: string; kind?: Kind; maker?: string;
  /** Only products whose source says they suit all of these. */ suits?: ('wet' | 'floors' | 'exterior')[]; /** For a profile: heights from this tile thickness (mm) up to 2 mm more. */ height?: number };
export type Found = { product: Product; /** The items that fit, all of them when the words fit the product itself. */ items: Item[] };

const tidyText = (s: string) => s.toLowerCase().replace(/[®™©]/g, '').replace(/(\d)\s*["”]/g, '$1').replace(/(\d)\s*(?:x|×|by)\s*(?=\d)/g, '$1x').replace(/\s+/g, ' ');
const tight = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const texts = new WeakMap<object, string>();
const once = (of: object, make: () => string) => texts.get(of) ?? (texts.set(of, make()), texts.get(of)!);
const productText = (p: Product) => once(p, () => tidyText([p.maker, p.name, KIND_NAMES[p.kind], p.kind, p.body, p.shape, p.face, p.about].join(' ')) + steamText(p.id));
const itemText = (i: Item) => once(i, () => `${tidyText([i.name, ...i.size ?? [], i.size?.filter(Boolean).join(' x ') ?? '', i.thickness ?? '', i.sku ?? ''].join(' '))} ${tight(i.sku ?? '')}`);
/** A word counts where another begins with it, so "roll" does not find "controlled"; numbers must be whole, so "2x2" does not find "12x24". */
const WHOLE = /^(?:arch|arches|cove|fan|pan|tub)$/, begins = (text: string, word: string) => { let at = -1; while ((at = text.indexOf(word, at + 1)) >= 0) if ((at === 0 || !/[a-z0-9./]/.test(text[at - 1])) && !(/\d$/.test(word) && /[0-9./]/.test(text[at + word.length] ?? ''))) return true; return false; };
/** Words that begin others of another meaning must stand alone, or in the plural: “arch” is not “Architectural Gray”, nor “cove” “cover”. */
const holds = (text: string, word: string) => WHOLE.test(word) ? new RegExp(`(?<![a-z0-9])${word}(?:e?s|ed)?(?![a-z0-9])`).test(text) : begins(text, word);

const TILE_KINDS: readonly Kind[] = ['tile', 'mosaic', 'tile-trim'];
/** Everyday words for a color with a hue, by lightness, strength and hue (CIE Lab). Makers call a pink tile "Blush" or "Rose", so the word is looked for in the color too.
 *  The limits are our own, judged by eye. White, gray and black are left to the names, which say them. */
const HUES: Record<string, (l: number, c: number, h: number) => boolean> = {
  pink: (l, c, h) => l > 62 && c > 8 && (h > 330 || h < 52) && c < 50, red: (l, c, h) => l <= 62 && c > 25 && (h > 340 || h < 42), orange: (l, c, h) => l > 45 && c > 40 && h >= 42 && h < 75, yellow: (l, c, h) => l > 60 && c > 30 && h >= 75 && h < 108,
  green: (_, c, h) => c > 7 && h >= 108 && h < 190, teal: (_, c, h) => c > 7 && h >= 175 && h < 235, blue: (_, c, h) => c > 7 && h >= 225 && h < 300, purple: (_, c, h) => c > 9 && h >= 300 && h < 345, brown: (l, c, h) => l < 55 && c > 10 && c < 45 && h >= 35 && h < 90,
};
const hued = (i: Item, word: string): boolean => { if (!HUES[word] || !i.color) return false; const [l, a, b] = lab(i.color); return HUES[word](l, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360); };

/** Said of what a product is for, and answered by what its maker says of it, not by a word in its name. */
const OUTDOORS = /^(outdoors?|outside|exterior)$/;

export function findProducts({ products }: Catalog, q: Query): Found[] {
  const words = tidyText(q.text ?? '').split(/[\s,;]+/).filter(Boolean), code = tight(q.text ?? ''), kinds = q.kind ? [q.kind] : SHELVES.find(s => s.id === q.shelf)?.kinds;
  return products.flatMap((product): (Found & { rank: number })[] => {
    if (kinds && !kinds.includes(product.kind) || q.maker && product.maker !== q.maker || q.suits?.some(k => product[k] !== 'yes')) return [];
    // A product that its maker rules out for steam is no answer to a search for it.
    const steam = steamHit(words, product.id); if (steam === 'no') return [];
    let items = q.height === undefined ? product.items : product.items.filter(i => i.thickness !== null && lengthMm(i.thickness) > q.height! - 0.36 && lengthMm(i.thickness) <= q.height! + 2);
    if (!items.length) return [];
    // A whole item number wins over everything else.
    const exact = /\d/.test(code) && code.length > 2 ? items.filter(i => i.sku && tight(i.sku) === code) : [];
    if (exact.length) return [{ product, items: exact, rank: 0 }];
    const own = productText(product), rest = words.filter(w => !(OUTDOORS.test(w) && product.exterior !== 'unknown' ? product.exterior === 'yes' : holds(own, w)));
    let byColor = false;
    if (rest.length) {
      const named = items.filter(i => { const t = itemText(i); return rest.every(w => holds(t, w)); }), like = TILE_KINDS.includes(product.kind) && rest.some(w => HUES[w]) ? items.filter(i => { const t = itemText(i); return !named.includes(i) && rest.every(w => holds(t, w) || hued(i, w)); }) : [];
      byColor = !named.length; items = [...named, ...like];
    }
    if (!items.length) return [];
    // What a product is, or is for, counts more than the name of a color, and least of all a word that only begins one: “steam” in “Steamship”.
    const name = tidyText(`${product.maker} ${product.name}`), begun = rest.some(w => /[a-z]$/.test(w) && w.length > 3 && !items.some(i => new RegExp(`\\b${w}(s|es)?\\b`).test(itemText(i))));
    return [{ product, items, rank: words.every(w => holds(name, w)) ? 1 : steam ? 1.5 : byColor ? 4 : begun ? 5 : rest.length ? 3 : 2 }];
  }).sort((a, b) => a.rank - b.rank || (kinds ? kinds.indexOf(a.product.kind) - kinds.indexOf(b.product.kind) : 0)).map(({ product, items }) => ({ product, items }));
}

/** When nothing fits every word: what fits all but the fewest of them, for each way of leaving words out. Sizes and numbers are the last to go, because a tile of another size is another tile. */
export function nearest(c: Catalog, q: Query): { without: string[]; found: Found[] }[] {
  const words = [...new Set(tidyText(q.text ?? '').split(/[\s,;]+/).filter(w => w && !/^(a|an|and|or|the|with|for|in|of|like)$/.test(w)))].slice(0, 8), whole = findProducts(c, { ...q, text: words.join(' ') }), ways = Array.from({ length: 2 ** words.length - 2 }, (_, i) => words.filter((_, k) => (i + 1) >> k & 1));
  if (words.length && whole.length) return [{ without: [], found: whole }]; // only a filler word was in the way
  for (let out = 1; out < words.length; out++) {
    const all = ways.filter(w => w.length === out).flatMap(without => { const found = findProducts(c, { ...q, text: words.filter(w => !without.includes(w)).join(' ') }); return found.length ? [{ without, found }] : []; }), kept = all.filter(x => !x.without.some(w => /\d/.test(w)));
    if (all.length) return (kept.length ? kept : all).sort((a, b) => a.found.length - b.found.length).slice(0, 3);
  }
  return [];
}

/** Where a fact was read, in one line: the title, page, address and day. */
export const sourceLine = (c: Catalog, p: Product, claim?: Product['proof'][number]['for'][number]): string => {
  const x = p.proof.find(x => !claim || x.for.includes(claim)) ?? p.proof[0], s = c.sources.get(x.source)!;
  return `${s.title}${s.dated ? ` (${s.dated})` : ''}${x.page ? s.by === 'own' ? `, ${x.page}` : `, page ${x.page}` : ''}${s.by === 'own' ? '' : `, ${s.url}`}, read ${s.read}`;
};
/** All pages a product was read on. */
export const sourcesOf = (c: Catalog, p: Product): { source: Source; pages: string[] }[] =>
  [...Map.groupBy(p.proof, x => x.source)].map(([id, list]) => ({ source: c.sources.get(id)!, pages: [...new Set(list.map(x => x.page).filter(Boolean))] }));

const TYPES: Partial<Record<Kind, Material['type']>> = { mortar: 'mortar', 'epoxy-mortar': 'mortar', grout: 'grout', 'epoxy-grout': 'grout', sealant: 'sealant', 'waterproof-sheet': 'waterproofing', 'waterproof-liquid': 'waterproofing', uncoupling: 'waterproofing',
  band: 'strip', 'edge-profile': 'strip', 'transition-profile': 'strip', 'movement-profile': 'strip', 'cove-profile': 'strip', 'stair-profile': 'strip', 'tile-trim': 'strip' };
/** What it becomes in a job: a material, or null for a part that is bought by the piece. */
export function materialType(p: Product, i: Item): Material['type'] | null {
  if (p.kind === 'tile' || p.kind === 'mosaic') return !(p.shape === 'other' ? layingOf(p, i) : i.size) ? null : p.body === 'stone' || p.body === 'glass' ? p.body : 'tile';
  const type = TYPES[p.kind] ?? null;
  return type === 'strip' && !i.size ? null : type;
}
/** Product and item, without what both say: "Keystones, 2 in hexagon mosaic" in "Arctic White, 2 in hexagon mosaic". */
export const itemName = (p: Product, i: Item): string => { const said = new Set(p.name.split(', ')); return [p.name, ...i.name.split(', ').filter(x => x && !said.has(x))].join(', '); };

/** 5/16 in: only used, and said, where the source gives no thickness. */
const ASSUMED = 7.9375;
const POUND = 0.45359237, LITRES: Record<string, number> = { gal: 3.785412, gallon: 3.785412, qt: 0.946353, quart: 0.946353, pint: 0.473176, oz: 0.0295735 };
/** The pack a line of a coverage table is for, where the line begins with it: "25 lb bag, 1/4 in trowel". */
function packOf(how: string): { kg?: number; litres?: number } {
  const m = /^(?:([\d.]+) (lb|gal|qt|oz)\b|(pint|quart|gallon)\b)/i.exec(how), unit = (m?.[2] ?? m?.[3])?.toLowerCase(), n = Number(m?.[1] ?? 1);
  return !unit ? {} : unit === 'lb' ? { kg: n * POUND } : { litres: n * LITRES[unit] };
}
const near = (a: number, b: number) => Math.abs(a / b - 1) < 0.03;
/** The lines of its coverage table that are about this item: not those of another pack or another item number. */
export function coverageOf(p: Product, i: Item): Product['coverage'] {
  const has = (how: string, x: Item) => !!x.sku && ` ${how.replace(/[(),]/g, ' ')} `.includes(` ${x.sku} `);
  return p.coverage.filter(({ how }) => {
    if (p.items.some(x => has(how, x))) return has(how, i);
    if (/ part B with one part A\b/.test(how) && /\bpart A\b/.test(i.name)) return true; // the color of a grout of two boxes: one of each makes what the line says
    const { kg, litres } = packOf(how);
    return kg ? i.pack.kg !== null && near(i.pack.kg, kg) : litres ? i.pack.litres !== null && near(i.pack.litres, litres) : true;
  });
}
/** Litres of joint one pack of grout fills, worked out from its maker's coverage table ("25 lb bag, 3 x 6 x 1/4 in tile, 1/8 in joint": 206 sqft); the middle of all lines,
 *  since each is rounded. Null without such a table. A smaller bag of the same powder makes less by its weight; a kit of several parts is not split that way. */
export function groutLitres(p: Product, i: Item): number | null {
  const fills = (lines: Product['coverage']) => lines.flatMap(c => {
    const m = /([\d./ ]+) x ([\d./ ]+) x ([\d./ ]+) in tile, ([\d./ ]+ in) joint$/.exec(c.how);
    if (!m) return [];
    const [l, w, t] = [m[1], m[2], m[3]].map(s => lengthMm(`${s.trim()} in`)), j = lengthMm(m[4].trim());
    return [{ kg: packOf(c.how).kg, litres: areaMm2(c.least) * (1 - l * w / ((l + j) * (w + j))) * t / 1e6 }];
  }), middle = (all: number[]) => all.length ? Math.floor(all.toSorted((a, b) => a - b)[all.length >> 1] * 10) / 10 : null;
  return middle(fills(coverageOf(p, i)).map(x => x.litres)) ?? (p.kind === 'grout' && i.pack.kg ? middle(fills(p.coverage).flatMap(x => x.kg ? [x.litres * i.pack.kg! / x.kg] : [])) : null);
}
/** The lines a person chooses from to have it counted by area. Grout goes by what its joints take, and a pack that states its area needs none. */
export const coverageChoices = (p: Product, i: Item): Product['coverage'] => p.kind === 'grout' || p.kind === 'epoxy-grout' || p.kind === 'sealant' || i.pack.area ? [] : coverageOf(p, i);
/** The line that counts: the one that is named, or the only one there is. */
const lineFor = (p: Product, i: Item, how?: string) => { const all = coverageChoices(p, i); return all.find(x => x.how === how) ?? (all.length === 1 ? all[0] : undefined); };

/** The product as a material, with the id it should get. `coverage` picks the line of its coverage table that counts, such as the trowel; the low end is used. */
export function asMaterial(c: Catalog, p: Product, i: Item, id: string, coverage?: string): Material {
  const type = materialType(p, i);
  if (!type) throw new Error(`${itemName(p, i)} is bought by the piece, so it goes into the job as a part.`);
  const tile = type === 'tile' || type === 'stone' || type === 'glass', strip = type === 'strip', laying = tile ? layingOf(p, i) : null, cover = laying && !i.pack.area ? sheetCover(p, laying) : null, line = lineFor(p, i, coverage), filled = type === 'grout' && !i.pack.litres ? groutLitres(p, i) : null,
    // A width that is not in the list is only needed to draw the piece: its height stands in for it.
    size = i.size && [lengthMm(i.size[0]), i.size[1] ? lengthMm(i.size[1]) : i.thickness ? lengthMm(i.thickness) : 0] as [number, number];
  const hex = tile && p.shape === 'hexagon', chips = p.kind === 'mosaic', area = i.pack.area ? areaMm2(i.pack.area) : cover ? cover.area : !tile && !strip && line ? areaMm2(line.least) : null, noThickness = tile && !i.thickness, covers = strip && p.kind === 'tile-trim' && size && size[1] && !/\b(corner|end)\b/i.test(i.name) /* a single piece, not a run */ ? size[1] : 0, kind = i.pack.kind, look = tile ? tileLookOf(laying?.shape === 'star' ? { ...p, name: p.name.replace(/\bstar\b/i, 'tile') } /* its outline, and no relief */ : p, i) : null, said = tile ? finishSaid(p) : null, edge = tile ? edgeSaid(p) : null;
  return {
    id, name: itemName(p, i), maker: p.maker, type, shape: laying ? laying.shape : tile ? hex ? 'hexagon' : 'rectangle' : 'none',
    size: laying ? laying.size : tile || strip ? hex ? [Math.min(...size!), Math.min(...size!)] : size! : [0, 0], thickness: i.thickness ? lengthMm(i.thickness) : tile ? ASSUMED : 0,
    color: i.color ?? look?.color ?? (strip ? NO_COLOR : '#c9c5bc'), finish: p.face || (strip ? 'satin' : 'matte'), variation: look?.variation ?? (tile ? 3 : 0), ...look ? { veins: look.veins, relief: look.relief } : plainLook(), ...plainMake(), ...plainStone(), ...laying ? { point: laying.point } : {},
    wetAreas: p.wet, floors: p.floors, exterior: p.exterior, dcof: p.dcof, verified: false,
    source: `${sourceLine(c, p, 'sku')}${noThickness ? `. It gives no thickness: ${formatLength(ASSUMED, 'in')} is assumed` : ''}${covers && !i.thickness ? '. It gives no thickness, so how far it stands out is not known' : ''}${filled ? `. One ${i.pack.kind} fills ${filled} litres of joint, worked out from its coverage table` : ''}${[...laying?.said ?? [], ...cover?.said ?? []].map(s => `. ${s}`).join('')}`,
    // A sheet of mosaic is counted by the area of its box: how many sheets that is, is not how many tiles.
    pack: { ...newPack(tile ? kind === 'sheet' ? 'sheet' : kind === 'piece' && i.pack.pieces === 1 && !chips ? 'piece' /* sold singly, as large panels are */ : 'box' : kind === 'piece' && !strip ? 'box' : kind), pieces: (tile && !chips) || strip && kind === 'box' ? i.pack.pieces : null, area: strip ? null : area && tidy(area), litres: type === 'grout' || type === 'sealant' ? i.pack.litres ?? filled : null }, price: listPrice(c, p, i, type),
    ...look?.motif ? { motif: look.motif } : {}, ...look?.marks ? { marks: look.marks } : {}, ...look?.bumps ? { bumps: look.bumps } : {}, ...said?.surface ? { surface: said.surface, finishWords: said.words } : {}, ...edge ? { edge } : {}, ...i.sku ? { sku: i.sku } : {}, product: p.id, ...laying?.laidAs ? { laidAs: laying.laidAs } : {}, ...p.showerFloor ? { showerFloor: p.showerFloor } : {}, ...covers ? { covers } : {}, ...p.joint && (type === 'grout' || type === 'sealant') ? { joints: p.joint.map(s => tidy(lengthMm(s))) as [number, number] } : {}, ...!i.pack.area && line && !tile && !strip ? { packFor: line.how } : {},
  };
}

export const asPart = (c: Catalog, p: Product, i: Item, id: string, count: number, note = ''): Part =>
  ({ id, name: itemName(p, i), maker: p.maker, sku: i.sku ?? '', product: p.id, count, unit: i.pack.kind, note, price: listPartPrice(c, p, i), source: sourceLine(c, p, 'sku'), verified: false });

/** How many packs of it these surfaces take, with the job's waste, or null when its source gives no coverage. Counted on the whole face behind the tile. */
export function enoughFor(job: Job, p: Product, i: Item, surfaces: string[], coverage?: string): number | null {
  const line = lineFor(p, i, coverage), text = i.pack.area ?? line?.least, own = !text && p.kind === 'board' && i.size?.[1] ? lengthMm(i.size[0]) * lengthMm(i.size[1]) : null, one = text ? areaMm2(text) : own;
  if (!one) return null;
  const all = job.surfaces.filter(s => surfaces.includes(s.id)).reduce((t, s) => t + area(tileable(s)), 0);
  return Math.ceil(+(all * (1 + job.rules.wastePercent / 100) / one).toFixed(6));
}

/** A star is laid only with a cross, and the other way round. Where they are sold apart, choosing one puts the other into the job too, unless the job has one: in the color of the same series that stands out from it most like a dark grout would. */
function withMate(job: Job, c: Catalog, p: Product, m: Material): { job: Job; /** The one a layer is made of: always the star. */ id: string } {
  const mate = mateOf(c.products, p), there = mate && job.materials.findLast(x => x.product === mate.id); if (!mate || there) return { job, id: m.shape === 'cross' && there ? there.id : m.id };
  const all = mate.items.filter(i => materialType(mate, i)).map(i => asMaterial(c, mate, i, newId(`${mate.maker} ${i.sku ?? mate.name}`, job.materials.map(x => x.id)))), other = groutFor(m.color, 'strong', all.filter(x => x.color !== m.color), true);
  return { job: other ? { ...job, materials: [...job.materials, other] } : job, id: m.shape === 'cross' && other ? other.id : m.id };
}

export type Use = { /** Put it in the place of this material everywhere in the job. */ replace?: string; coverage?: string; /** For parts. */ count?: number; note?: string };
/** Puts an item into the job. The same one again is not added twice: a part gets the new count. Throws, in words, when it cannot be used that way.
 *  For a cross the id is that of the star it lies with, because a layer is made of stars and takes its crosses along. */
export function useProduct(job: Job, c: Catalog, p: Product, i: Item, use: Use = {}): { job: Job; id: string; part: boolean } {
  const type = materialType(p, i);
  if (use.coverage !== undefined && !coverageChoices(p, i).some(x => x.how === use.coverage)) throw new Error(`${itemName(p, i)} has no coverage to choose for “${use.coverage}”. It has: ${coverageChoices(p, i).map(x => x.how).join('; ') || 'none'}.`);
  const mine = (x: { product?: string; sku?: string; name: string }) => x.product === p.id && (x.sku ?? '') === (i.sku ?? '') && x.name === itemName(p, i);
  if (!type) {
    if (use.replace) throw new Error(`${itemName(p, i)} is bought by the piece, so it cannot take the place of a material.`);
    const had = job.parts.find(mine), id = had?.id ?? newId(`${p.maker} ${i.sku ?? p.name}`, job.parts.map(x => x.id)), next = { ...asPart(c, p, i, id, use.count ?? had?.count ?? 1, use.note ?? had?.note ?? ''), verified: had?.verified ?? false }; if (had && had.price !== null) next.price = had.price;
    return { job: { ...job, parts: had ? job.parts.map(x => x === had ? next : x) : [...job.parts, next] }, id, part: true };
  }
  if (use.replace !== undefined) {
    const old = job.materials.find(m => m.id === use.replace);
    if (!old) throw new Error(`There is no material “${use.replace}” in this job.`);
    const next = asMaterial(c, p, i, old.id, use.coverage), why = conflict(job, next);
    if (why) throw new Error(why);
    return { job: { ...job, materials: job.materials.map(m => m === old ? next : m) }, id: old.id, part: false };
  }
  const had = job.materials.find(m => mine(m) && (use.coverage === undefined || m.packFor === use.coverage));
  if (had) return { ...withMate(job, c, p, had), part: false };
  const id = newId(`${p.maker} ${i.sku ?? p.name}`, job.materials.map(m => m.id)), made = asMaterial(c, p, i, id, use.coverage);
  return { ...withMate({ ...job, materials: [...job.materials, made] }, c, p, made), part: false };
}

/** What the trade calls the size of a tile, when the name of the item ends in it: "Canvas White, 3 x 6" is a 3 x 6, whatever it measures. */
export const calledSize = (i: Item): string | null => /, ([\d\s/.-]+ x [\d\s/.-]+)\b[^,]*$/.exec(i.name)?.[1].trim() ?? null;
/** "10 mm (3/8 in)" stays as printed; this only adds the user's own unit where the source has the other one. */
export const lengthWords = (s: string, units: Units): string => { const mm = lengthMm(s), half = Math.round(mm / 12.7) / 2, own = units === 'in' && mm > 1500 ? `${Math.floor(half / 12)}' ${half % 12}"` : formatLength(mm, units); return tight(own) === tight(s) || (units === 'in') === /in\b|["”]/.test(s) ? s : `${s} (${own})`; };
/** The series a tile belongs to, as its maker calls it: names begin with it. */
export const tileSeries = (p: Product): string => p.name.split(', ')[0];
/** What a tile is made to look like, where its maker sorts it that way ("Marble look"), or the stone it is. */
export const tileLook = (p: Product): string | null => p.body === 'stone' ? 'Real stone' : p.body === 'glass' ? 'Glass' : /\b([a-z]+)[- ]look\b/i.exec(`${p.name} ${p.about}`)?.[1].toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/^(Travertine|Limestone|Slate)$/, 'Stone') ?? null;
