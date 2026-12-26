// Reads MSI's own product pages into the form of the catalog, the way daltile.ts does for Dal-Tile: no LLM, no pictures, nothing guessed, and the same pages always give the same file.
//
// A page is one color of a series, or one mosaic. Its list of sizes gives a real item number for each. It often lists tiles of its neighbors too, with other colors and patterns:
// what the page says about where a tile may go counts only for the tile the page is about, and a neighbor waits for its own page.
import { createHash } from 'node:crypto';
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';
import { colorSaid } from '../../src/core/looks.ts';
import { faceOf, sizeOf } from './daltile.ts';

export const MSI_MAP = 'https://www.msisurfaces.com/sitemap.xml';
/** Parts of the site that hold tile and mosaics. Slabs, vinyl, wood, pavers, copings, loose veneer stones and thresholds are not read. */
export const SECTIONS = /^(?:(?:porcelain|ceramic|glass)-(?!slabs|prefab|collection)[a-z0-9-]+|wood-look-tile|domino|subway-tile|geometric-mosaics|natural-stone-mosaics|encaustic-mosaics|decorative-blends|crystallized-glass-[a-z0-9-]+|inkjet-glass|1x1-[a-z0-9-]+|marble(?:-\d+x\d+(?:-[a-z]+)?)?|travertine|slate|limestone|sandstone|carrara-white|arabescato-carrara|bianco-dolomite|greecian-white|crema-marfil|calacatta-gold|emperador-dark|white-oak|tundra-gray|antique-white|whisper-white|bay-blue|dove-gray|morning-fog|artisan-taupe|montauk-[a-z]+|tuscany-[a-z]+|kenzzi|dymo|hyde-studio|brickstaks|pietra(?:-series)?|(?:mini-)?stacked-stone(?:-panels)?)$/;
/** Panels of stacked stone (ledger) have parts of their own. */
const STACKED = /^(?:mini-stacked-stone-panels|stacked-stone)$/;
const parts = (url: string) => new URL(url).pathname.split('/').filter(Boolean);
export const tilePages = (all: { url: string; changed: string }[]) => all.filter(x => { const p = parts(x.url); return p.length > 1 && SECTIONS.test(p[0]) && !x.url.includes('?'); }).sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', trade: '', reg: '', rsquo: '’', ndash: '–', eacute: 'é' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e.toLowerCase()] ?? all);

export type MsiRow = { /** "Tiles" or "Decorative Mosaics & Wall Tiles". */ group: string; size: string; name: string; sku: string; finish: string };
export type MsiPage = {
  url: string; title: string; /** The series, from the trail of links on top; empty where that only names a kind of tile. */ series: string;
  /** Color, material, variation and the like, as printed. */ specs: Record<string, string>;
  /** Its table of uses, "Flooring Residential" and so on: true for Yes, false for No. Rows without an answer are left out. */ uses: Record<string, boolean>;
  /** Where its text speaks of showers, a few words of it. */ shower: string; rows: MsiRow[];
};
const LABELS = ['Primary Color(s)', 'Material Type', 'PEI RATING', 'Style', 'Tile Type', 'Coefficient Of Friction', 'Shade Variations', 'Variations', 'RECTIFIED/NON-RECTIFIED', 'Chips Per Sheet', 'Collection', 'Size', 'Available Finishes', 'Grout Free', 'Country', 'Environmental', 'Additional Resources'];

