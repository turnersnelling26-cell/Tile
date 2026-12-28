// Builds the catalog of SpearTek from what tools/read-speartek.py read in its yearly catalog (a PDF) and on its shop pages: no LLM, no prices, nothing guessed, and the same facts always give the same file.
//
// A table prints one number for all colors, "AMF__2.5X8STN**", and the code of each color under its sample, "Black (BLK)". The blank is filled in with the code, as the maker's own list of discontinued items does
// (PPI____2.5X8MAT** stands there as PPIAUTN2.5X8MAT). The two stars only say that it is sold by the full box.
// What the collections look like (marble, wood, a printed pattern) stands in `LOOKS` below, by a look at their pages on 2026-12-28. Nothing else is taken from pictures but one average color of each sample.
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';
import { colorKey } from '../../src/core/looks.ts';

type Row = { Size: string; Finish?: string; Edge?: string; 'Dot/Verticals'?: string; UoM?: string; 'Sq Ft/Box'?: string; 'Sq Ft/Sheet'?: string; SKU?: string };
type Color = { group: string; name: string; code: string; color: string; spread: number };
type Page = { page: number; title: string; side: string; colors: Color[]; tables: { title: string; rows: Row[] }[]; band?: { color: string; spread: number } };
export type SpeartekFacts = { read: string; edition: string; pages: Page[]; discontinued: string[]; site: Record<string, { body: string; variation: string[]; rated: string }> };

