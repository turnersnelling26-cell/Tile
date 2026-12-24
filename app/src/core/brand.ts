// A price list or showroom list the user brings (server/readers/table.ts makes a table of it), read into products for the catalog and into the user's own prices.
//
// It works in two steps, so that a person can see and correct what was understood: `guessLayout` says which column is what, `readList` turns the rows into items.
// Nothing is made up: what a row does not say stays unknown, what cannot be used is left out with the reason, and every item keeps the words of its row.
import { areaMm2, faults, lengthMm, readCatalog, type CatalogFile, type Item, type Kind, type Product } from './catalog.ts';
import { list, nullable, num, obj, oneOf, str, type Infer } from './schema.ts';
import { itemName, KIND_NAMES, ownKey, type Catalog, type OwnPrice } from './products.ts';
import { plural } from './words.ts';

/** What was found in the file. `at` says where a row is, as the user would look for it: "row 12", "page 3". */
export type Table = { /** Sheet of a workbook, or empty. */ name: string; rows: { at: string; cells: string[] }[] };

export const FIELDS = ['sku', 'series', 'name', 'color', 'finish', 'size', 'actual', 'thickness', 'body', 'kind', 'pieces', 'area', 'price', 'per', 'dcof'] as const;
export type Field = typeof FIELDS[number];
export const FIELD_NAMES: Record<Field, string> = { sku: 'Item number', series: 'Series', name: 'Description', color: 'Color', finish: 'Finish', size: 'Size', actual: 'Measured size', thickness: 'Thickness', body: 'Made of', kind: 'Kind of product', pieces: 'Pieces in a box', area: 'Area in a box', price: 'My price', per: 'Price is per', dcof: 'Wet DCOF' };
export const PERS = ['sqft', 'm2', 'piece', 'sheet', 'pack', 'ft', 'm'] as const;
export type Per = typeof PERS[number];
export const PER_NAMES: Record<Per, string> = { sqft: 'square foot', m2: 'square metre', piece: 'piece', sheet: 'sheet', pack: 'box, bag or roll', ft: 'foot', m: 'metre' };
export const BODIES = ['porcelain', 'ceramic', 'stone', 'glass', 'cement', 'metal'] as const;
export type Body = '' | typeof BODIES[number];

/** Which column is what, and where the rows begin. */
export type Layout = { /** First row below the heading. */ first: number; /** The headings, for the user to compare. */ heads: string[]; columns: (Field | '')[] };
/** What counts where a row does not say it itself. Empty: such a row is asked about. */
export type Usual = { kind: Kind; body: Body; per: Per | ''; /** Unit of sizes that have none. */ unit: 'in' | 'cm' | 'mm' };