/** One product page. Null when it is not laid out like one, which is counted by whoever asks; without rows for a page of a slab or of loose stones. */
export function readMsi(url: string, html: string): MsiPage | null {
  const p = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/g, '').split(/<[^>]*>/).map(s => decode(s).replace(/[®™]/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const specs = p.lastIndexOf('SPECS'), used = p.indexOf('Applications', specs), sizes = p.indexOf('SIZES', used), title = decode(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1].replace(/<[^>]*>/g, '') ?? '').replace(/[®™]/g, '').replace(/\s+/g, ' ').trim();
  if (specs < 0 || used < 0 || sizes < 0 || !title) return null;
  const out: MsiPage = { url, title, series: '', specs: {}, uses: {}, shower: '', rows: [] };
  const trail = [...html.matchAll(/"position":\s*(\d+),\s*"name":\s*"([^"]+)"/g)].map(m => decode(m[2]).replace(/TM$|[®™]/g, '').trim()); if (trail.length > 2 && !/\b(tile|mosaics?|backsplash|collections?|stone|marble|flooring|products|pieces|trim)\b/i.test(trail[1])) out.series = trail[1];
  for (let i = specs + 1; i < used; i++) if (LABELS.includes(p[i]) && !LABELS.includes(p[i + 1]) && p[i] !== 'Additional Resources') out.specs[p[i]] ??= p[i + 1];
  let about = '';
  for (let i = used + 1; i < sizes; i++) if (/:$/.test(p[i])) { const what = p[i].slice(0, -1), yes = p[i + 1]; if (yes === 'Yes' || yes === 'No') out.uses[/shower|vanity|climate|usage/i.test(what) ? what : `${about} ${what}`] = yes === 'Yes'; } else if (!/^(Yes|No)$/.test(p[i])) about = p[i].replace(/^OUTDOORS$/, 'Outdoors');
  const told = p.slice(p.lastIndexOf('SPECS', specs - 1) + 1, specs).join(' ');
  for (const s of told.split(/(?<=[.!])\s+/)) { const m = /(?:\S+\s+){0,5}\bshowers?\b(?:\s+(?:walls?|floors?|surrounds?|tiles?)\b)?/i.exec(s); if (m && !/\b(not|avoid|except|never)\b/i.test(s)) { out.shower = m[0].trim(); break; } }
  let group = '';
  for (let i = sizes + 1; i < p.length && !/^(SIMILAR STYLES|COORDINATING MATERIALS)$/.test(p[i]); i++) if (p[i] === 'ID#:') {
    const from = i - 2, before = p[from - 1]; if (!/^(Add to Cart|SIZES)$/.test(before) && p[from - 2] !== 'Finish:' && p[from - 2] !== 'Description:') group = before; else if (p[from - 2] === 'SIZES') group = before;
    out.rows.push({ group, size: p[from], name: p[i - 1], sku: p[i + 1], finish: p[i + 2] === 'Finish:' && !/^(Add to Cart|Description:|SIMILAR STYLES|Hardscape|Slabs|\d.*)$/.test(p[i + 3] ?? '') ? p[i + 3] ?? '' : '' });
  }
  return out;
}

