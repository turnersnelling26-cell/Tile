// Reads Daltile's own product pages into the form of the catalog. No LLM and no paid service: the pages are regular, and what does not follow the
// form is left out and counted, never guessed. The same pages always give the same file, so a new reading shows only what the maker changed.
//
// The site has two kinds of page. A size page is one tile in one size, with its item number and measured size. A color page is one color of an older
// series with its sizes; it gives no item number, so there the color code and size stand for it, which is how Daltile's sales sheets list them.
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';

export const SITE = 'https://www.daltile.com', SITEMAP = `${SITE}/sitemap.xml`, WALL_PAGE = `${SITE}/how-to/how-to-choose-the-right-tile/wall-tile`;
/** Shelves of the site that are read, in this order. Slabs, vinyl and natural stone are not ceramic tile and are left to later readers. */
export const SHELVES_READ = ['wall', 'mosaic', 'marble-look', 'stone-look', 'concrete-look', 'wood-look', 'monochromatic-look', 'fabric-look', 'terrazzo-look', 'decorative', 'metallic-look', 'quarry'];
const place = (url: string) => { const [, , shelf = '', series = '', page = ''] = new URL(url).pathname.split('/'); return { shelf, series, page }; };
/** The product pages of a sitemap, whole series after each other, so that a reading that is broken off leaves whole series behind. */
export const productPages = (all: { url: string; changed: string }[]) => all.filter(x => /^\/products\/[^/]+\/[^/]+\/[^/]+$/.test(new URL(x.url).pathname) && SHELVES_READ.includes(place(x.url).shelf))
  .sort((a, b) => SHELVES_READ.indexOf(place(a.url).shelf) - SHELVES_READ.indexOf(place(b.url).shelf) || (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', trade: '™', reg: '®', eacute: 'é', egrave: 'è', agrave: 'à', ograve: 'ò', uuml: 'ü', ouml: 'ö', auml: 'ä', ntilde: 'ñ', ccedil: 'ç', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? all);
/** The words of the page's own part in reading order, a piece for each element. */
function pieces(html: string): string[] {
  const from = html.indexOf('<main>'), to = html.indexOf('Follow Daltile', from), body = html.slice(Math.max(from, 0), to < 0 ? undefined : to);
  return body.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/g, '').split(/<[^>]*>/).map(s => decode(s).replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** "Arctic White/Black Hexagon Mosaic" of the color "Arctic White Black" is "Hexagon Mosaic". */
function unnamed(title: string, color: string): string {
  const want = color.toLowerCase().replace(/[^a-z0-9]/g, ''); let had = '';
  for (let i = 0; i < title.length && had.length < want.length; i++) { const c = title[i].toLowerCase().replace(/[^a-z0-9]/, ''); if (c && want[had.length] !== c) return title; had += c; if (had === want) return title.slice(i + 1).trim(); }
  return title;
}

/** The rows of the table that says where a tile may go, by the words they begin with. */
const USES = [['dry', 'Dry & Level', 'dry floors'], ['level', 'Wet & Level', 'floors that get wet'], ['shower', 'Shower Floors', 'shower floors'], ['outside', 'Exterior Floor', 'floors outdoors'], ['ramps', 'Ramps', 'ramps'], ['walls', 'Walls/Backsplashes', 'walls and backsplashes'], ['counters', 'Countertops', 'countertops'], ['pools', 'Pool Linings', 'pool linings']] as const;
export type Use = typeof USES[number][0];
export type Row = {
  /** Daltile's item number, where the page has one. */ sku: string; code: string; color: string; /** As printed: "12X24". */ nominal: string; /** Measured size, or for a mosaic that of its sheet: "11.638 X 23.402". */ actual: string; thickness: string;
  finish: string; shape: string; /** Mosaics: how the pieces stand on the sheet. */ pattern: string; design: string; edge: string; body: string; shade: string; sheet: boolean;
  /** Without an item number: finish and pattern, where the page has the same code and size in several. */ apart: string;
};
export type Page = { url: string; shelf: string; series: string; rows: Row[]; uses: Use[] | null; joint: string; absorption: string; /** It has the usage chart of natural stone, which sorts stones by soundness. */ stone: boolean; /** What its own text calls it, on pages without a body type. */ says: 'glass' | 'porcelain' | ''; trims: { name: string; size: string; shape: string }[]; /** Address of a plain picture of the tile, to take its color from. */ picture: string };

const stopOf = (p: string[]) => { const at = ['Application', 'Usage Chart', 'You May Also Like'].map(s => p.indexOf(s)).filter(i => i > 0); return at.length ? Math.min(...at) : p.length; };
/** One product page; without rows where the site lists a color but no size of it any more. Null when it is not laid out like either kind, which is counted by whoever asks. */
export function readPage(url: string, html: string): Page | null {
  const p = pieces(html), after = (label: string, from = 0, to = p.length) => { const i = p.indexOf(label, from); return i >= 0 && i + 1 < to ? p[i + 1] : ''; };
  const crumbs = [...html.matchAll(/<a title="([^"]*)" href="https:\/\/www\.daltile\.com\/products\/[^"]*"/g)].map(m => decode(m[1]).replace(/[®™]/g, '').trim()), series = crumbs[0] || p[p.indexOf('>', p.indexOf('>') + 1) - 1] || '';
  const detail = p.indexOf('Product Details'), rows: Row[] = [], shelf = place(url).shelf;
  if (detail >= 0 && p.indexOf('Color Code', detail) >= 0) {
    const end = p.indexOf('Application', detail), at = (label: string) => after(label, detail, end < 0 ? p.length : end), sku = /data-sku="([^"]+)"/.exec(html)?.[1] ?? '', pattern = at('Mosaic Pattern');
    rows.push({ sku: decode(sku), code: at('Color Code'), color: at('Color Name'), nominal: at('Nominal Size'), actual: at('Actual Size'), thickness: at('Nominal Thickness'), finish: at('Finish'), shape: at('Product Shape'), pattern, design: at('Dimensional Design'), edge: at('Edge'), body: at('Body Type'), shade: at('Shade Variation'),
      sheet: !!pattern || /mount/i.test(at('Mount Method')) || p.indexOf('Nominal Mounted Sheet Size', detail) >= 0, apart: '' });
  } else {
    const stop = p.findIndex((s, i) => s === 'Application' && p[i + 1] === 'Target Dcof Wet'), last = stop < 0 ? p.length : stop, starts = p.flatMap((s, i) => s === 'Color Code' && p[i + 1] === ':' && i < last ? [i] : []), color = p[p.indexOf(series, 1) + 2] ?? '';
    starts.forEach((s, n) => {
      const to = starts[n + 1] ?? last, at = (label: string) => { const i = p.indexOf(label, s); return i >= 0 && i < to && p[i + 1] === ':' && p[i + 3] !== ':' /* an empty field: the next label */ ? p[i + 2] : ''; }, kind = unnamed(p[s - 1], color), onSheet = /^(.*\S)\s+Mosaic$/i.exec(kind)?.[1] ?? (/^(off ?set|(brick|straight|staggered) joint|basket ?weave|herringbone|penny rounds?|octagon.*dot)$/i.test(kind) ? kind : ''),
        // "Rectangle Plateau": one of several textures with the same code and size.
        [, shape, design] = !onSheet && /^(Rectangle|Square|Hexagon)\s+(\S.*)$/i.exec(kind) || ['', kind, ''];
      for (const nominal of at('Nominal Size').split(/\s*,\s*/).filter(Boolean)) rows.push({ sku: '', code: at('Color Code'), color, nominal, actual: '', thickness: at('Thickness').includes(',') ? '' : at('Thickness'), finish: at('Finish'), shape: onSheet ? kind : shape, pattern: onSheet, design, edge: '', body: '', shade: at('Shade Variation'), sheet: !!onSheet || /mosaic|mount/i.test(kind) || shelf === 'mosaic' || /mosaic/i.test(series), apart: '' });
    });
    for (const like of Map.groupBy(rows, r => [r.code, said(r.nominal), r.design].join('|')).values()) if (like.length > 1) {
      const differ = (of: (r: Row) => string) => new Set(like.map(of)).size > 1, finish = differ(r => r.finish), kind = differ(r => r.pattern || r.shape);
      for (const r of like) r.apart = [finish && r.finish, kind && (r.pattern || r.shape)].filter(Boolean).join(' ');
    }
  }
  if (!series || rows.some(r => !r.code || !r.nominal) || !rows.length && !p.includes('Additional Colors')) return null;
  const table = p.indexOf('Target Dcof Wet'), end = p.indexOf('Pool Linings', table);
  const uses = table < 0 || end < 0 ? null : USES.flatMap(([use, words]) => { const i = p.findIndex((s, i) => i > table && i <= end && s.startsWith(words)); return i >= 0 && p[i + 2] === '✔' ? [use] : []; });
  // The words above the table of uses only: what follows names other series too.
  const own = p.slice(0, stopOf(p)).join(' '), says = /\bglass (?:mosaic|tile)|\b(?:with|colored|crystallized) glass\b|Finish : Glass\b/i.test(own) ? 'glass' : /\bporcelain\b/i.test(own) ? 'porcelain' : '';
  const trims: Page['trims'] = [];
  p.forEach((s, i) => { const m = /^(?:Shape Number|Shape)\s*:\s*(\S.*)$/.exec(s); if (m && i > 1) trims.push({ name: p[i - 2], size: p[i - 1].replace(/^Size\s*:\s*/, ''), shape: m[1].trim() }); });
  const pictures = [...html.matchAll(/https:\/\/s7d9\.scene7\.com\/is\/image\/daltile\/([^"?:]+)[^"]*"[^>]*data-asset-type="ProductImage"/g)].map(m => m[1]), 
    // Older pages have no cut-out picture. There the first one named after the page's own color code is taken that shows tile flat, not in a room or a hand.
    named = rows[0] ? [...html.matchAll(/https:\/\/s7d9\.scene7\.com\/is\/image\/daltile\/([^"?:&\s]+)/g)].map(m => m[1]).filter(x => x.startsWith(`DAL_${rows[0].code}_`) && !/RES|COM_|LivePanel|HandHeld|Video|Animation|Corner|Angle|Flip|Silhouette|Jolly|Trim|Bullnose/i.test(x)) : [],
    plain = pictures.find(x => /_silo/i.test(x)) ?? pictures.find(x => /swatch/i.test(x)) ?? named[0] ?? '';
  return { url, shelf, series, rows, uses, joint: after('Grout Joint Recommendation:'), absorption: after('ASTM C373'), stone: /^Group [A-D]: /.test(after('Soundness')), says, trims, picture: plain && `https://s7d9.scene7.com/is/image/daltile/${plain}?wid=16&hei=16&fmt=png` };
}

/** The middle color of a small picture (PNG, 8 bits, RGB or RGBA), without the plain white it stands on. */
export function middleColor(png: Uint8Array): string | null {
  const b = Buffer.from(png); if (b.length < 40 || b.readUInt32BE(0) !== 0x89504e47) return null;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), bits = b[24], kind = b[25], n = kind === 2 ? 3 : kind === 6 ? 4 : 0; if (bits !== 8 || !n || b[28] || w * h > 4096) return null;
  const parts: Buffer[] = []; for (let at = 8; at + 8 <= b.length;) { const long = b.readUInt32BE(at); if (b.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + long)); at += long + 12; }
  const raw = inflateSync(Buffer.concat(parts)), row = w * n, out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < row; x++) {
    const left = x >= n ? out[y * row + x - n] : 0, up = y ? out[(y - 1) * row + x] : 0, corner = y && x >= n ? out[(y - 1) * row + x - n] : 0, by = left + up - corner, [p, q, r] = [Math.abs(by - left), Math.abs(by - up), Math.abs(by - corner)];
    out[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, left, up, left + up >> 1, p <= q && p <= r ? left : q <= r ? up : corner][raw[y * (row + 1)]];
  }
  const all = Array.from({ length: w * h }, (_, i) => [...out.subarray(i * n, i * n + n)]).filter(x => n < 4 || x[3] > 200), dots = all.filter(x => Math.min(x[0], x[1], x[2]) < 252), use = dots.length > all.length / 12 ? dots : all;
  return use.length ? `#${[0, 1, 2].map(c => use.map(x => x[c]).sort((a, b) => a - b)[use.length >> 1].toString(16).padStart(2, '0')).join('')}` : null;
}

const NUMBER = String.raw`(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d*\.?\d+)`, SIZE = new RegExp(String.raw`^(${NUMBER})\s*[xX]\s*(${NUMBER})$`), ONE = new RegExp(`^(${NUMBER})$`);
const value = (s: string) => s.split(/[ -]/).reduce((t, x) => { const [a, b] = x.split('/'); return t + (b ? +a / +b : +a); }, 0), inch = (s: string) => `${s.replace('-', ' ').replace(/^\./, '0.')} in`;
/** "12X24" as length and width; null for "Penny Rounds" or "Random Linear". */
export function sizeOf(s: string): [string, string] | null {
  const two = SIZE.exec(s.trim()); if (two) return value(two[1]) >= value(two[2]) ? [inch(two[1]), inch(two[2])] : [inch(two[2]), inch(two[1])];
  const one = ONE.exec(s.trim()); return one ? [inch(one[1]), inch(one[1])] : null;
}
const said = (s: string) => s.replace(/(\d)\s*[xX]\s*(?=[\d.])/g, '$1 x ').replace(/(\d)-(\d+\/)/g, '$1 $2').trim(), slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** "5/16" is in inches; pavers say "2CM". Null for several at once. */
const thickOf = (s: string) => ONE.test(s) ? inch(s) : /^\d+\s*(?:cm|mm)$/i.test(s) ? s.toLowerCase().replace(/\s*(cm|mm)$/, ' $1') : null;
/** What stands for the item number on a color page: the code and the size, and the texture, finish or pattern where only that sets two apart. */
const numberOf = (r: Row) => [r.code, said(r.nominal), r.design, r.apart].filter(Boolean).join(' ');
const title = (s: string) => s.replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim();

function faceOf(finish: string, design: string): Product['face'] {
  if (/textur|structur|stepwise|grip|abrasive|cleft|split/i.test(finish)) return 'textured';
  if (/satin|semi|honed|lappato/i.test(finish)) return 'satin';
  if (/gloss|polish|glass|metallic|mirror/i.test(finish) && !/unpolish/i.test(finish)) return 'gloss';
  return /undulat|handcraft/i.test(design) && !/matte/i.test(finish) ? 'satin' : 'matte';
}
/** Up to 0.5% water taken up is porcelain, by the standard the pages quote (ASTM C373, ANSI A137.1). Glass takes up none either: a page that gives no body type has to say
 *  which it is, or be listed for floors, or belong to a series that is glass. Otherwise it is null, not known. */
function bodyOf(row: Row, page: Page, glassSeries: boolean): Product['body'] | null {
  const words = `${row.body} ${row.finish} ${row.shape} ${row.pattern}`;
  if (/glass/i.test(words) && !/glazed/i.test(row.body)) return 'glass'; if (/stone|marble|travertine|limestone|slate/i.test(row.body)) return 'stone'; if (/metal(?!lic)/i.test(row.body)) return 'metal';
  const m = /([\d.]+)/.exec(page.absorption); if (!m) return /porcelain|color ?body/i.test(row.body) ? 'porcelain' : /ceramic|wall body/i.test(row.body) ? 'ceramic' : page.stone ? 'stone' : null;
  // A color page has one figure for all its sizes, that of its mosaics (under 3%). Where its own text says porcelain, the tile beside them is.
  if (+m[1] > 0.5) return !row.body && !row.sheet && +m[1] <= 3 && page.says === 'porcelain' ? 'porcelain' : 'ceramic'; if (row.body || page.says === 'porcelain') return 'porcelain';
  return page.says === 'glass' || glassSeries ? 'glass' : page.uses?.includes('dry') ? 'porcelain' : null;
}
/** What the app can lay as a field, by the words of the page. */
function shapeOf(row: Row): Product['shape'] {
  if (row.pattern) return /^(straight joint|brick joint|staggered joint|off ?set|(?:straight )?stack(?:ed)?|linear|herringbone|block random|uniform)$/i.test(row.pattern) && SIZE.test(row.nominal) || ONE.test(row.nominal) && /^(straight|brick) joint$/i.test(row.pattern) ? 'rectangle' : /^hexagon$/i.test(row.pattern) ? 'hexagon' : 'other';
  if (/^hexagon/i.test(row.shape)) return 'hexagon'; /* a "linear hexagon" is drawn out and cannot be laid yet */ if (/^(xterior paver|plank)$/i.test(row.shape) && SIZE.test(row.nominal)) return 'rectangle';
  return /^(rectangle|square)?( mosaic)?$/i.test(row.shape.trim()) && sizeOf(row.nominal) !== null || /^(rectangle|square)\b/i.test(row.shape) && !/chevron|picket|arrow|bevel?ed (?:hex)|random/i.test(row.shape) ? 'rectangle' : 'other';
}

/** On the tile shelves of the site, but large panels that are glued up whole. */
const NOT_TILE = /^(marvellaire|luxora)/i;

export type Told = { file: CatalogFile; /** Series with their number of items, for comparing with the site. */ series: { name: string; items: number }[]; /** What was left out, and why. */ left: string[] };
export type Kept = { page: Page; read: string; /** Its color, from its picture. */ color: string | null };
/** Item numbers another file of the catalog has already with more about them, such as the content of a box. */
export type Had = (code: string, size: string) => boolean;

/** All pages as one catalog file. Items that share everything a buyer decides by (series, finish, shape, where they may go) are one product. */
export function daltileCatalog(all: Kept[], wall: { read: string }, had: Had = () => false): Told {
  const left: string[] = [], bare = new Set<string>(), groups = new Map<string, { page: Page; row: Row; body: Product['body']; shape: Product['shape']; list: { page: Page; row: Row; read: string; color: string | null }[] }>(), seen = new Map<string, string>(), trims = new Map<string, Map<string, { t: Page['trims'][number]; page: Page; read: string }>>();
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ''), glass = new Set(all.filter(x => x.page.says === 'glass').map(x => x.page.series));
  for (const { page, read, color } of all.toSorted((a, b) => a.page.url < b.page.url ? -1 : a.page.url > b.page.url ? 1 : 0)) {
    if (!page.rows.length) { left.push(`${page.series}, ${place(page.url).page}: the site lists no size of it`); continue; }
    const other = NOT_TILE.test(page.series) || /panel|slab|cast marble/i.test(page.rows[0].body) ? 'panels for shower walls' : /vinyl|pvc|glue ?down|laminate/i.test(page.rows[0].body) || /guard ?x? technology/i.test(page.rows[0].finish) ? 'planks of vinyl or the like' : '';
    if (other) { if (!bare.has(page.series)) left.push(`${page.series}: ${other}, not tile`); bare.add(page.series); continue; }
    for (const row of page.rows) {
      const body = bodyOf(row, page, glass.has(page.series)), shape = shapeOf(row), key = plain(row.sku || numberOf(row));
      if (!body) { left.push(`${page.series} ${row.code} ${row.nominal}: the page does not say what it is made of`); continue; }
      if (had(row.code, row.nominal)) continue;
      const other = seen.get(key); if (other) { left.push(`${page.series} ${row.sku || numberOf(row)}: the same number is listed ${other === page.series ? 'twice' : `under ${other}`}`); continue; }
      seen.set(key, page.series);
      const id = [page.series, title(row.finish), title(row.design), row.sheet ? `${row.pattern || row.shape || 'mosaic'} ${said(row.nominal)}` : shape === 'other' ? row.shape : shape === 'hexagon' ? 'hexagon' : '', body, page.uses?.join('+') ?? '?', page.joint].join('|');
      const g = groups.get(id) ?? groups.set(id, { page, row, body, shape, list: [] }).get(id)!; g.list.push({ page, row, read, color });
    }
    const mine = trims.get(page.series) ?? trims.set(page.series, new Map()).get(page.series)!; for (const t of page.trims) if (!mine.has(plain(t.shape))) mine.set(plain(t.shape), { t, page, read });
  }
  const sources = new Map<string, Source>(), products: Product[] = [], ids = new Set<string>();
  /** Long names are cut off with a few letters of their own, so that an id never depends on what else is in the catalog. */
  const idOf = (s: string) => { const base = `daltile-${slug(s)}`, id = base.length <= 80 ? base : `${base.slice(0, 71).replace(/-$/, '')}-${createHash('sha1').update(base).digest('hex').slice(0, 8)}`; if (ids.has(id)) throw new Error(`Two products would get the id ${id}`); ids.add(id); return id; };
  const sourceOf = (page: Page, read: string): string => { const { series, page: name } = place(page.url), id = `dal-${slug(`${series} ${name}`)}`.slice(0, 80).replace(/-$/, ''); if (!sources.has(id)) sources.set(id, { id, title: `Daltile ${title(page.series)}, product pages of its colors, this one first`, url: page.url, by: 'maker', dated: '', read }); return id; };
  const WALL: Source = { id: 'dal-wall-tile', title: 'Daltile, choosing the right wall tile', url: WALL_PAGE, by: 'maker', dated: '', read: wall.read };
  // What a group is called. Where two would be called the same, what sets them apart is added: their sizes, then the joint, what they are made of and where they may go.
  const named = [...groups.values()].map(g => { const { row, shape, page } = g, finish = title(row.finish), kind = title(row.pattern || row.shape), what = row.sheet ? `${kind.toLowerCase() || 'mosaic'}${/mosaic/i.test(kind) || !kind ? '' : ' mosaic'}${sizeOf(row.nominal) ? `, ${said(row.nominal)}` : ''}` : shape === 'other' ? kind.toLowerCase() : shape === 'hexagon' ? 'hexagon' : '';
    return { ...g, name: [title(page.series), [title(row.design), finish].filter(Boolean).join(' ').toLowerCase(), what].filter(Boolean).join(', ') }; });
  for (const more of [(g: typeof named[number], _same: typeof named) => [...new Set(g.list.map(x => said(x.row.nominal)))].sort().join(' and '), (g: typeof named[number]) => g.page.joint && `${g.page.joint.replace(/"/g, ' in')} joint`, (g: typeof named[number]) => g.body, (g: typeof named[number], same: typeof named) => g.page.uses ? USES.filter(([u]) => g.page.uses!.includes(u) && !same.every(x => x.page.uses?.includes(u))).map(([, , words]) => words).join(' and ').replace(/^./, c => `for ${c}`) : 'uses not stated', (g: typeof named[number]) => g.row.shape.toLowerCase(), (g: typeof named[number]) => g.row.pattern.toLowerCase()])
    for (const same of Map.groupBy(named, g => slug(g.name)).values()) if (same.length > 1) { const add = same.map(g => more(g, same)); if (new Set(add).size > 1) same.forEach((g, n) => { if (add[n]) g.name = `${g.name}, ${add[n]}`; }); }
  for (const { page, row, body, shape, list, name } of named) {
    const has = (u: Use) => page.uses?.includes(u) ?? false, finish = title(row.finish), src = sourceOf(page, list[0].read);
    const wetWall = has('walls') && (body === 'ceramic' || body === 'porcelain'), wet = has('shower') || has('pools') || has('level') || wetWall, floors = has('dry') || has('level'), same = (of: (r: Row) => string) => new Set(list.map(x => of(x.row))).size === 1 ? of(row) : '';
    const facts = [...page.uses?.length ? [{ label: 'Its maker lists it for', value: USES.filter(([u]) => has(u)).map(([, , words]) => words).join(', ') }] : [], ...page.joint ? [{ label: 'Joint its maker recommends', value: page.joint.replace(/"/g, ' in') }] : [], ...same(r => r.shade) ? [{ label: 'Shade variation', value: same(r => r.shade) }] : [], ...same(r => r.edge) ? [{ label: 'Edge', value: same(r => r.edge) }] : [], ...page.absorption ? [{ label: 'Water absorption (ASTM C373)', value: `${page.absorption}%` }] : []];
    const items = list.map(({ row: r, color }): Item => {
      const nominal = sizeOf(r.nominal), actual = r.sheet ? null : sizeOf(r.actual.replace(/\s+/g, ' ')), sheet = r.sheet && shape === 'rectangle' ? sizeOf(r.actual) : null, area = sheet && value(sheet[0].slice(0, -3)) * value(sheet[1].slice(0, -3)) / 144, thick = thickOf(r.thickness);
      return { sku: r.sku || numberOf(r), seen: r.sku ? `${r.sku}; Color Code ${r.code}` : `${r.design ? `${r.shape} ${r.design}, ` : ''}Color Code: ${r.code}, Nominal Size: ${r.nominal}${r.apart && `, ${r.apart}`}`, name: `${title(r.color)}, ${sizeOf(r.nominal) && !ONE.test(r.nominal) ? said(r.nominal) : ONE.test(r.nominal) ? `${r.nominal} in` : said(r.nominal)}${row.sheet && !/mosaic/i.test(r.nominal) ? ' mosaic' : ''}`, color, size: actual ?? nominal, thickness: thick,
        pack: { kind: r.sheet ? 'sheet' : 'box', pieces: null, area: area && area > 0.2 && area < 5 ? `${area.toFixed(2)} sqft` : null, litres: null, kg: null } };
    });
    const ticks = USES.filter(([u]) => has(u)).map(([, words]) => `${words} ✔`).join('; '), quote = row.sku ? `Color Code ${row.code}, Color Name ${row.color}, Nominal Size ${row.nominal}${row.actual ? `, Actual Size ${row.actual}` : ''}` : `Color Code: ${row.code}, Nominal Size: ${row.nominal}`;
    const said_: Product['proof'] = [{ source: src, page: '', says: quote, for: ['sku', ...items.some(i => i.size) ? ['size' as const] : [], ...items.some(i => i.pack.area) ? ['pack' as const] : []] }];
    if (items.some(i => i.thickness)) said_.push({ source: src, page: '', says: `${row.sku ? 'Nominal Thickness ' : 'Thickness: '}${list.find(x => thickOf(x.row.thickness))!.row.thickness}`, for: ['thickness'] });
    if (page.uses) said_.push({ source: src, page: '', says: `Suitable: ${ticks || 'nothing is ticked'}`, for: ['floors', 'exterior', 'facts', ...wet && !wetWall || has('shower') || has('pools') || has('level') ? ['wet' as const] : []] });
    else if (facts.length) said_.push({ source: src, page: '', says: facts[0].value, for: ['facts'] });
    if (wetWall && !(has('shower') || has('pools') || has('level'))) { sources.set(WALL.id, WALL); said_.push({ source: WALL.id, page: '', says: 'We recommend ceramic and porcelain for the shower wall', for: ['wet'] }); }
    products.push({
      id: idOf(name), maker: 'Daltile', name, kind: row.sheet ? 'mosaic' : 'tile', about: `${{ porcelain: 'Porcelain', ceramic: 'Ceramic', glass: 'Glass', stone: 'Stone', metal: 'Metal', cement: 'Cement', '': '' }[body]} ${row.sheet ? 'mosaic on sheets' : 'tile'} for ${floors ? has('walls') ? 'floors and walls' : 'floors' : has('walls') ? 'walls' : 'what its page names'}${has('shower') ? ', shower floors too' : ''}. ${page.shelf.endsWith('-look') ? `${page.shelf.replace('-look', '').replace(/^./, c => c.toUpperCase())} look.` : ''}`.trim(),
      body, shape, face: faceOf(finish, row.design), wet: wet ? 'yes' : 'unknown', floors: page.uses ? floors ? 'yes' : 'no' : 'unknown', exterior: page.uses ? has('outside') ? 'yes' : floors ? 'no' : 'unknown' : 'unknown', dcof: null, joint: null, coverage: [], facts, goesWith: [], proof: said_,
      items, ...page.uses && floors ? { showerFloor: has('shower') ? 'yes' as const : 'no' as const } : {},
    });
  }
  for (const [series, list] of trims) {
    const some = [...list.values()].filter(x => sizeOf(x.t.size)); if (!some.length) continue;
    const { page, read } = some[0], src = sourceOf(page, read), t = some[0].t;
    products.push({ id: idOf(`${title(series)} trim`), maker: 'Daltile', name: `${title(series)}, trim`, kind: 'tile-trim', about: 'Bullnose, cove, liners and corners of this series. Ordered by the color code of the tile together with the shape number; not every color has every piece.', body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [], facts: [], goesWith: [],
      proof: [{ source: src, page: '', says: `${t.name}, ${t.size}, Shape${page.rows[0].sku ? '' : ' Number'}: ${t.shape}`, for: ['size'] }],
      items: some.map(({ t }) => ({ sku: null, seen: '', name: `${title(t.name)}, ${said(t.size)}, shape ${t.shape}`, color: null, size: sizeOf(t.size), thickness: null, pack: { kind: 'piece' as const, pieces: null, area: null, litres: null, kg: null } })) });
  }
  const count = Map.groupBy(products.filter(p => p.kind !== 'tile-trim'), p => p.name.split(', ')[0]);
  return { file: { kind: 'tile-catalog', sources: [...sources.values()], products }, series: [...count].map(([name, l]) => ({ name, items: l.reduce((n, p) => n + p.items.length, 0) })), left };
}