/** The link on its site, without the part that counts visits. The app only ever asks whether it changed (keeper.ts), never for the 200 MB. */
const PDF = 'https://www.dropbox.com/scl/fi/0py5xkgkrcw1e11mfm33j/SpearTek-Catalog.pdf?rlkey=0i6xw8m2la4tiqk87ys4wimdy&dl=0', BOOK = 'speartek-catalog', PRINT = 'It has a pattern of its maker’s own.';
type Look = { words?: string; about?: string };
const LOOKS: [RegExp, Look][] = [
  [/^striata cross cut\/deco/, { words: 'travertine look, deco', about: PRINT }], [/^(?:exeter|jitney|sepia)\/|^mediterranea\/(?!black$|white$)/, { words: 'deco', about: PRINT }], [/^fineart\/.*decor/, { words: 'geometric deco', about: 'A woven geometric pattern in the look of fabric.' }],
  [/^(?:aria|aura|bianco lasa|crescendo|fantasy|forte|legato|moderne|nocturne|quartzart|sable|sonata|statuario venato|verona|vivace)\//, { words: 'marble look' }],
  [/^olympia\//, { words: 'marble look, ribbed', about: 'Its face has a few broad flutes along its length.' }], [/^reed\//, { words: 'ribbed', about: 'Its ribs run one way: turned by a quarter from tile to tile they make a checkered wall.' }],
  [/^tekoa\//, { words: 'marble look, textured', about: 'Its face is rough like broken marble.' }], [/^karabella\//, { words: 'split face ledger', about: 'One piece looks like a stack of thin split stones.' }], [/^hearthstone\//, { words: 'stacked stone', about: 'One piece looks like a stack of thin split stones.' }],
  [/^(?:colosseum|meridian|striata .*)\//, { words: 'travertine look' }], [/^(?:imperial|ridge|marbella)\//, { words: 'stone look' }], [/^slateart\//, { words: 'slate look' }], [/^(?:creekside|legacy|rusticart|duella)\//, { words: 'concrete look' }],
  [/^plantation\//, { words: 'wood look' }], [/^(?:prism|woodwork)\//, { words: 'wood look, parquet', about: 'Each large piece shows a square of parquet. The app draws the wood without the parquet.' }], [/^fineart\//, { words: 'fabric look' }],
  [/^hera\//, { words: 'brick look, herringbone block', about: 'One large piece looks like small bricks laid in herringbone, with a stepped outline that reaches into the next piece.' }],
  [/^heirloom\/(?:barn|beach)/, { words: 'reclaimed thin brick', about: 'Slices of old brick.' }], [/^heirloom\/.*whitewash/, { words: 'thin brick, whitewashed' }], [/^heirloom\//, { words: 'thin brick' }],
];
/** Finish in the maker's word, and how the app shows it. "Natural" porcelain is as it comes from the kiln: matte. */
const FINISH: Record<string, [string, Product['face']]> = {
  glossy: ['glossy', 'gloss'], matte: ['matte', 'matte'], satin: ['satin', 'satin'], polished: ['polished', 'gloss'], honed: ['honed', 'satin'], natural: ['natural matte', 'matte'], textured: ['textured', 'textured'], tumbled: ['tumbled', 'textured'], brushed: ['brushed', 'matte'],
  splitstone: ['splitstone, textured', 'textured'], strong: ['strong, textured', 'textured'], 'honed filled': ['honed and filled', 'satin'], 'honed unfilled': ['honed, unfilled', 'satin'], 'glossy crackle': ['glossy crackle', 'gloss'], 'faux crackle': ['faux crackle', 'gloss'],
  'polished/beveled': ['polished', 'gloss'], 'honed/polished': ['honed and polished', 'satin'], 'matte/glossy': ['matte and glossy', 'matte'], 'natural / polished': ['natural and polished', 'matte'], 'barn brick': ['', 'textured'], 'beach house': ['', 'textured'], '': ['', 'textured'],
};
/** One line of page 70 whose bold letters came out garbled; its number says the same ("PPI____2.5X8BNMAT"). */
const mended = (page: number, r: Row): Row => page === 70 && /\.\./.test(r.Size) ? { ...r, Size: '2.5"x8" Bullnose', Finish: 'Matte' } : r;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), N = String.raw`(?:\d+ )?\d+(?:\.\d+|\/\d+)?`, TWO = new RegExp(`^(${N})"?\\s*x\\s*(${N})["'.]?\\s*(.*)$`, 'i'), ONE = new RegExp(`^(${N})"\\s*(.*)$`);
const value = (s: string) => s.split(' ').reduce((t, x) => { const [a, b] = x.split('/').map(Number); return t + (b ? a / b : a); }, 0);
/** `5/8"x1" Bianco Carrara Mini Chevron` as two sizes and the rest. */
function sized(s: string): { size: [string, string] | null; label: string; rest: string } {
  const two = TWO.exec(s), one = two ? null : ONE.exec(s), rest = (two?.[3] ?? one?.[2] ?? s).trim(); if (!two && !one) return { size: null, label: '', rest };
  const [a, b] = two ? [two[1], two[2]] : [one![1], one![1]]; return { size: (value(a) >= value(b) ? [a, b] : [b, a]).map(x => `${x} in`) as [string, string], label: two ? `${a} x ${b}` : a, rest };
}

type Rated = { variation: string; floors: Product['floors']; exterior: Product['exterior']; wet: Product['wet']; pool: string; outside: string; says: string; key: string };
/** What the shop page of the collection says of this body and finish. A condition stands behind the rating it is for; those behind "Exterior Rated Wall Only" stay unknown, and are told in words. */
function ratedAs(f: SpeartekFacts, title: string, body: string, matte: boolean, color: string): Rated {
  const none: Rated = { variation: '', floors: 'unknown', exterior: 'unknown', wet: 'unknown', pool: '', outside: '', says: '', key: '' }, keys = Object.keys(f.site).filter(k => k.startsWith(`${slug(title)}-`)), key = keys.length > 1 ? keys.find(k => k.includes(body)) : keys[0]; if (!key) return none;
  const { variation, rated } = f.site[key], v = title === 'Hera' ? color === 'Mix' ? 'V4' : 'V2' : title === 'Limora' ? matte ? 'V4' : 'V2' : variation[0] ?? '', parts = rated.split(/(Wall Rate[ds]|Floor Rated|Exterior Rated|Pool Rated|Covered Outdoor)/).map(s => s.trim()), says = [variation.map(x => `${x} Variation`).join(', '), rated].filter(Boolean).join(', ');
  if (!rated) return { ...none, key, says, variation: v };
  const terms = (name: string) => { const i = parts.indexOf(name); return i < 0 ? null : parts[i + 1] || (name === 'Exterior Rated' && /^Wall/.test(parts[i + 2] ?? '') ? 'Wall Only' : ''); }, forBody = (t: string | null) => t !== null && !(/Porcelain Only/.test(t) && body !== 'porcelain') ? t.replace(/Porcelain Only|Glossy and Matte/g, '').trim() : null;
  const floor = forBody(terms('Floor Rated')), out = forBody(terms('Exterior Rated')), pool = forBody(terms('Pool Rated')), covered = terms('Covered Outdoor');
  return { variation: v, key, says, floors: floor === null ? parts.some(p => /^Wall Rate/.test(p)) ? 'no' : 'unknown' : /Matte Only/.test(floor) && !matte ? 'no' : 'yes', exterior: out === '' ? 'yes' : 'unknown', wet: pool === '' ? 'yes' : 'unknown', pool: pool === '' ? 'yes' : '', outside: covered !== null ? 'covered outdoor only' : out ? out.toLowerCase() : '' };
}

type Made = { page: number; title: string; series: string; body: 'porcelain' | 'ceramic' | 'stone'; kind: Product['kind']; finish: string; face: Product['face']; look: Look; what: string; shape: Product['shape']; color: string; sku: string | null; seen: string; size: Item['size']; label: string; pack: Item['pack']; edge: string; sheet: string; full: boolean; rated: Rated; says: string; facts: [string, string][]; tone: Color | null };

/** What the words after a size mean, in the words the app knows. */
function shapeOf(rest: string, mosaic: boolean, edge: string): { what: string; shape: Product['shape'] } {
  const s = rest.toLowerCase(), r = (what: string, shape: Product['shape'] = 'rectangle') => ({ what: mosaic ? `${what} mosaic` : what, shape });
  if (/hex/.test(s)) return r(/madison/.test(s) ? 'Madison Avenue hexagon' : 'hexagon', 'hexagon'); if (/diagonal basketweave/.test(s)) return r('diagonal basketweave with dots', 'other'); if (/basketweave/.test(s)) return r('basketweave with dots', 'other'); if (/dot-?less weave/.test(s)) return r('dotless weave', 'other');
  if (/herringbone/.test(s)) return r('herringbone'); if (/chevron/.test(s)) return r('chevron', 'other'); if (/penny/.test(s)) return r('penny round', 'other'); if (/polk-a-dot/.test(s)) return r('1 inch rounds', 'other'); if (/straight joint/.test(s)) return r('straight joint');
  if (/beveled brick/.test(s)) return r('beveled brick joint'); if (/brick joint|mini brick/.test(s)) return r(/mini/.test(s) ? 'mini brick joint' : 'brick joint'); if (/lantern|octagon|diamondback|wickerworks|metro design|star pattern|pattern|wavy/.test(s)) return r(s.replace(/\(3d\) wavy mix/, '3D wavy mix').replace(/ pc /, ' piece '), 'other');
  if (/\b(cross|star)\b/.test(s)) return r(s, 'other'); if (/framed/.test(s)) return r('framed'); return r(/^bevel$/i.test(edge) ? 'beveled' : '');
}
const KEEP = /^(Glossy|Matte|Ceramic|Porcelain) Colors$/;
/** The colors a line is sold in, as its notes say. */
function colorsOf(p: Page, table: string, r: Row): Color[] {
  const sku = r.SKU ?? '', list = p.colors.filter(c => { const g = KEEP.exec(c.group)?.[1]; return !g || (/Ceramic|Porcelain/.test(g) ? table.startsWith(g) : r.Finish === g); });
  if (p.title === 'Aura') return /Onyx colors not available/.test(sku) ? list.filter(c => !/^Onyx/.test(c.name)) : /ONLY/.test(sku) ? list.filter(c => /^Onyx/.test(c.name)) : list;
  if (p.title === 'Cascade' && /GL\*\* \w/.test(sku)) { const of = sku.split('** ')[1].split(', '); return list.filter(c => of.includes(c.name)); }
  if (p.title === 'Hera') return list.filter(c => (c.name === 'Light') === /Light Only/.test(sku)); if (p.title === 'Striata Cross Cut') return list.filter(c => c.name !== 'Deco' || r.Size === '24"x24"');
  if (p.title === 'Heirloom') return list.filter(c => /^Artisan/.test(c.group) && /WW$/.test(c.code) === /WHITEWASH/.test(r.Size)); return list;
}
/** Names the page prints in two lines or with a slip. */
const NAMED: Record<string, string> = { BSWW: 'Brown Stone whitewash', SSWW: 'Sandstone whitewash', VTWW: 'Vintage whitewash', SRBG: 'Serena Beige' };
const BUCKHEAD: Record<string, string> = { 'Black Mosaics': 'Black', 'Grey Mosaics': 'Grey', 'White Mosaics': 'White', 'White/Black Mixed Mosaics': 'White/Black' };

function makeRow(f: SpeartekFacts, p: Page, table: string, r0: Row, left: string[]): Made[] {
  const r = mended(p.page, r0), raw = (r.SKU ?? '').replace(/( SKU)+$/, ''), printed = /\bAR__3HEXPO\b/.exec(raw)?.[0] ?? raw.replace(/\*\*.*$/, '').replace(/ \(.*$/, '').replace(/\.\.$/, '').replace(/^LUM\.\. /, 'LUM__').trim(), title = p.title === 'LIMORA' ? 'Limora' : p.title, series = p.colors.some(c => /^(?:Ceramic|Porcelain)/.test(c.group)) ? `${title} ${table.split(' ')[0]}` : title /* Seasons: other colors for each body */;
  const trim = /Trim/.test(table), mosaic = /Mosaics/.test(table), set = /Pattern Sets/.test(table), whole = set ? { size: null, label: '', rest: `pattern set, ${r.Size.replaceAll('"', '').replace(/x/g, ' x ')}` } : sized(r.Size); let { size, rest, label } = whole;
  const body: Made['body'] = /STONE/.test(p.side) || !p.side ? 'stone' : title === 'Harmony' || p.side === 'BRICK' || p.side.startsWith('CERAMIC') && !/Porcelain/.test(table) ? 'ceramic' : 'porcelain', edge = (r.Edge ?? '').toLowerCase(), said = (r.Finish ?? '').toLowerCase(), [finish, face] = FINISH[said] ?? (() => { throw new Error(`page ${p.page}: no finish called ${r.Finish}`); })();
  const dot = r['Dot/Verticals'] && r['Dot/Verticals'] !== 'N/A' ? r['Dot/Verticals'].replace('D/Oro', "D'Oro") : '', single = title.replace(/ (?:Marble|Travertine)$/, ''), blank = /_+/.exec(printed), facts: [string, string][] = [], area = r['Sq Ft/Box'], sheetArea = r['Sq Ft/Sheet'] ?? /^([\d.]+) Sq Ft Sheet/.exec(r.UoM ?? '')?.[1];
  let sheet = /^([\d.]+)"x([\d.]+)" Sheet/.exec(r.UoM ?? '')?.slice(1, 3).join(' x ') ?? '', names: { color: string; tone: Color | null; code: string }[];
  const own = (name: string): Color | null => p.colors.find(c => c.name === name) ?? null, band: Color | null = p.band && !/^(?:51|Buckhead)/.test(title) ? { group: '', name: single, code: '', ...p.band } : null;
  if (title === '51 Shades of Grey') { const m = /^(.*?) (?:Dot-Less Weave|Mini Chevron|Polk-A-Dot|Star Pattern)$/.exec(rest)!; names = [{ color: m[1].replace(' / ', '/'), tone: null, code: '' }]; rest = rest.slice(m[1].length + 1); }
  else if (title === 'Buckhead') names = [{ color: BUCKHEAD[table] + (/Blend/.test(rest) ? ' blend' : ''), tone: null, code: '' }];
  else if (blank) names = colorsOf(p, table, r).map(c => ({ color: (NAMED[c.code] ?? c.name), tone: c, code: c.code }));
  else if (p.colors.length) { const name = /Decor/.test(rest) ? rest.replace(' Decor', ' decor') : /Solid/.test(rest) ? rest.replace('Solid ', '') : p.colors.length === 1 ? p.colors[0].name : title === 'Hera' ? 'Light' : title === 'Luminous' ? 'White' : /Brick/.test(said) || said === 'beach house' ? r.Finish! : said === 'barn brick' ? 'Barn Brick' : dot; names = [{ color: name, tone: own(name), code: '' }]; }
  else {
    // A mosaic of several stones is named after them, and one with dots after both.
    const several = dot.includes(', ') || /^Light\//.test(dot), lighter = /Lighter/.test(r.Size + raw); names = [{ color: several ? dot.replaceAll(', ', '/') : `${single}${lighter ? ' lighter' : ''}`, tone: several || lighter ? null : band, code: '' }];
  }
  if (title === 'Oyster Bay Marble' && /^(Casa|Dolomite|Thassos) /.test(rest)) { left.push(`page ${p.page}, ${printed}: listed again from its own collection`); return []; }
  if (printed === 'CAOYFA.5X1.2MINIH') { left.push(`page ${p.page}, ${printed}: called polished, but with the letter for honed; page 19 has the same mix as …MINIPO`); return []; }
  if (dot && !names[0].color.includes('/') && !p.colors.length) for (const n of names) if (/basketweave|diamondback|wickerworks/i.test(rest)) n.color = `${n.color}/${dot} dot`;
  if (p.colors.length && /basketweave/i.test(rest)) facts.push(['Dots', 'the catalog names one color for pieces and dots']);
  const { what, shape } = trim ? { what: rest.toLowerCase(), shape: '' as const } : title === 'Picket' ? { what: 'picket', shape: 'other' as const } : title === 'Hera' ? { what: '', shape: 'other' as const } /* stepped outline */ : shapeOf(rest.replace(/ Mosaics?$/, ''), mosaic, /beveled/.test(said) ? 'bevel' : edge), hex = shape === 'hexagon';
  if (hex && title === 'Fantasy') { sheet = '12 x 13.5'; size = ['3 in', '3 in']; facts.push(['Size', '3 in, from its number and from the other hexagons on sheets of 12 x 13.5 in']); } else if (/^11\.81 x/.test(label)) { sheet = label; size = null; label = ''; }
  if (hex && label === '7 x 8') { size = ['7 in', '7 in']; facts.push(['Length and width in the catalog', '7 x 8 in, flat to flat and point to point']); }
  if (area && !/^[\d.]+$/.test(area)) facts.push(['Box covers', `${area.replace(/^([\d.]+) or/, '$1 or')} sqft, as the catalog says`]);
  const square = /straight joint/.test(what) && sheet ? sheet.split(' x ').map(Number) : null, covers = area && /^[\d.]+$/.test(area) ? area : sheetArea ?? (square ? String(+(square[0] * square[1] / 144).toFixed(3)) : null);
  if (edge) facts.push(['Edge', edge]); if (r.UoM === 'Sq Ft' && !area) facts.push(['Sold', 'by the square foot; the catalog gives no box']);
  const pack: Item['pack'] = { kind: trim ? 'piece' : mosaic ? 'sheet' : 'box', pieces: trim ? 1 : null, area: trim || !covers ? null : `${covers} sqft`, litres: null, kg: null }, readable = !/[. ]/.test(printed.replace(/\d*\.\d+/g, ''));
  if (title === 'Harmony') facts.push(['Body', 'the edge of its page says porcelain; the contents of the catalog and the shop say ceramic, which is taken']); if (title === 'Edino') facts.push(['Body', 'its shop page says porcelain; the catalog says ceramic, which is taken, and nothing is said here of outdoors']);
  if (/\bcross\b/.test(what)) facts.push(['Its star', '6.5 in']);
  if (title === 'Meridian') facts.push(['Special order', 'Amber']);
  return names.map(n => {
    const sku = !readable ? null : blank ? printed.replace(blank[0], n.code) : printed, look = trim ? {} : LOOKS.find(([x]) => x.test(`${title}/${n.color}`.toLowerCase()))?.[1] ?? {}, rated = ratedAs(f, title, body, face !== 'gloss', n.color), hand = !trim && edge === 'handcrafted' && !look.words;
    if (title === 'Edino') { rated.exterior = 'unknown'; rated.wet = 'unknown'; rated.pool = ''; rated.floors = 'no'; }
    return { page: p.page, title, series, body, kind: trim ? 'tile-trim' : mosaic ? 'mosaic' : 'tile', finish, face, look: hand ? { words: 'handcrafted look' } : look, what: /^(?:solid|dark|light) |decor$/i.test(what) ? '' : what, shape: trim ? '' : shape || 'rectangle', color: n.color, sku, seen: sku ? blank ? `${sku}, from ${printed} and ${n.code}` : printed : '', size, label, pack, edge, sheet, full: /\*\*(?![A-Za-z])/.test(raw) && !trim, rated,
      says: [r.Size, r['Dot/Verticals'], r.Finish, r.Edge, r.UoM, area ?? r['Sq Ft/Sheet'], printed + (/\*\*/.test(raw) ? '**' : '')].filter(Boolean).join(' | '), facts, tone: n.tone };
  });
}

/** The catalog, what was left out and why, and one color for each `colorKey` that has a sample. */
export function speartekCatalog(f: SpeartekFacts): { file: CatalogFile; left: string[]; tones: Record<string, { color: string; spread: number; picture: string; read: string }> } {
  const left: string[] = [], rows: Made[] = [], seen = new Map<string, Made>(), sources: Source[] = [{ id: BOOK, title: 'SpearTek 2026 catalog', url: PDF, by: 'maker', dated: `Effective ${f.edition}`, read: f.read }];
  for (const p of f.pages) for (const t of p.tables) for (const r of t.rows) for (const m of makeRow(f, p, t.title, r, left)) {
    if (m.sku) { const had = seen.get(m.sku); if (had) { if (had.page !== m.page) left.push(`page ${m.page}, ${m.sku}: its number stands on page ${had.page} too`); continue; } seen.set(m.sku, m); } rows.push(m);
  }
  const products: Product[] = [], tones: Record<string, { color: string; spread: number; picture: string; read: string }> = {}, ids = new Set<string>();
  const groups = [...Map.groupBy(rows, m => m.kind === 'tile-trim' ? `${m.series}|trim` : [m.series, m.body, m.finish, m.kind, m.look.words, m.what, m.shape, m.rated.floors, m.rated.exterior, m.rated.wet, m.rated.variation].join('|')).values()];
  const nameOf = (m: Made) => m.kind === 'tile-trim' ? `${m.series}, trim` : [m.series, m.finish, m.look.words, m.what].filter(Boolean).join(', '), many = Map.groupBy(groups, l => nameOf(l[0]));
  for (const list of groups) {
    const m = list[0], trim = m.kind === 'tile-trim', twins = many.get(nameOf(m))!, bodies = new Set(twins.map(l => l[0].body)), name = twins.length < 2 ? nameOf(m) : `${nameOf(m)}, ${bodies.size > 1 ? m.body : m.rated.variation}`, id = `speartek-${slug(name)}`.slice(0, 80).replace(/-$/, ''); if (ids.has(id)) throw new Error(`two products are called ${name}`); ids.add(id);
    const label = (x: Made) => trim ? [x.color, x.label, x.what, x.finish.replace(' matte', '')].filter(Boolean).join(', ') : [x.color, x.label].filter(Boolean).join(', ');
    const items: Item[] = list.map(x => ({ sku: x.sku, seen: x.seen, name: label(x), color: null, size: x.size, thickness: null, pack: x.pack })), facts: Product['facts'] = [], fact = (l: string, v: string) => { if (v && !facts.some(x => x.label === l && x.value === v)) facts.push({ label: l, value: v }); };
    const site = m.rated.key ? `speartek-${m.rated.key}`.slice(0, 80) : ''; if (site && !sources.some(s => s.id === site)) sources.push({ id: site, title: `SpearTek ${m.series}, shop page`, url: `https://www.speartektile.com/shop/${m.rated.key}`, by: 'maker', dated: '', read: f.read });
    const by = (get: (x: Made) => string) => { const all = [...Map.groupBy(list.filter(x => get(x)), get)]; return all.length === 1 ? all[0][0] : all.map(([v, l]) => `${[...new Set(l.map(x => x.label || x.what))].join(', ')}: ${v}`).join('; '); };
    if (!trim) {
      fact('Shade variation', m.rated.variation); fact('Edge', by(x => x.edge)); fact('Sheet', by(x => x.sheet && `${x.sheet} in`)); if (list.some(x => x.full)) fact('Sold', 'only in full boxes');
      for (const x of list) for (const [l, v] of x.facts) if (l !== 'Edge') fact(l, v); if (m.rated.pool) fact('Its page rates it for', 'pools'); fact('Outdoors', m.rated.outside && `its page says: ${m.rated.outside}`);
    }
    const clay = m.body === 'ceramic' && m.rated.floors === 'unknown' && !m.rated.says, dense = m.series === 'Colosseum', floors = trim ? 'unknown' : clay ? 'no' : dense ? 'yes' : m.rated.floors;
    const made = m.body === 'stone' ? /Travertine/.test(m.series) ? 'Travertine' : 'Natural stone' : /^Heirloom/.test(m.series) ? 'Brick' : m.body === 'porcelain' ? 'Porcelain' : 'Ceramic', thing = m.kind === 'mosaic' ? 'mosaic on sheets' : 'tile', where = floors === 'yes' ? ' for floors and walls' : floors === 'no' ? ' for walls' : '';
    const notes = [/faux crackle/.test(m.finish) ? 'The catalog calls its finish faux crackle, without saying how shiny it is: the app draws it glossy.' : '', /diagonal/.test(m.what) ? 'On the sheet it runs at 45°: lay it turned by as much.' : '', m.what === 'framed' ? 'A raised frame runs round its face, which the app does not draw.' : ''];
    const p: Product = { id, maker: 'SpearTek', name, kind: m.kind, about: trim ? 'Bullnose, moldings and other edge pieces of this collection.' : [`${made} ${thing}${where}.`, m.look.about, ...notes].filter(Boolean).join(' '), body: trim ? '' : m.body, shape: m.shape, face: trim ? '' : m.face,
      wet: trim ? 'unknown' : m.rated.wet, floors, exterior: trim ? 'unknown' : m.rated.exterior, dcof: null, joint: null, coverage: [], facts, goesWith: [], proof: [], items };
    for (const [n, [says, some]] of [...Map.groupBy(list, x => `${x.page}|${x.says}`)].map(([, l]) => [l[0].says, l] as const).entries()) {
      const codes = some.filter(x => x.seen.includes(', from ')).map(x => `${x.color} (${x.seen.split(' and ').at(-1)})`).join(', ');
      p.proof.push({ source: BOOK, page: String(some[0].page), says: codes ? `${says}; ${codes}` : says, for: [...some.some(x => x.sku) ? ['sku' as const] : [], ...some[0].size ? ['size' as const] : [], ...some[0].pack.area ? ['pack' as const] : [], ...n === 0 ? ['facts' as const] : []] });
    }
    for (const x of p.proof) if (!x.for.length) x.for.push('facts');
    if (!trim && m.rated.says) p.proof.push({ source: site, page: '', says: m.rated.says, for: ['wet', 'floors', 'exterior', 'facts'] });
    if (!trim && clay) p.proof.push({ source: BOOK, page: '3', says: 'CERAMIC: … It is not as dense as porcelain; thus, it is not recommended for floors.', for: ['floors'] });
    if (!trim && dense) p.proof.push({ source: BOOK, page: '3', says: 'PORCELAIN: … It is much denser than ceramic, thus it is recommended for all interior applications and sometimes exterior applications.', for: ['floors'] });
    products.push(p); for (const [n, x] of list.entries()) if (x.tone) tones[colorKey(p, items[n])] ??= { color: x.tone.color, spread: x.tone.spread, picture: `catalog page ${x.page}`, read: f.read };
  }
  return { file: { kind: 'tile-catalog', sources, products }, left, tones };
}