const low = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim(), tight = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const BOXES = '(?:box|bx|ctn|carton|case|cs|crt|pack|pk)';
/** The first that fits decides; the later ones are for less certain headings. */
const HEADS: [Field, RegExp][] = [
  ['dcof', /\bdcof\b/],
  ['area', new RegExp(`(?:\\bs\\.? ?f\\b|sq\\.? ?ft|sqft|square f|\\bm2\\b|m²|sq\\.? ?m\\b).*${BOXES}|${BOXES}.*(?:\\bs\\.? ?f\\b|sq\\.? ?ft|sqft|square f|m2|m²)`)],
  ['pieces', new RegExp(`(?:pcs?|pieces?|qty|quantity|tiles|sheets|shts?|ea|units).{0,8}\\b${BOXES}\\b|\\b${BOXES} ?(?:qty|quantity|pcs|pieces|count)`)],
  ['price', /price|cost|\bnet\b|msrp|\blist\b|\$|dealer|retail|wholesale/],
  ['per', /^(?:uom|u\/m|u of m|um|unit|units|unit of measure|sold by|sell(?:ing)? unit|price unit|per|priced by)$/],
  ['sku', /^sku\b|(?:item|part|model|product|material|article|catalog|cat|stock|style|mfg|manufacturer)\.? ?(?:#|№|no\b\.?|nos?\b|num\b|number|code|id\b)|^(?:#|code|number|no\.?)$/],
  ['thickness', /thick|gauge|\bthk/],
  ['actual', /actual|measured|exact|rectified size/],
  ['size', /size|dimension|nominal|format/],
  ['color', /colou?r|shade/],
  ['finish', /finish|surface|texture/],
  ['series', /series|collection|product line|^line$|family|range/],
  ['body', /^material(?: type)?$|^body|composition|substrate|made of/],
  ['kind', /category|^type$|product type|product group|^class/],
  ['name', /desc|^name$|product name|^product$|^title$|^item$|^item name$/],
];
const IGNORED = /\b(?:upc|ean|gtin|barcode|weight|lbs?|pallet|plt|skid|lead time|stock|status|page|date|image|notes?|remarks?)\b/;
const BETTER = [/\bnet\b|your|contractor|dealer|\bcost\b|trade/, /price/, /./];
const perIn = (head: string): Per | '' => { const h = low(head); return /(?:\/|per|by|\$) ?\(?(?:s\.? ?f\b|sq\.? ?ft|sqft|square foot)|\bs\.?f\.?\b|\bsq\.? ?ft\b|sqft/.test(h) ? 'sqft' : /\bm2\b|m²|\bsqm\b/.test(h) ? 'm2' : /\b(?:lf|lin|linear|lineal)\b/.test(h) ? 'ft' : /\b(?:sht|sheet)s?\b/.test(h) ? 'sheet' : new RegExp(`\\b${BOXES}\\b`).test(h) ? 'pack' : /\b(?:pcs?|pieces?|ea|each)\b/.test(h) ? 'piece' : ''; };
/** "SF", "EA", "CTN" of a unit column. Null for a word that is not known. */
const perOf = (s: string): Per | null => { const t = low(s).replace(/\./g, '').replace(/^per |^\//, ''); return /^(?:sf|sq ?ft|sqft|square f(?:oo|ee)t|ft2|ft²)$/.test(t) ? 'sqft' : /^(?:m2|m²|sqm|sq ?m)$/.test(t) ? 'm2' : /^(?:ea|each|pc|pcs|piece|pieces|unit|tile)$/.test(t) ? 'piece' : /^(?:sh|sht|sheet|sheets)$/.test(t) ? 'sheet' : /^(?:lf|lin ?ft|linear f(?:oo|ee)t|ft)$/.test(t) ? 'ft' : /^(?:m|lm)$/.test(t) ? 'm' : /^(?:bx|box|boxes|ct|ctn|carton|cs|case|bag|bg|pail|roll|rl|tube|kit|pk|pack|gal|gallon|pt)$/.test(t) ? 'pack' : null; };

/** 4.29 of "$4.29", "4,290.00" or "$ 4.29 / SF". Null when it is not an amount ("call", "TBD"). */
export function amountIn(s: string): number | null {
  const m = /^\s*(?:US)?\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.?\d+)\s*(?:USD)?\s*(?:(?:\/|per\b).*)?$/i.exec(s);
  return m ? Number(m[1].replaceAll(',', '')) : null;
}

const N = String.raw`(?:\d+[\s-]+\d+\/\d+|\d+\/\d+|\d+\.\d+|\d+|\.\d+)`, U = String.raw`\s*(?:"|”|″|''|in\b\.?|inch(?:es)?\b|cm\b|mm\b)?`;
const PAIR = new RegExp(`(?<![\\d./])(${N})(${U})\\s*(?:x|×|\\bby\\b)\\s*(${N})(${U})(?:\\s*(?:x|×)\\s*(${N})(${U}))?(?![\\d/])`, 'gi'), HEX = new RegExp(`(?<![\\d./])(${N})(${U})\\s*[- ]?(?:hex|penny|round)`, 'i'), ONE = new RegExp(`^\\s*(${N})(${U})`, 'i');
const unitOf = (s: string): 'in' | 'cm' | 'mm' | '' => { const t = low(s); return !t ? '' : t.startsWith('cm') ? 'cm' : t.startsWith('mm') ? 'mm' : 'in'; };
const plainNumber = (s: string) => s.trim().replace(/-/g, ' ').replace(/\s+/g, ' ').replace(/^\./, '0.');
export type SizeRead = { /** Longer side first, with its unit. */ long: string; wide: string; third: string | null; /** As the trade says it: "12 x 24". */ called: string; /** What stood there. */ seen: string };
/** Every size in a text, such as "12X24", "3 x 6 in" or "2\" hex". */
export function sizesIn(s: string, unit: Usual['unit']): SizeRead[] {
  const out: SizeRead[] = [], text = s.replace(/[’′]/g, "'");
  for (const m of text.matchAll(PAIR)) {
    const u = unitOf(m[4]) || unitOf(m[2]) || unitOf(m[6] ?? '') || unit, a = plainNumber(m[1]), b = plainNumber(m[3]), [la, lb] = [`${a} ${unitOf(m[2]) || u}`, `${b} ${unitOf(m[4]) || u}`];
    if (!(lengthMm(la) > 0) || !(lengthMm(lb) > 0)) continue;
    const swap = lengthMm(lb) > lengthMm(la);
    out.push({ long: swap ? lb : la, wide: swap ? la : lb, third: m[5] ? `${plainNumber(m[5])} ${unitOf(m[6]) || u}` : null, called: `${a} x ${b}${u === 'in' ? '' : ` ${u}`}`, seen: m[0].trim() });
  }
  if (!out.length) { const m = HEX.exec(text); if (m) { const u = unitOf(m[2]) || unit, a = `${plainNumber(m[1])} ${u}`; out.push({ long: a, wide: a, third: null, called: a, seen: `${m[1]}${m[2]}`.trim() }); } }
  return out;
}

const filled = (r: string[]) => r.filter(c => c.trim()).length;
const fieldOf = (head: string): Field | '' => { const h = low(head).replace(/[\s*:>→-]+$/, ''); if (!h || h.length > 60) return ''; const f = HEADS.find(([, r]) => r.test(h))?.[0] ?? ''; return f && IGNORED.test(h) && !['price', 'sku'].includes(f) && f !== 'area' && f !== 'pieces' ? '' : f; };

/** Finds the heading and says which column is what. `known` are layouts the user has confirmed before: the same headings are read the same way again. */
export function guessLayout(t: Table, known: { heads: string[]; columns: (Field | '')[] }[] = []): Layout {
  const wide = t.rows.reduce((n, r) => Math.max(n, r.cells.length), 0), at = (r: number, c: number) => t.rows[r]?.cells[c]?.trim() ?? '';
  let best = { score: 1, first: 0, heads: Array<string>(wide).fill('') };
  for (let r = 0; r < Math.min(t.rows.length, 80); r++) for (const two of [false, true]) {
    if (two && (r === 0 || filled(t.rows[r - 1].cells) < 2)) continue;
    const heads = Array.from({ length: wide }, (_, c) => `${two ? `${at(r - 1, c)} ` : ''}${at(r, c)}`.trim()); if (heads.some(h => /^\$?\d+\.\d\d$/.test(h))) continue;
    const score = new Set(heads.map(fieldOf).filter(Boolean)).size; if (score > best.score) best = { score, first: r + 1, heads };
  }
  const same = known.find(k => k.heads.length === wide && k.heads.every((h, c) => tight(h) === tight(best.heads[c]))); if (same) return { first: best.first, heads: best.heads, columns: [...same.columns] };
  const body = t.rows.slice(best.first, best.first + 400).map(r => r.cells), column = (c: number) => body.map(r => r[c]?.trim() ?? '').filter(Boolean), share = (c: number, is: (s: string) => boolean) => { const all = column(c); return all.length ? all.filter(is).length / all.length : 0; };
  const columns: (Field | '')[] = best.heads.map(fieldOf), coded = (s: string) => /\d/.test(s) && s.length <= 30 && s.split(' ').length <= 2;
  // Of several price columns, what the user pays comes before what the maker suggests.
  const prices = columns.flatMap((f, c) => f === 'price' ? [c] : []), rank = (c: number) => BETTER.findIndex(r => r.test(low(best.heads[c]))) - share(c, s => amountIn(s) !== null) - (perIn(best.heads[c]) === 'sqft' ? 0.1 : 0); if (prices.length > 1) { const [keep] = prices.toSorted((a, b) => rank(a) - rank(b)); for (const c of prices) if (c !== keep) columns[c] = ''; }
  for (const f of FIELDS) { const all = columns.flatMap((x, c) => x === f ? [c] : []); if (all.length > 1) { const [keep] = all.toSorted((a, b) => column(b).length - column(a).length); for (const c of all) if (c !== keep) columns[c] = f === 'size' && !columns.includes('actual') && /actual|metric|\(?(?:cm|mm)\)?/.test(low(best.heads[c])) ? 'actual' : ''; } }
  // “Item” can head a number or a description: what stands below it tells.
  const item = columns.indexOf('name'); if (!columns.includes('sku') && item >= 0 && share(item, coded) > 0.8) columns[item] = 'sku';
  // What no heading names may still be plain to see.
  const free = (c: number) => !columns[c] && !IGNORED.test(low(best.heads[c]));
  const paid = Array.from({ length: wide }, (_, c) => c).filter(c => free(c) && column(c).length > 1 && share(c, s => /^\$\s*[\d,.]+$/.test(s)) > 0.6);
  for (let c = 0; c < wide; c++) if (free(c)) {
    if (!columns.includes('size') && !columns.includes('name') && share(c, s => sizesIn(s, 'in').length > 0 && s.length < 25) > 0.6) columns[c] = 'size';
    else if (!columns.includes('price') && paid.includes(c)) columns[paid.toSorted((a, b) => Number(perIn(best.heads[b]) === 'sqft') - Number(perIn(best.heads[a]) === 'sqft'))[0]] = 'price';
    else if (!columns.includes('sku') && !best.heads[c] && column(c).length > 1 && share(c, coded) > 0.8 && share(c, s => amountIn(s) === null) > 0.5 && new Set(column(c)).size === column(c).length) columns[c] = 'sku';
    else if (!columns.includes('name') && !best.heads[c] && share(c, s => s.length > 10 && /[a-z]/i.test(s)) > 0.6) columns[c] = 'name';
  }
  return { first: best.first, heads: best.heads, columns };
}

/** The usual values the list itself points to. */
export function guessUsual(t: Table, l: Layout): Usual {
  const c = l.columns.indexOf('size'), sizes = c < 0 ? [] : t.rows.slice(l.first).flatMap(r => [...(r.cells[c] ?? '').matchAll(PAIR)]).filter(m => !unitOf(m[2]) && !unitOf(m[4])), sides = sizes.flatMap(m => [Number(m[1]), Number(m[3])]).filter(Number.isFinite), head = low(l.heads[c] ?? '');
  const unit = /\bmm\b/.test(head) || sides.some(n => n >= 200) ? 'mm' : /\bcm\b/.test(head) || sides.length > 2 && sides.every(n => n % 5 === 0) && sides.some(n => n % 12 !== 0) ? 'cm' : 'in', p = l.columns.indexOf('price');
  return { kind: 'tile', body: '', per: p < 0 ? '' : perIn(l.heads[p]), unit };
}

const KIND_WORDS: [Kind, RegExp][] = [
  ['epoxy-grout', /epoxy.*grout|grout.*epoxy/], ['epoxy-mortar', /epoxy.*(?:mortar|thin-?set)/], ['grout', /\bgrouts?\b/], ['mortar', /\bmortars?\b|thin-?set/], ['sealant', /\bcaulk|\bsealants?\b|\bsilicone\b/], ['sealer', /\bsealers?\b/], ['cleaner', /\bcleaners?\b|haze remover/], ['primer', /\bprimers?\b/], ['leveler', /self[- ]?level|\bpatch\b|underlayment/],
  ['trowel', /\btrowels?\b/], ['blade', /\bblades?\b/], ['spacer', /\bspacers?\b/], ['tile-trim', /bull ?nose|\bbn\b|\bcove\b|quarter ?round|\bpencil\b|\bliner\b|chair ?rail|\bv-?cap\b|mud ?cap|\btrims?\b|\bjolly\b/], ['mosaic', /\bmosaics?\b|mesh|\bmos\b/],
];
/** Words that head a chapter and name no series. */
const GENERIC = /\b(?:porcelain|ceramic|glass|natural|stone|marble|limestone|travertine|granite|slate|quarry|mosaics?|tiles?|wall|floor|and|technical|digital|printed|glazed|unglazed|colou?r-?body|trims?|decos?|field|products?)\b/g;
/** What is left of a line without such words. */
const nameLeft = (s: string) => smooth(low(s).replace(GENERIC, ' ')).replace(/[^a-z0-9]/g, '');
/** Trim of metal or plastic is a profile, whatever color it is called by ("PVC Grout Grey"). */
const METAL = /\b(?:alum(?:in(?:i)?um)?|pvc|stn\.? ?steel|stainless|steel|brass|ss)\b/, PROFILE = /\b(?:trim|profile|edge|cove|corner|joint|nosing|transition|reducer|threshold|connector|end ?cap)\b/;
const TILES: readonly Kind[] = ['tile', 'mosaic', 'tile-trim'];
const face = (s: string): Product['face'] => !s ? '' : /unpolish/.test(s) ? 'matte' : /grip|textur|structur|outdoor/.test(s) ? 'textured' : /honed|satin|lappato|semi/.test(s) ? 'satin' : /gloss|polish|bright|shiny/.test(s) ? 'gloss' : /matt?e?\b|natural|unglazed/.test(s) ? 'matte' : '';
const inWords = (s: string): Body => /porcelain(?! (?:blue|white|green|gr[ae]y|pink|rose))|colou?r-?body|through-?body/.test(s) ? 'porcelain' : /ceramic/.test(s) ? 'ceramic' : /\bglass (?:tile|mosaic)|^glass$/.test(s) ? 'glass' : /natural stone/.test(s) ? 'stone' : '';
const bodyIn = (s: string): Body => inWords(s) || (/porc/.test(s) ? 'porcelain' : /\bcer\b|white body|red body|monocottura/.test(s) ? 'ceramic' : /glass/.test(s) ? 'glass' : /marble|limestone|travertine|slate|granite|quartzite|sandstone|basalt|onyx|stone/.test(s) ? 'stone' : /cement|concrete|encaustic/.test(s) ? 'cement' : /metal|steel|alumin|brass/.test(s) ? 'metal' : '');
/** Only for pictures, from the name; nothing when the name says none. */
const COLORS: [RegExp, string][] = [[/charcoal|graphite|anthracite/, '#4a4b4c'], [/black|ebony|onyx|nero/, '#232323'], [/ivory|cream|vanilla|almond/, '#efe6d3'], [/off.?white|bone|pearl/, '#ece8df'], [/white|bianco|snow|arctic/, '#f5f5f2'], [/beige|sand|linen/, '#d9cbb3'], [/taupe|greige/, '#b1a596'], [/silver/, '#c3c5c5'], [/gr[ae]y|grigio|smoke|ash/, '#a3a4a3'], [/navy|indigo/, '#26375a'], [/aqua|turquoise|teal/, '#5a9ea0'], [/blue|azul/, '#5a7fa8'], [/sage|celadon/, '#a5b29a'], [/green|verde|olive|emerald/, '#5f7f5b'], [/terra ?cotta|rust/, '#b5654a'], [/red|rosso/, '#9b3b32'], [/walnut|espresso|chocolate/, '#5d4636'], [/brown|noce|cocoa/, '#7d5f4a'], [/gold|honey|oak|caramel/, '#c19a66'], [/pink|blush|rose/, '#dcb5ad'], [/yellow/, '#e3c766']];
const colorOf = (s: string) => COLORS.find(([r]) => new RegExp(`\\b(?:${r.source})\\b`).test(low(s)))?.[1] ?? null;
const smooth = (s: string) => s.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '').trim();
/** "ARCTIC WHITE" as "Arctic White"; what is written in both cases stays. */
const calm = (s: string) => /[a-z]/.test(s) || !/[A-Z]{4}/.test(s) ? smooth(s) : smooth(s).toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/(\d) (Lb|Oz|Gal|In|Mm|Cm)\b/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`);

export type Row = { /** Place in the table. */ row: number; at: string; /** new: comes into the catalog; known: is there already and gets the price and what a box holds; out: not used. */ state: 'new' | 'known' | 'out';
  /** Why it is not used, or what is missing. */ why: string; name: string; sku: string; kind: Kind; size: string; body: Body; pieces: number | null; area: string | null; price: OwnPrice | null };
export type ListRead = { rows: Row[]; /** Headings between the rows, page titles and the like. */ skipped: number; file: CatalogFile | null; own: Kept['own']; warnings: string[] };
export type Told = { /** Of the list, so that two lists of one maker do not mix. */ id: string; maker: string; /** Name of the file. */ file: string; /** The date the list itself bears. */ dated: string; /** The day it was read. */ read: string };

const own = obj({ key: str(/\S/), price: nullable(obj({ amount: num(0, 1e7), per: oneOf(...PERS) })), pieces: nullable(num(1, 1e6)), area: nullable(str(/\S/)) });
const kept = obj({
  id: str(/^[a-z0-9][a-z0-9-]{0,79}$/), maker: str(/\S/), file: str(/\S/), dated: str(), read: str(/^\d{4}-\d\d-\d\d$/),
  /** How it was read, so that the next edition is read the same way. */ heads: list(str()), columns: list(oneOf('', ...FIELDS)),
  usual: obj({ kind: oneOf(...Object.keys(KIND_NAMES) as [Kind, ...Kind[]]), body: oneOf('', ...BODIES), per: oneOf('', ...PERS), unit: oneOf('in', 'cm', 'mm') }),
  /** What it adds to the catalog; null when everything on it was there already. */ catalog: nullable((v: unknown) => readCatalog(v)),
  /** Prices, and what a box holds, by maker and item number. */ own: list(own),
});
export type Kept = Infer<typeof kept>;
const keptFile = obj({ kind: oneOf('tile-brands'), lists: list(kept) });
export function readBrands(text: string): Kept[] {
  let data: unknown; try { data = JSON.parse(text); } catch { throw new Error('The file of your price lists is damaged.'); }
  const { lists } = keptFile(data, ''); if (new Set(lists.map(l => l.id)).size !== lists.length) throw new Error('Two price lists have the same id.');
  for (const l of lists) if (l.catalog) { const wrong = faults(l.catalog); if (wrong.length) throw new Error(wrong[0]); }
  return lists;
}
export const writeBrands = (lists: Kept[]): string => `${JSON.stringify({ kind: 'tile-brands', lists })}\n`;

/** Reads the rows of a list. `c` is the catalog without this list: what is in it gets only the price and what a box holds. */
export function readList(t: Table, l: Layout, usual: Usual, told: Told, c: Catalog): ListRead {
  const maker = c.products.find(p => tight(p.maker) === tight(told.maker))?.maker ?? smooth(told.maker), col = (f: Field) => l.columns.indexOf(f), priceHead = col('price') < 0 ? '' : perIn(l.heads[col('price')]), there = new Map(c.products.filter(p => p.maker === maker).flatMap(p => p.items.flatMap(i => i.sku ? [[tight(i.sku), { p, i }] as const] : [])));
  const rows: Row[] = [], made: { row: Row; key: string; product: Omit<Product, 'items' | 'proof' | 'id'>; item: Item; words: string; claims: Product['proof'][number]['for']; at: string }[] = [], kept = new Map<string, Kept['own'][number]>(), seen = new Map<string, { at: string; words: string }>();
  // In some lists a cell that stands for several rows is only filled in the first of them. Only a column that is mostly empty is read that way: a single gap says nothing about the row above.
  const below = t.rows.slice(l.first).filter(r => filled(r.cells) > 1), spans = new Set(FIELDS.filter(f => col(f) >= 0 && below.filter(r => r.cells[col(f)]?.trim()).length < below.length / 2));
  const headline = tight(l.heads.join(''));
  let section = '', hint = '', group = '', above: Partial<Record<Field, string>> = {}, skipped = 0, noFace = 0, noUnit = 0;
  t.rows.forEach(({ cells, at }, row) => {
    const n = filled(cells); if (!n) return;
    // Above the first heading stand the letterhead and, in some lists, the first chapter: only what is plainly a chapter or “brand | series” is taken.
    if (row < l.first && !(n <= 6 && /\|/.test(cells.join(''))) && !(n === 1 && !nameLeft(cells.join(' ')))) return;
    const get = (f: Field) => { const x = col(f); if (x < 0) return ''; let s = cells[x] ?? '';
      // A long description runs on into a column that has no heading.
      if (f === 'name') for (let c = x + 1; c < l.columns.length && !l.columns[c] && !l.heads[c]; c++) if (/[a-z)]/i.test(cells[c] ?? '')) s += ` ${cells[c]}`;
      return smooth(s); };
    // The heading again on the next page, and lines that head a group of rows.
    if (n > 1 && cells.filter(x => tight(x) && headline.includes(tight(x))).length >= Math.max(2, n * 0.7)) { skipped++; return; }
    const barred = n <= 6 && /\|/.test(cells.join('')) && !/^\S*\d\S*$/.test(get('sku')), titled = barred || n <= 3 && col('sku') >= 0 && l.columns.every((f, c) => !f || !cells[c]?.trim() || ['sku', 'name', 'series', 'color', 'size'].includes(f) && !(f === 'sku' && n > 1 && /^\S*\d\S*$/.test(cells[c].trim()))) && (n === 1 || !get('sku'));
    const chapter = n <= 3 && /[a-z]/i.test(get('sku')) && !nameLeft(get('sku')); // “WALL TILE” at the head of a page, with a stray word beside it
    if (n === 1 || titled || chapter) { const line = chapter ? get('sku') : smooth(cells.filter((x, c) => x.trim() && (l.columns[c] || !l.heads[c] || n === 1)).join(' ')); if (line.length <= 80 && tight(line) !== tight(maker) && /[a-z]{3}/i.test(line) && !/\bpage\b|price|effective|\d{4}|©|www|all rights|subject to|stock|\border|f\.?o\.?b\b|\btax|goods|applicable|minimum|freight|\bcall\b/i.test(line)) if (!nameLeft(line)) { group = low(line); section = ''; hint = ''; } else { const [first, ...more] = line.replace(/\s*\|\|.*$/, '').replace(/\s*\|\s*/g, ' ').split(/\s+[-–—:]\s+|, /); hint = low(line); section = calm(more.length && (inWords(low(more.join(' '))) || KIND_WORDS.some(([, r]) => r.test(low(more.join(' ')))) || /\btiles?\b/i.test(more.join(' '))) ? first : [first, ...more].join(', ')); } above = {}; skipped++; return; }
    if (row < l.first || !get('sku') && !get('price') && !get('size') && !get('name') && !get('color')) { skipped++; return; }
    const down = (f: Field) => get(f) || spans.has(f) && above[f] || ''; for (const f of ['series', 'body', 'kind', 'finish'] as const) if (get(f)) above[f] = get(f);
    const sku = get('sku'), name = get('name'), series = calm(down('series') || section), words = cells.map(smooth).filter(Boolean).join(' | ').slice(0, 300), all = low([down('kind'), name, get('finish'), get('size'), hint, group].join(' ')), what = low(`${down('kind')} ${name} ${get('size')}`);
    const metal = METAL.test(what) && PROFILE.test(what), kind = metal ? /corner|connector|end ?cap/.test(what) ? 'profile-part' : /nosing/.test(what) ? 'stair-profile' : /\bcove\b/.test(what) ? 'cove-profile' : /movement|expansion|\bjoint\b/.test(what) ? 'movement-profile' : /transition|reducer|threshold/.test(what) ? 'transition-profile' : 'edge-profile' : KIND_WORDS.find(([, r]) => r.test(what))?.[0] ?? KIND_WORDS.find(([, r]) => r.test(hint) || r.test(group))?.[0] ?? usual.kind, tile = TILES.includes(kind);
    const out = (why: string) => { rows.push({ row, at, state: 'out', why, name: calm(name) || series, sku, kind, size: '', body: '', pieces: null, area: null, price: null }); };
    if (!name && !series && !get('color') && !sku) return out('It has no name and no item number.');
    // ---- Sizes ----
    const inSize = sizesIn(get('size'), usual.unit), sizes = inSize.length ? kind === 'mosaic' && inSize.length === 1 ? [...sizesIn(name, usual.unit), ...inSize] : inSize : tile ? sizesIn(name, usual.unit) : [], single = !sizes.length && get('size') ? ONE.exec(get('size')) : null; if (single && tile) { const u = unitOf(single[2]) || usual.unit, a = `${plainNumber(single[1])} ${u}`; if (/hex|penny|round/.test(all)) sizes.push({ long: a, wide: a, third: null, called: a, seen: single[0].trim() }); }
    const big = (s: SizeRead) => lengthMm(s.long) * lengthMm(s.wide), sorted = sizes.toSorted((a, b) => big(a) - big(b)), sheetOnly = kind === 'mosaic' && sorted.length === 1 && lengthMm(sorted[0].wide) > 200, sheet = kind === 'mosaic' ? sorted.length > 1 ? sorted.at(-1)! : sheetOnly ? sorted[0] : sizesIn(hint, usual.unit).find(s => lengthMm(s.wide) > 200) ?? null : null;
    const said = !sizes.length || sheetOnly ? null : kind === 'mosaic' ? sorted[0] : sizes[0], measured = kind === 'mosaic' ? null : sizesIn(get('actual'), 'in')[0] ?? null, size = measured ?? said;
    let thickness: string | null = null; { const m = ONE.exec(get('thickness')); if (m) { const u = unitOf(m[2]) || (/\bmm\b/.test(low(l.heads[col('thickness')])) || Number(m[1]) >= 4 ? 'mm' : 'in'); thickness = `${plainNumber(m[1])} ${u}`; } else thickness = size?.third ?? null; if (thickness && (tile && lengthMm(thickness) > 60 || lengthMm(thickness) <= 0)) thickness = null; }
    // ---- What one pack holds ----
    // Two numbers in one cell mean that two columns were not told apart: then neither is taken.
    const count = (s: string) => { const v = Number(/^(\d*\.?\d+)(?:\s*[a-z²][a-z0-9².\/ ]*)?$/i.exec(s.replace(/(\d),(?=\d{3})/g, '$1'))?.[1]); return Number.isFinite(v) && v > 0 ? v : null; }, pieces = count(get('pieces')), areaNumber = count(get('area')), metric = /m2|m²|sq\.? ?m\b/.test(low(`${l.heads[col('area')] ?? ''} ${get('area')}`)) && !/ft/.test(low(get('area')));
    let area = areaNumber === null ? null : `${areaNumber} ${metric ? 'm2' : 'sqft'}`; if (pieces !== null && !Number.isInteger(pieces)) return out(`“${get('pieces')}” pieces in a box is not a whole number. Is the right column chosen?`);
    // Pieces, size and area of a box have to agree, or one column was taken for another.
    const each = kind === 'mosaic' ? sheet && big(sheet) : said && big(said); if (tile && kind !== 'tile-trim' && pieces && area && each) { const f = areaMm2(area) / (pieces * each); if (f < 0.75 || f > 1.33) return out(`${pieces} pieces of ${(sheet ?? said)!.called} do not make ${area}. Compare it with the list.`); }
    // ---- Price ----
    const text = get('price'), amount = text ? amountIn(text) : null, perText = get('per'), per = perIn(text) || priceHead || perOf(perText) || usual.per; let price: OwnPrice | null = null;
    if (amount !== null) { if (per && !(perText && !perOf(perText) && !priceHead)) price = { amount, per }; else noUnit++; }
    const known = sku ? there.get(tight(sku)) : undefined;
    if (sku) { const had = seen.get(tight(sku)); if (had) return had.words === words ? void skipped++ : out(`Item ${sku} is also in ${had.at}, with other words.`); seen.set(tight(sku), { at, words }); }
    const note = text && amount === null ? `“${text}” is not a price.` : amount !== null && !price ? perText ? `The price is per “${perText}”, which is not a unit the app knows.` : 'What the price is for is not said.' : '';
    if (known) {
      rows.push({ row, at, state: 'known', why: note, name: itemName(known.p, known.i), sku, kind: known.p.kind, size: known.i.size?.filter(Boolean).join(' x ') ?? '', body: known.p.body, pieces, area, price });
      kept.set(ownKey(known.p, known.i), { key: ownKey(known.p, known.i), price, pieces, area }); return;
    }
    // ---- A product of its own ----
    const body: Body = !tile ? '' : bodyIn(low(down('body'))) || inWords(low(`${down('kind')} ${name}`)) || inWords(hint) || bodyIn(group) || usual.body; if (tile && !body) return out(sizes.length ? 'What it is made of is not said. Choose it above for the whole list.' : 'Neither a size nor what it is made of is said. If this is no tile, choose what it is above.');
    const finish = low(get('finish') || down('finish')), shown = tile ? face(finish) || face(all) : '', shape = !tile ? '' : /hex/.test(all) ? 'hexagon' : /penny|\brounds?\b(?!.*(?:trim|edge))|circle|lantern|arabesque|\bfan\b|scale|picket|diamond|chevron|leaf|\bstar\b|triangle|octagon/.test(all) && kind !== 'tile-trim' ? 'other' : 'rectangle'; if (tile && !shown) noFace++;
    const bare = (s: string, take: string[]) => smooth(take.filter(Boolean).reduce((x, w) => { const at = low(x).indexOf(low(w)); return at < 0 ? x : `${x.slice(0, at)} ${x.slice(at + w.length)}`; }, s.replace(/\s+/g, ' ')));
    const color = calm(get('color')), rest = calm(bare(name, [...sizes.map(s => s.seen), get('color'), down('series'), section, get('finish')])), title = series || rest || calm(name) || sku, called = said ? kind === 'mosaic' ? `${said.called} ${shape === 'hexagon' ? 'hexagon' : 'mosaic'}` : said.called : '', extra = series && rest && tight(rest) !== tight(series) && (color ? kind !== 'tile' : true) ? rest : '';
    const label = [title, get('finish') && calm(finish).toLowerCase(), tile && kind !== 'tile' && !KIND_WORDS.find(([k]) => k === kind)![1].test(low(title)) ? KIND_NAMES[kind].toLowerCase() : ''].filter(Boolean).join(', '), weight = /(\d+(?:\.\d+)?) ?-?(?:lbs?|#)(?![a-z])/i.exec(`${get('size')} ${name}`), gallons = /(\d+(?:\.\d+)?) ?-?gal/i.exec(`${get('size')} ${name}`), dcofText = get('dcof'), dcof = tile && /^[≥>]?\s*0?\.\d+$/.test(dcofText) ? Number(dcofText.replace(/[≥>\s]/g, '')) : null;
    if (!area && sheet && kind === 'mosaic') area = pieces && pieces > 1 ? `${+(pieces * big(sheet) / 304.8 ** 2).toFixed(2)} sqft` : `${+(big(sheet) / 304.8 ** 2).toFixed(2)} sqft`;
    const packKind: Item['pack']['kind'] = !tile ? weight ? 'bag' : gallons ? 'pail' : kind === 'sealant' ? 'tube' : pieces && pieces > 1 ? 'box' : 'piece' : kind === 'mosaic' && !(pieces && pieces > 1) ? 'sheet' : kind === 'tile-trim' && !(pieces && pieces > 1) ? 'piece' : 'box';
    const item: Item = { sku: sku || null, seen: sku, name: [color || (series ? extra : '') || (series ? '' : calm(get('finish'))), color ? extra : '', called].filter(Boolean).join(', ') || title, color: colorOf(color || name), size: size && [size.long, size.wide], thickness, pack: { kind: packKind, pieces, area: tile || areaNumber !== null ? area : null, litres: gallons ? +(Number(gallons[1]) * 3.785412).toFixed(3) : null, kg: weight ? +(Number(weight[1]) * 0.45359237).toFixed(3) : null } };
    const line: Row = { row, at, state: 'new', why: note || (tile && !size ? sheetOnly ? `Only the size of the sheet is given (${sheet!.called}), so it cannot be laid on a drawing yet.` : 'No size, so it cannot be laid on a drawing.' : ''), name: [label, item.name].join(': '), sku, kind, size: size ? called || size.long : '', body, pieces, area, price }; rows.push(line);
    made.push({ row: line, key: [low(label), kind, body, shape, shown, dcof].join('/'), at, words, item, claims: [...sku ? ['sku' as const] : [], ...size ? ['size' as const] : [], ...thickness ? ['thickness' as const] : [], ...pieces || area || weight || gallons ? ['pack' as const] : [], ...dcof !== null ? ['dcof' as const] : []],
      product: { maker, name: label, kind, about: tile ? `${shown ? { gloss: 'Glossy', satin: 'Satin', matte: 'Matte', textured: 'Textured' }[shown] : 'Finish not stated,'} ${body} ${KIND_NAMES[kind].toLowerCase()}, from your list.` : `${KIND_NAMES[kind]}, from your list.`, body, shape, face: tile ? shown || 'matte' : '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof, joint: null, coverage: [], facts: [], goesWith: [] } });
  });
  // ---- Products from rows of one series and finish ----
  const ids = new Set<string>(), source = `own-${told.id}`.slice(0, 60), products: Product[] = [];
  for (const [, group] of Map.groupBy(made, m => m.key)) {
    const base = `${source}-${slug(`${group[0].product.name} ${group[0].product.body}`)}`.slice(0, 74).replace(/-+$/, ''); let id = base; for (let n = 2; ids.has(id); n++) id = `${base}-${n}`; ids.add(id);
    const names = new Set<string>(), good = group.filter(m => { const k = `${low(m.item.name)}/${m.item.sku ?? ''}`; if (!m.item.sku && names.has(k)) { m.row.state = 'out'; m.row.why = 'It has no item number, and another row says the same.'; return false; } names.add(k); return true; }); if (!good.length) continue;
    const claims = [...new Set(good.flatMap(m => m.claims))], showing = (f: typeof claims[number]) => good.find(m => m.claims.includes(f))!, proofs = Map.groupBy(claims, f => showing(f).at), product: Product = { ...good[0].product, id, proof: claims.length ? [...proofs].map(([page, f]) => ({ source, page, says: showing(f[0]).words, for: f })) : [{ source, page: good[0].at, says: good[0].words, for: ['facts'] }], items: good.map(m => m.item) };
    for (const m of good) if (m.row.price) kept.set(ownKey(product, m.item), { key: ownKey(product, m.item), price: m.row.price, pieces: null, area: null });
    products.push(product);
  }
  const file: CatalogFile | null = products.length ? readCatalog({ kind: 'tile-catalog', sources: [{ id: source, title: `Your list “${told.file}”`, url: `file:${encodeURIComponent(told.file)}`, by: 'own', dated: told.dated, read: told.read }], products }) : null, wrong = file ? faults(file) : [];
  if (wrong.length) throw new Error(`The list could not be put into the catalog: ${wrong[0]}`);
  return { rows, skipped, file, own: [...kept.values()], warnings: [
    ...noUnit ? [`${plural(noUnit, 'price')} left out, because the list does not say what ${noUnit === 1 ? 'it is' : 'they are'} for (square foot, piece, box).`] : [],
    ...noFace ? [`${plural(noFace, 'tile')} without a finish on the list: drawn matte.`] : [], ...col('price') < 0 ? ['No column with prices was found.'] : [], ...col('sku') < 0 ? ['No column with item numbers was found.'] : []] };
}

/** The list as it is kept. */
export const keep = (r: ListRead, l: Layout, usual: Usual, told: Told): Kept => ({ id: told.id, maker: r.file?.products[0].maker ?? smooth(told.maker), file: told.file, dated: told.dated, read: told.read, heads: l.heads, columns: l.columns, usual, catalog: r.file, own: r.own });
/** Puts it in the place of an earlier edition, or beside the others. */
export function putList(all: Kept[], one: Kept): Kept[] { return all.some(x => x.id === one.id) ? all.map(x => x.id === one.id ? one : x) : [...all, one]; }
export const freeId = (all: Kept[], maker: string): string => { const base = slug(maker).slice(0, 50).replace(/-+$/, '') || 'list'; let id = base; for (let n = 2; all.some(x => x.id === id); n++) id = `${base}-${n}`; return id; };
/** What a new edition changes in prices: how many went up, down, and by how much in the middle. */
export function priceMoves(was: Kept, now: Pick<Kept, 'own'>): { up: number; down: number; /** Middle change in percent of those that moved. */ middle: number } {
  const old = new Map(was.own.map(o => [o.key, o.price])), moves = now.own.flatMap(o => { const w = old.get(o.key); return w && o.price && w.per === o.price.per && w.amount > 0 && Math.abs(w.amount - o.price.amount) > 0.004 ? [(o.price.amount / w.amount - 1) * 100] : []; }).sort((a, b) => a - b);
  return { up: moves.filter(m => m > 0).length, down: moves.filter(m => m < 0).length, middle: moves.length ? +moves[moves.length >> 1].toFixed(1) : 0 };
}
/** Lists older than a year: nobody can renew them but the user. */
export const oldList = (l: Kept, today: string): boolean => Date.parse(today) - Date.parse(l.read) > 365 * 864e5;