const FINISH = /\b(matte|matt|glossy|gloss|polished|honed|tumbled|satin|frosted|mixed|brushed|splitface|h\/f|unfilled|r11|r10|lappato|textured)\b/gi, SIZES = /(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d*\.?\d+)["”]?\s*x\s*(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d*\.?\d+)["”]?(?:\s*x\s*[\d./]+\s*(?:mm|cm|in)?)?/gi;
const TRIM = /\b(bull ?nose|bn|pencil|mou?ldings?|mldg|chair ?rail|rail|quarter round|cove|jolly|liner|threshold|corner|somerset|crown|baseboard|tread)\b/i;
/** How pieces are arranged or shaped, by the words the trade uses. The first that fits counts. */
const KINDS_SAID: [RegExp, string, 'rectangle' | 'hexagon' | 'other'][] = [
  [/\belongated (octagon|hexagon)\b/i, 'elongated $1', 'other'], [/\boctagon\b/i, 'octagon', 'other'], [/\bpickett?\b/i, 'picket', 'other'], [/\bbasket ?weave\b/i, 'basketweave', 'other'], [/\bpenny ?rounds?\b/i, 'penny round', 'other'], [/\barabesque\b/i, 'arabesque', 'other'], [/\bchevron\b/i, 'chevron', 'other'], [/\bhexagon\b/i, 'hexagon', 'hexagon'],
  [/\bherringbone\b/i, 'herringbone', 'rectangle'], [/\binterlocking\b/i, 'interlocking', 'other'], [/\bstack(?:ed)?(?: pattern)?\b/i, 'stacked', 'rectangle'], [/\b(hive|petal|round|scallop|fish ?scale|fan|diamond|rhomboid|trapezoid|star|leaf|triangle|cube|framework|pattern|linear|linea|hatch\w*|pebbles?|french|versailles|magic|blend|checkered|dotty|crosshatch)\b/i, '$1', 'other'],
];
const DESIGN = /\b(inverted bevel(?:ed)?|bevel(?:ed)?|flut(?:ed|o)|wavy|wave|ribb(?:ed|o)|chex|stripe|3d|multi ?dimensional|scraped|undulated|handcrafted)\b/i;
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), words = (s: string) => slug(s).split('-').filter(Boolean), title = (s: string) => s.toLowerCase().replace(/(^|[\s/-])([a-zà-ü])/g, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\bIi\b/g, 'II');
/** Without what is said elsewhere: size, finish, and words every tile has. */
const bare = (s: string) => s.replace(SIZES, ' ').replace(/\b\d+\s*(?:mm|cm)\b|\b\d+(?:\.\d+)?\s*(?:-?inch|["”])/gi, ' ').replace(FINISH, ' ').replace(/\b(mosaics?|tiles?|subway|porcelain|ceramic|glazed|rectified|pressed|wall|floor|sheets?|single|mesh|mounted|in|rec|nr)\b/gi, ' ').replace(/[()#",]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s-]+|[\s-]+$/g, '');
/** Every word of the page's own name stands in the row, cut short or not: "TUS IVORY" is "Tuscany Ivory". */
const about = (name: string, row: string) => { const have = words(row); return words(bare(name)).every(w => have.some(h => h.length > 1 && (w.startsWith(h) || h.startsWith(w)))); };
/** "1\" x 2\" x 8MM" is 1 x 2: the third figure is its thickness. */
const flat = (s: string) => s.replace(/["”]/g, '').replace(/\s+/g, '').replace(/^([^x]+x[^x]+)x\d+mm$/i, '$1');
const said = (s: string) => s.replace(/["”]/g, '').replace(/(\d)\s*x\s*(?=[\d.])/gi, '$1 x ').trim();

function bodyOf(page: MsiPage): Product['body'] | null {
  const m = page.specs['Material Type'] ?? '';
  // A blend is named after the part that asks the most care: metal stays out of wet places, stone wants sealing.
  if (/metal|aluminum|steel/i.test(m)) return 'metal'; if (/marble|travertine|stone|slate|limestone|quartzite|basalt|granite|dolomite|onyx|sandstone/i.test(m) && !/porcelain|ceramic/i.test(m)) return 'stone'; if (/glass/i.test(m)) return 'glass'; if (/porcelain/i.test(m)) return 'porcelain'; if (/ceramic/i.test(m)) return 'ceramic'; if (m) return null;
  const [section, second] = parts(page.url); return /^porcelain-/.test(section) || second === 'porcelain' ? 'porcelain' : /^ceramic/.test(section) ? 'ceramic' : null;
}
type Made = { row: MsiRow; page: MsiPage; read: string; own: boolean; finish: string; series: string; color: string; design: string; what: string; shape: 'rectangle' | 'hexagon' | 'other'; kind: 'tile' | 'mosaic' | 'tile-trim'; body: Product['body']; size: [string, string] | null; thickness: string | null };

/** "Dual Finish - Glossy,Glossy" is glossy. Where the list leaves it out, the name of the row often says it, or the page of the tile, when it names one finish only. */
const finishOf = (row: MsiRow, page: MsiPage | null) => [...new Set((row.finish.replace(/^Dual Finish\s*-\s*/i, '').replace(/^(misc\.?|mics\.?|n\/a)$/i, '') || [...row.name.matchAll(FINISH)].map(m => m[0]).join(',') || (/^(glossy|matte|polished|honed|tumbled|satin|frosted)$/i.exec(page?.specs['Available Finishes'] ?? '')?.[0] ?? '')).toLowerCase().split(/\s*,\s*/).filter(Boolean))].join(' and ').replace('h/f', 'honed');
function make(row: MsiRow, page: MsiPage, read: string, body: Product['body'], own: boolean): Made {
  const section = parts(page.url)[0], last = parts(page.url).at(-1)!, trim = TRIM.test(row.name), kind = trim ? undefined : KINDS_SAID.find(([r]) => r.test(row.name)), printed = own && /^encaustic$/i.test(page.specs.Style ?? '') ? 'encaustic' : '', design = [DESIGN.exec(row.name)?.[1].toLowerCase(), printed].filter(Boolean).join(' ');
  let what = kind ? kind[0].exec(row.name)![0].toLowerCase().replace(/^basket ?weave$/, 'basketweave').replace(/^penny ?rounds?$/, 'penny round').replace(/^pickett$/, 'picket').replace(/^stack(ed)?( pattern)?$/, 'stacked') : '', size = sizeOf(flat(row.size));
  const across = !size && kind?.[2] === 'hexagon' ? /(\d+(?:\.\d+)?)\s*(?:-?inch|["”])?\s*hexagon/i.exec(`${row.name} ${row.size}`)?.[1] : null; if (across) size = [`${across} in`, `${across} in`];
  // Where the page is one color of a series, its address spells the color out; the list shortens it.
  const spelled = own && row.group === 'Tiles' && !/\d/.test(last), stem = (s: string) => title(bare((kind ? s.replace(kind[0], ' ') : s).replace(DESIGN, ' ').replace(new RegExp(TRIM, 'gi'), ' ').replace(/\b(pattern|blend|pol|hon|hex|penny ?rounds?|staggered)\b|\bin a(?: mesh)?$/gi, ' ')).replace(/\s+in a$|\s+a$|(?:\s+and)?\s+big$/i, ''));
  let color = spelled ? stem(last.replaceAll('-', ' ')) : stem(row.name), series = title(page.series || (!/^mosaic/i.test(page.specs.Collection ?? 'mosaic') ? page.specs.Collection : ''));
  if (!series || !words(series).every(w => words(row.name).some(h => w.startsWith(h) || h.startsWith(w)))) series = spelled && !page.series ? title(section.replace(/-/g, ' ')) : spelled ? series : '';
  const rest = title(color.replace(new RegExp(`^${series.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '').trim()); if (series && rest) color = /^(with|and|w\/)\b/i.test(rest) ? `${series} ${rest.toLowerCase()}` : rest; if (!series) series = color;
  const thick = /x\s*(0?\.\d+)\b/i.exec(/\d\s*x\s*\d+\s*x\s*0?\.\d+/i.exec(row.name)?.[0].replace(/^\d+\s*x\s*\d+/i, '') ?? '')?.[1], metric = /\b(\d+)\s*mm\b/i.exec(row.name)?.[1];
  const small = size ? Math.max(...size.map(s => s.split(' ').slice(0, -1).reduce((t, x) => { const [a, b] = x.split('/'); return t + (b ? +a / +b : +a); }, 0))) : 0, sheet = !trim && (own && +(page.specs['Chips Per Sheet'] ?? 1) > 1 || /mosaic/i.test(row.name) || !!kind && !(kind[2] !== 'other' && small >= 6 && kind[1] !== 'herringbone' && kind[1] !== 'stacked') && !(kind[1] === 'picket' && small >= 6) || !size && /^Decorative/.test(row.group) || small > 0 && small <= 2);
  if (sheet && !what) what = size ? '' : 'pattern';
  return { row, page, read, own, finish: finishOf(row, own && !trim ? page : null), series: series || page.title, color: color || series || page.title, design, what, shape: kind ? kind[2] === 'rectangle' && !size ? 'other' : kind[2] : size ? 'rectangle' : 'other', kind: trim ? 'tile-trim' : sheet ? 'mosaic' : 'tile', body, size, thickness: thick ? `${thick.replace(/^\./, '0.')} in` : metric && +metric < 40 ? `${metric} mm` : null };
}
/** "12 x 24"; one figure for a shape that is as wide as it is high and whose size stands in its name only. */
const label = (m: Made) => sizeOf(flat(m.row.size)) ? said(flat(m.row.size)) : m.size ? m.size[0] : said(m.row.size).replace(/^(Pattern|Misc|Mics)\.?$/i, 'pattern');
/** The answers of its table of uses in our words. */
const USES: [string, RegExp][] = [['floors at home', /^Flooring Residential$/], ['floors with light commercial traffic', /^Flooring Commercial( Light)?$/], ['floors with heavy commercial traffic', /^Flooring Commercial Heavy$/], ['walls', /^Wall Residential$/], ['shower walls', /^Shower Walls?$/i], ['shower floors', /^Shower Floors?$/i], ['countertops', /^Countertops Residential$/], ['outdoors', /^(Outdoors Residential|Exterior Usage)$/], ['places that freeze', /^Freezing Climate$/]];

/** What MSI says of every mosaic with metal in it, on a page of its own. */
const NOTICE: Source = { id: 'msi-disclaimer', title: 'MSI, website copyright and disclaimer', url: 'https://www.msisurfaces.com/copyright-disclaimer.aspx', by: 'maker', dated: '', read: '2026-12-25' };

export function msiCatalog(all: { page: MsiPage; read: string }[], left: string[] = [], had: (sku: string) => boolean = () => false): CatalogFile {
  const taken = new Map<string, Made>(), sorted = all.filter(x => !STACKED.test(parts(x.page.url)[0])).toSorted((a, b) => a.page.url < b.page.url ? -1 : a.page.url > b.page.url ? 1 : 0), plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const tiles = (p: MsiPage) => p.rows.filter(r => /^(Tiles|Decorative Mosaics)/.test(r.group) && r.sku);
  for (const { page, read } of sorted) {
    const rows = tiles(page), body = bodyOf(page); if (!rows.length) { left.push(`${page.title}: no tile in its list of sizes`); continue; } if (!body) { left.push(page.specs['Material Type'] ? `${page.title}: the catalog has no kind for its material, ${page.specs['Material Type'].toLowerCase()}` : `${page.title}: the page does not say what it is made of`); continue; }
    const name = parts(page.url).at(-1)!.replaceAll('-', ' '), at = rows.filter(r => about(name, r.name) && (!/\d+x\d+/i.test(name) || plain(r.size) === plain(/[\d.]+x[\d.]+/i.exec(name)![0]) || plain(r.name).includes(plain(name)))), mine = new Set(rows.length === 1 ? rows : at);
    // On a page of one mosaic, a line whose finish, bevel or shape the page does not name is a neighbor.
    for (const r of rows) if (mine.has(r) && !taken.has(plain(r.sku))) taken.set(plain(r.sku), make(r, page, read, body, true));
  }
  // What another file of the catalog knows more about, such as the content of a box, is not listed twice.
  for (const [k, m] of taken) if (had(m.row.sku)) taken.delete(k);
  // What has no page of its own is a real item all the same; where it may go is then not known.
  for (const { page, read } of sorted) for (const r of tiles(page)) { const body = bodyOf(page); if (!body || taken.has(plain(r.sku)) || had(r.sku)) continue; const m = make(r, page, read, body, false); if (/marble|travertine|glass|porcelain|ceramic|limestone|slate/i.test(r.name) && !new RegExp(body === 'stone' ? 'marble|travertine|limestone|slate' : body, 'i').test(r.name)) { left.push(`${r.name}: made of something else than the page it is listed on, and has no page of its own`); continue; } taken.set(plain(r.sku), m); }

  // Pages of mosaics and wall tile do not name their series. A first word that is no color and stands before several colors is one: “Renzo Denim”, “Renzo Dove”, “Renzo Jade”.
  const full = (m: Made) => m.color.includes(m.series) ? m.color : `${m.series} ${m.color}`, first = Map.groupBy(new Set([...taken.values()].map(full)), n => n.split(' ')[0]), series = new Set([...first].filter(([w, names]) => names.length > 2 && !colorSaid(w) && names.every(n => n.includes(' '))).map(([w]) => w));
  for (const m of taken.values()) { const [w, ...rest] = full(m).split(' '); if (series.has(w) && (m.color.includes(m.series) || m.series === w)) { m.series = w; m.color = rest.join(' '); } }
  // "Carrara White" stands alone on one page and as "White" of the collection "Carrara" on the next.
  const split = new Map([...taken.values()].filter(m => m.series !== m.color).map(m => [`${m.series} ${m.color}`, m])); for (const m of taken.values()) { const like = m.series === m.color && split.get(m.color); if (like) { m.series = like.series; m.color = like.color; } }

  const uses = (m: Made) => m.own && m.kind !== 'tile-trim' ? USES.flatMap(([says, r]) => { const k = Object.keys(m.page.uses).find(k => r.test(k)); return k === undefined ? [] : [{ says, yes: m.page.uses[k] }]; }) : [], yes = (m: Made, r: RegExp): 'yes' | 'no' | 'unknown' => { const u = uses(m).filter(u => r.test(u.says)); return !u.length ? 'unknown' : u.some(u => u.yes) ? 'yes' : 'no'; };
  const shade = (m: Made) => m.own ? m.page.specs['Shade Variations'] ?? m.page.specs.Variations ?? '' : '', edge = (m: Made) => m.own ? m.page.specs['RECTIFIED/NON-RECTIFIED'] ?? '' : '', dcof = (m: Made) => m.own && m.kind === 'tile' ? /^DCOF\s*(?:>|≥|>=)\s*0?(\.\d+)$/.exec(m.page.specs['Coefficient Of Friction'] ?? '')?.[1] ?? '' : '', shower = (m: Made) => m.own && m.kind !== 'tile-trim' && m.body !== 'metal' ? m.page.shower : '';
  const groups = Map.groupBy(taken.values(), m => [m.series, m.kind, m.finish, m.design, m.what, m.kind === 'mosaic' ? m.size?.join('x') : '', m.shape, m.body, uses(m).map(u => `${u.says}${u.yes}`).join(), !!shower(m), /shower floors?\b/i.test(shower(m)), shade(m), edge(m), dcof(m)].join('|'));
  const named = [...groups.values()].map(list => { const m = list[0], size = m.kind === 'mosaic' && m.size ? label(m) : ''; return { list, name: [m.series, [m.design, m.finish].filter(Boolean).join(' '), m.kind === 'tile-trim' ? 'trim' : m.kind === 'mosaic' ? `${m.what ? `${m.what} ` : ''}mosaic${size && `, ${size}`}` : m.what].filter(Boolean).join(', ') }; });
  type Named = typeof named[number];
  for (const more of [(g: Named) => [...new Set(g.list.map(m => label(m)))].sort().join(' and '), (g: Named) => [...new Set(g.list.map(m => m.color))].sort().slice(0, 3).join(' and '), (g: Named) => g.list[0].body, (g: Named) => uses(g.list[0]).filter(u => u.yes).map(u => u.says).join(' and ').replace(/^./, c => `for ${c}`) || 'uses not stated', (g: Named) => g.list[0].row.sku])
    for (const same of Map.groupBy(named, g => slug(g.name)).values()) if (same.length > 1) { const add = same.map(more); if (new Set(add).size > 1) same.forEach((g, n) => { if (add[n]) g.name = `${g.name}, ${add[n]}`; }); }
  const sources = new Map<string, Source>(), ids = new Set<string>(), products: Product[] = [], cut = (s: string) => s.length <= 80 ? s : `${s.slice(0, 71).replace(/-$/, '')}-${createHash('sha1').update(s).digest('hex').slice(0, 8)}`;
  const idOf = (s: string) => { const id = cut(`msi-${slug(s)}`); if (ids.has(id)) throw new Error(`Two products would get the id ${id}`); ids.add(id); return id; };
  const sourceOf = (m: Made) => { const id = cut(`msi-page-${slug(parts(m.page.url).join(' '))}`); if (!sources.has(id)) sources.set(id, { id, title: `MSI ${m.page.title}, product page`, url: m.page.url, by: 'maker', dated: '', read: m.read }); return id; };
  for (const { list, name } of named) {
    const m = list[0], src = sourceOf(m), sheet = m.kind === 'mosaic', u = uses(m), floors = yes(m, /^floors/), exterior = yes(m, /^outdoors/), wall = yes(m, /^shower walls/), pan = yes(m, /^shower floors/), text = shower(m), wet = m.body === 'metal' && sheet ? 'no' as const : wall === 'yes' || pan === 'yes' || text && wall !== 'no' ? 'yes' as const : 'unknown' as const, onPan = pan !== 'unknown' ? pan : /shower floors?\b/i.test(text) ? 'yes' as const : null;
    const facts = [...u.length ? [{ label: 'Its maker lists it for', value: u.filter(x => x.yes).map(x => x.says).join(', ') || 'none of the uses on its page' }] : [], ...m.own && m.page.specs['Primary Color(s)'] && new Set(list.map(x => x.page.specs['Primary Color(s)'])).size === 1 ? [{ label: 'Main color', value: m.page.specs['Primary Color(s)'].replace(/-(Cool|Warm)/g, ' ($1)').replace(/\((.)/g, (_, c: string) => `(${c.toLowerCase()}`) }] : [], ...shade(m) ? [{ label: 'Shade variation', value: shade(m) }] : [], ...edge(m) ? [{ label: 'Edge', value: edge(m) }] : [], ...m.own && m.page.specs['PEI RATING'] && new Set(list.map(x => x.page.specs['PEI RATING'])).size === 1 ? [{ label: 'PEI rating', value: m.page.specs['PEI RATING'] }] : [], ...dcof(m) ? [{ label: 'DCOF', value: `more than 0${dcof(m)}` }] : []];
    const items = list.map((x): Item => ({ sku: x.row.sku, seen: `${x.row.name}, ID#: ${x.row.sku}`, name: `${x.color}, ${label(x)}${sheet ? ' mosaic' : ''}${m.kind === 'tile-trim' ? `, ${TRIM.exec(x.row.name)![0].toLowerCase().replace(/^bn$|^bull ?nose$/, 'bullnose')}` : ''}`, color: null, size: x.size, thickness: x.thickness, pack: { kind: m.kind === 'tile-trim' ? 'piece' : sheet ? 'sheet' : 'box', pieces: null, area: null, litres: null, kg: null } }));
    const table = Object.entries(m.page.uses).map(([k, v]) => `${k}: ${v ? 'Yes' : 'No'}`).join('; '), proof: Product['proof'] = [{ source: src, page: '', says: `${m.row.size} ${m.row.name} ID#: ${m.row.sku}${m.row.finish && ` Finish: ${m.row.finish}`}`, for: ['sku', ...items.some(i => i.size) ? ['size' as const] : [], ...items.some(i => i.thickness) ? ['thickness' as const] : []] }];
    if (u.length) proof.push({ source: src, page: '', says: table, for: ['floors', 'exterior', 'facts', ...wall !== 'unknown' || pan !== 'unknown' ? ['wet' as const] : []] }); else if (facts.length) proof.push({ source: src, page: '', says: facts[0].value, for: ['facts'] });
    if (wet === 'no') { sources.set(NOTICE.id, NOTICE); proof.push({ source: NOTICE.id, page: '', says: 'Mosaic with metal are not recommended for use around heavy water areas including tubs, shower surrounds, pools, spas', for: ['wet'] }); }
    if (text && wet === 'yes') proof.push({ source: src, page: '', says: text, for: ['wet', ...onPan ? ['facts' as const] : []] }); if (dcof(m)) proof.push({ source: src, page: '', says: m.page.specs['Coefficient Of Friction'], for: ['dcof'] });
    const material = { porcelain: 'Porcelain', ceramic: 'Ceramic', glass: 'Glass', stone: 'Stone', metal: 'Metal', cement: 'Cement', '': '' }[m.body], look = !sheet && m.own && /^(wood|marble|stone|concrete|brick|terrazzo|slate|travertine|fabric)$/i.test(m.page.specs.Style ?? '') ? ` ${title(m.page.specs.Style)} look.` : '';
    products.push({ id: idOf(name), maker: 'MSI', name, kind: m.kind, about: m.kind === 'tile-trim' ? 'Bullnose, moldings and other edge pieces in the look of this series.' : `${material}${(m.body === 'stone' || /blend/i.test(m.page.specs['Material Type'] ?? '')) && m.page.specs['Material Type'] ? ` (${m.page.specs['Material Type'].toLowerCase()})` : ''} ${sheet ? 'mosaic on sheets' : 'tile'}${floors === 'yes' ? ' for floors and walls' : u.some(x => x.says === 'walls' && x.yes) ? ' for walls' : ''}.${look}`,
      body: m.kind === 'tile-trim' ? '' : m.body, shape: m.kind === 'tile-trim' ? '' : m.shape, face: m.kind === 'tile-trim' ? '' : faceOf(m.finish || (m.body === 'glass' ? 'glass' : ''), m.design), wet: m.kind === 'tile-trim' ? 'unknown' : wet, floors, exterior, dcof: dcof(m) ? +dcof(m) : null, joint: null, coverage: [], facts, goesWith: [], proof, items, ...onPan ? { showerFloor: onPan } : {} });
  }
  const seen = new Set(products.flatMap(p => p.items.map(i => plain(i.sku!)))), stacked = stackedStone(all.filter(x => STACKED.test(parts(x.page.url)[0])), left, sku => seen.has(plain(sku)) || had(sku), idOf);
  return { kind: 'tile-catalog', sources: [...sources.values(), ...stacked.sources], products: [...products, ...stacked.products] };
}

/** A row is a corner piece when its number says so, "…618COR": its name can be as short as "PANEL 9X18". The number without its length is the same for the panel and its corner. */
const corner = (sku: string) => /\dCOR/.test(sku), stemOf = (sku: string) => sku.replace(/(\d)(?:24|18|6)(?:COR)?(?=[A-Z-]|$)/, '$1');
/** What the address of a page says besides the name of the stone. */
const HOW = /\b(3d|honed|wave|multi|finish|splitface|sandblasted|xlp)\b/g;
/** Panels of stacked stone, one product for each page, and the corner piece as a product of its own beside it: it is bought by the piece and not laid as tile. Its id is that of the panel with
 *  "-corner", which the buying list relies on (cornersOf in core/takeoff.ts). Its size stays as printed: "6x12x6" gives a height and two legs, "6x18" the height and both legs together. */
function stackedStone(all: { page: MsiPage; read: string }[], left: string[], had: (sku: string) => boolean, idOf: (s: string) => string): Pick<CatalogFile, 'sources' | 'products'> {
  const sources: Source[] = [], products: Product[] = [], taken = new Set<string>();
  for (const { page, read } of all.toSorted((a, b) => a.page.url < b.page.url ? -1 : 1)) {
    const [section, last] = parts(page.url), rows = page.rows.filter(r => r.sku && !had(r.sku) && !taken.has(r.sku)), panels = rows.filter(r => !corner(r.sku) && sizeOf(flat(r.size))), material = page.specs['Material Type'] ?? '';
    if (bodyOf(page) !== 'stone') { left.push(`${page.title}: the page does not say which stone it is`); continue; }
    if (!panels.length) { left.push(`${page.title}: ${rows.length ? 'only a corner piece and no panel' : 'nothing'} in its list of sizes`); continue; }
    const address = last.replaceAll('-', ' '), printed = (page.specs['Available Finishes'] ?? '').toLowerCase().split(/\s*,\s*/).filter(f => f && !/^misc|^multi finish$/.test(f)), named = [...address.matchAll(HOW)].map(m => m[0]).join(' ').replace('splitface', 'split face').replace('xlp', 'XLP');
    const finish = named || (printed.includes('split face') || panels.some(r => /split ?fac/i.test(r.name)) ? 'split face' : printed.join(' and ')), face = faceOf(/multi/.test(finish) ? printed.join(' and ') : finish, '');
    const stone = title(address.replace(HOW, ' ').replace(/\b(panel|mini|xl)\b/g, ' ').replace(/\s+/g, ' ').trim()), sort = /^mini/.test(section) ? 'mini' : /^9/.test(panels[0].size) ? 'XL' : '', name = [stone, `${finish} stacked stone`.trim(), sort].filter(Boolean).join(', ');
    const src = `msi-page-${slug(`${section} ${last}`)}`, id = idOf(name), floor = Object.entries(page.uses).filter(([k]) => /^Flooring/.test(k)).map(([, v]) => v), floors = !floor.length || new Set(floor).size > 1 ? 'unknown' as const : floor[0] ? 'yes' as const : 'no' as const;
    sources.push({ id: src, title: `MSI ${page.title}, product page`, url: page.url, by: 'maker', dated: '', read });
    const spec = ([['Primary Color(s)', 'Main color'], ['Variations', 'Shade variation'], ['Shade Variations', 'Shade variation'], ['Grout Free', 'Grout free']] as const).flatMap(([on, label]) => page.specs[on] ? [{ on, label, value: page.specs[on].replace(/-(Cool|Warm|Light|Dark)$/, (_, w: string) => ` (${w.toLowerCase()})`) }] : []);
    const corners = rows.filter(r => corner(r.sku) && panels.some(p => stemOf(p.sku) === stemOf(r.sku))), item = (r: MsiRow, name: string, size: Item['size'], kind: 'box' | 'piece'): Item => ({ sku: r.sku, seen: `${r.name}, ID#: ${r.sku}`, name, color: null, size, thickness: null, pack: { kind, pieces: null, area: null, litres: null, kg: null } }), from = (r: MsiRow) => `${r.size} ${r.name} ID#: ${r.sku}`;
    for (const r of rows) { taken.add(r.sku); if (!panels.includes(r) && !corners.includes(r)) left.push(`${r.name} (${r.sku}): it is not clear which panel it goes with`); }
    const wet = page.shower ? 'yes' as const : 'unknown' as const;
    products.push({ id, maker: 'MSI', name, kind: 'tile', about: `Ledger panels of natural stone (${material.toLowerCase()}) for walls and fireplaces, set tight, stone on stone.${corners.length ? '' : ' Its page lists no corner piece.'}`, body: 'stone', shape: 'rectangle', face, wet, floors, exterior: 'unknown', dcof: null, joint: null, coverage: [],
      facts: spec.map(({ label, value }) => ({ label, value })), goesWith: corners.map(r => ({ what: `its corner piece ${r.sku}`, must: false, why: 'For outside corners, one in every row' })),
      proof: [{ source: src, page: '', says: from(panels[0]), for: ['sku', 'size'] }, ...spec.length ? [{ source: src, page: '', says: spec.map(x => `${x.on}: ${page.specs[x.on]}`).join('; '), for: ['facts' as const] }] : [], ...floors !== 'unknown' ? [{ source: src, page: '', says: Object.entries(page.uses).map(([k, v]) => `${k}: ${v ? 'Yes' : 'No'}`).join('; '), for: ['floors' as const] }] : [], ...page.shower ? [{ source: src, page: '', says: page.shower, for: ['wet' as const] }] : []],
      items: panels.map(r => item(r, `${stone}, ${said(flat(r.size.toLowerCase()))} panel`, sizeOf(flat(r.size)), 'box')) });
    if (corners.length) products.push({ id: `${id}-corner`, maker: 'MSI', name: `${stone} corner piece, ${name.split(', ').slice(1).join(', ')}`, kind: 'profile-part', about: 'Corner of the same stacked stone, in one piece, for outside corners: one in every row. The next one is turned round, so that its long and short legs take turns.', body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [],
      facts: corners.map(r => ({ label: `Size on its page`, value: r.size })), goesWith: panels.map(r => ({ what: `the panels ${r.sku}`, must: false, why: '' })), proof: [{ source: src, page: '', says: from(corners[0]), for: ['sku', 'facts'] }], items: corners.map(r => item(r, said(r.size), null, 'piece')) });
  }
  return { sources, products };
}
