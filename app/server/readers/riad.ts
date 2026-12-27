// Reads Riad Tile's own product pages into the form of the catalog, the way msi.ts does for MSI: no LLM, no pictures, no prices, nothing of its descriptions, nothing guessed, and the same pages always give the same file.
//
// A page is one color in one size, with its item number, its measures, what is in a box, and a list of the places it may go. Riad sells under its own name what others make: the brand on the page goes along as a fact.
// What the app could not draw is left out with the reason, and so are sets of two tiles that each have a page of their own.
import { createHash } from 'node:crypto';
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';
import { colorSaid } from '../../src/core/looks.ts';
import { layingOf, whyNotLaid } from '../../src/core/sheeted.ts';
import { faceOf } from './daltile.ts';

export const RIAD_MAP = 'https://riadtile.com/sitemap.xml';
/** All of its products: what is no tile says so in its name. */
export const riadPages = (all: { url: string; changed: string }[]) => all.filter(x => /^https:\/\/riadtile\.com\/products\/[^/?#]+$/.test(x.url)).sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);

export type RiadPage = { url: string; title: string; sku: string; /** Who makes it, as "New Wave - Zellige"; a plain "Marble" where it names nobody. */ brand: string; /** The lines under "Specifications", as printed. */ specs: string[]; /** The places and uses it lists, as printed. */ uses: string[] };

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', rsquo: '’', ndash: '–', Prime: '″', prime: '′' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? all), clean = (s: string) => decode(s).replace(/[″”“]/g, '"').replace(/\s+/g, ' ').trim();
/** Everything its lists of uses can say. A word that is not here ends the list: a text of theirs follows it. */
const USES = ['Interior Walls', 'Interior Floors', 'Sink Backsplash', 'Shower', 'Shower Walls', 'Shower Floors', 'Steam Shower', 'Fountain', 'Pool', 'Light Traffic', 'Heavy Residential Traffic', 'Heavy Commercial Traffic', 'Exteriors', 'Exterior Walls', 'Exterior Floors', 'Frost Resistant', 'Fireplaces', 'Stove Backsplash', 'Heat Resistant', 'Radiant Heating Compatible', 'UV Resistant'];
/** What a product says of steam has its place in the table of core/steam.ts, with a person's reading behind each entry; tile is not in it yet. So this use is kept with the page (known/) and not said in the catalog. */
const STEAM = 'Steam Shower';
/** The lines that state a fact. Prices and advertising are not among them. */
const FACT = /^(?:sq\.? ?ft\.? per|pieces per|sheets per|linear ft\.? per|breeze block per|length|width|thickness|finish|hexagon|comes in|sold per|each )/i;

/** One product page. Null when it is not laid out like one. */
export function readRiad(url: string, html: string): RiadPage | null {
  let product: { name?: unknown; sku?: unknown; brand?: { name?: unknown } } | null = null;
  for (const [, text] of html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) try { const j = JSON.parse(text); if (j['@type'] === 'Product') product ??= j; } catch { /* not ours to mend */ }
  if (typeof product?.name !== 'string' || typeof product.sku !== 'string' || !product.sku) return null;
  const p = html.replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1>/g, '').split(/<[^>]*>/).map(clean).filter(Boolean), from = p.indexOf('Specifications'), listed = p.indexOf('Recommended Applications', from); if (from < 0) return null;
  const specs: string[] = [], uses: string[] = [];
  for (let i = from + 1; i < p.length && !/^(?:Installation|Recommended|You Might)/.test(p[i]); i++) if (FACT.test(p[i]) && p[i].length < 90) specs.push(p[i]);
  if (listed > 0) for (let i = listed + 1; USES.includes(p[i]); i++) uses.push(p[i]);
  return { url, title: clean(product.name), sku: product.sku.trim(), brand: typeof product.brand?.name === 'string' ? clean(product.brand.name) : '', specs, uses };
}

const NUMBER = String.raw`(?:\d+[ -]\d+\/\d+|\d+\/\d+|\d*\.?\d+)`, slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const value = (s: string) => s.split(/[ -]/).reduce((t, x) => { const [a, b] = x.split('/'); return t + (b ? +a / +b : +a); }, 0), inch = (s: string) => `${s.replace('-', ' ').replace(/^\./, '0.')} in`, pair = (a: string, b: string): [string, string] => value(a) >= value(b) ? [inch(a), inch(b)] : [inch(b), inch(a)], inches = (s: string) => value(s.replace(/ in$/, ''));
/** What the catalog has no kind for, by the words of the name. */
const NOT_TILE: [RegExp, string][] = [[/\bbreeze ?block\b/i, 'a hollow block for screens, which the catalog has no kind for'], [/\bslab\b/i, 'a slab'], [/\bsealer\b|\bcleaner\b|\bgrout\b/i, 'not tile'], [/\bwood\b|\bplank\b/i, 'a floor of wood'], [/\bsample\b|\bgift\b/i, 'not sold for laying']];
const MADE_OF: [RegExp, Product['body'], string][] = [[/zellige/i, 'ceramic', 'Zellige'], [/terracotta (?:&|and) marble/i, 'ceramic', 'Terracotta'] /* octagons of terracotta with dots of marble */, [/terrazzo/i, 'cement', 'Terrazzo'], [/cement/i, 'cement', 'Cement'], [/slate/i, 'stone', 'Slate'], [/travertine/i, 'stone', 'Travertine'], [/limestone/i, 'stone', 'Limestone'], [/marble/i, 'stone', 'Marble'], [/ceramic/i, 'ceramic', 'Ceramic'], [/terracotta/i, 'ceramic', 'Terracotta']];
const FINISHES = /^(?:honed|polished|tumbled|hammered|matte|gloss|glossy|glazed|unglazed|natural cleft|gauged|chiseled|metallic|fluted)$/i;
const SHAPES: [RegExp, string, Product['shape'], boolean?][] = [
  [/\bstar (?:&|and) cross\b/i, 'star and cross', 'other', true], [/\boctagon (?:&|and) dot\b/i, 'octagon and dot', 'other', true], [/\boctagon\b/i, 'octagon', 'other'], [/\bhex(?:agon)?\b/i, 'hexagon', 'hexagon'], [/\bpenny round\b/i, 'penny round', 'other', true], [/\bherringbone\b/i, 'herringbone', 'rectangle', true], [/\bstacked\b/i, 'stacked', 'rectangle', true], [/\bsticks\b/i, 'sticks', 'rectangle', true],
  [/\bpicket\b/i, 'picket', 'other'], [/\btrapezoid\b/i, 'trapezoid', 'other'], [/\btriangle\b/i, 'triangle', 'other'], [/\bfish ?scale\b/i, 'fish scale', 'other'], [/\bdiamond\b/i, 'diamond', 'other'], [/\bsquoval\b/i, 'squoval', 'other'], [/\boval\b/i, 'oval', 'other'], [/\bcabochon\b.*\bpencil\b/i, 'cabochon and pencil', 'other'], [/\bfluted\b/i, 'fluted', 'other'], [/\bcross\b(?=.*mosaic)/i, 'cross', 'other'], [/\blosange\b|\barc biscotti\b/i, 'shaped', 'other'], [/\bthin bejmat\b/i, 'thin bejmat', 'rectangle'],
];
/** The words of a name that are its color, where the pattern has a name of its own: “Dandelion Terracotta”. */
const HUES = /^(?:black|white|blue|green|grey|gray|pink|putty|terracotta|bone|red|yellow|orange|brown|beige|umber|indigo|dark|light|jaipur|&|and|,)$/i;

type Made = { page: RiadPage; read: string; series: string; color: string; main: string; words: string; what: string; shape: 'rectangle' | 'hexagon' | 'other'; kind: 'tile' | 'mosaic' | 'tile-trim'; body: Product['body']; stuff: string; finish: string; brand: string; size: [string, string] | null; thickness: string | null; pack: Item['pack']; notes: { label: string; value: string }[]; byArea: boolean; /** Not on sheets, though it is laid as a set of two shapes. */ loose: boolean };
const line = (p: RiadPage, r: RegExp): string => { const s = p.specs.find(s => r.test(s)); return s ? s.slice(s.indexOf(':') + 1).trim().replace(/"$/, x => /\d"$/.test(s) ? x : '') : ''; };
const number = (s: string): string => new RegExp(`^(${NUMBER})`).exec(s)?.[1] ?? '';

function make(page: RiadPage, read: string): Made | string {
  const whole = page.title, no = NOT_TILE.find(([r]) => r.test(whole)); if (no) return no[1];
  const made = MADE_OF.find(([r]) => r.test(whole)) ?? MADE_OF.find(([r]) => r.test(page.brand)); if (!made) return 'its page does not say what it is made of';
  if (/\bcheckerboard\b/i.test(whole) && (made[1] === 'stone' || made[2] === 'Zellige')) return /\bmosaic\b/i.test(whole) ? `a sheet of two ${made[1] === 'stone' ? 'stones' : 'colors'} in a checkerboard, which is not one tile to the app` : 'a set of two stones in a checkerboard. Lay the two as a checkerboard yourself: each has a page of its own';
  const [, body, stuff] = made, [head, ...tail] = whole.split(/\s*\|\s*/), after = tail.join(' '), known = (s: string) => s.replace(/"$/, '').split(/\s*(?:&|,|\band\b)\s*/i).filter(Boolean), printed = line(page, /^finish:/i), told = printed && known(printed).every(w => FINISHES.test(w)) ? known(printed) : after && known(after).every(w => FINISHES.test(w)) ? known(after) : /\bglazed\b/i.test(head) ? ['Glazed'] : /\bmetallic\b/i.test(head) ? ['Metallic'] : [];
  const chiseled = /\bchiseled\b/i.test(head), finish = [...told.map(w => w.toLowerCase().replace('glossy', 'gloss')), ...chiseled ? ['chiseled'] : []].join(' and '), brand = / - /.test(page.brand) ? page.brand.split(' - ')[0] : '';
  // Decorated tile: what is no plain series. Its pattern is the maker's own, so the app draws one of ours of the same kind ("deco" says so to core/looks.ts).
  const bloem = /\bbloem\b/i.test(head), relief = /\bdimensional relief\b/i.test(head), plainCeramic = /\b(?:flat|formed)\b/i.test(head), sized = new RegExp(`${NUMBER}\\s*x\\s*${NUMBER}`, 'i').test(head), deco = bloem || stuff === 'Ceramic' && !plainCeramic || stuff === 'Cement' && !sized, trim = /\bpencil trim\b|\btrim\b/i.test(head);
  const shaped = trim || deco ? undefined : SHAPES.find(([r]) => r.test(head)); let what = shaped?.[1] ?? '', shape: Made['shape'] = (shaped?.[2] || 'rectangle') as Made['shape'], byArea = false;
  const kind: Made['kind'] = trim ? 'tile-trim' : shaped?.[3] || /\bmosaic\b/i.test(head) ? 'mosaic' : 'tile';

  // Its size: length and width of its own lines. On sheets those can be the sheet, and a hexagon is measured from flat to flat, so there the name goes first.
  const long = number(line(page, /^length:/i)), wide = number(line(page, /^width:/i)), named = new RegExp(`(${NUMBER})\\s*x\\s*(${NUMBER})(?!\\d)`, 'i').exec(head), one = new RegExp(`(${NUMBER})"\\s*(?:hex|penny)|hexagon (${NUMBER})"`, 'i').exec(head), notes: Made['notes'] = [], bundle = page.specs.some(s => /per bundle/i.test(s)), octagon = number(line(page, /^length\/width octagon:/i));
  let size: Made['size'] = null;
  if (octagon) { size = [inch(octagon), inch(octagon)]; if (named && value(named[1]) !== value(octagon)) notes.push({ label: 'Size in its name', value: `${named[1]} x ${named[2]} in` }); } else if (one) size = [inch(one[1] ?? one[2]), inch(one[1] ?? one[2])]; else if (long && wide && !(kind === 'mosaic' && named)) size = pair(long, wide); else if (named) size = pair(named[1], named[2]);
  if (named && long && wide && kind === 'tile' && !one) { const a = pair(named[1], named[2]), b = pair(long, wide); if (a.some((x, i) => Math.abs(inches(x) - inches(b[i])) > 0.26)) return `its name says ${named[0]} and its page ${long} x ${wide}: it is not clear which is right`; }
  if (kind === 'mosaic' && what === 'hexagon' && long && one && inches(size![0]) >= 7) return 'its sheet is one large hexagon of small pieces, whose arrangement its page does not give';
  if (one && long && wide && value(long) !== value(wide)) notes.push({ label: 'Length and width on its page', value: `${long} x ${wide} in` });

  // What a box holds. Where its area and its pieces cannot both be right, neither is taken, and the page's words are kept for the buyer to ask about.
  const area = number(line(page, /^sq\.? ?ft\.? per (?:box|bundle)/i)) || number(line(page, /^sq\.? ?ft\.? per tile/i)), single = page.specs.some(s => /^sold per tile/i.test(s)), pieces = number(line(page, /^pieces per box/i)), sheets = number(line(page, /^sheets per box/i));
  // Stars with their crosses and bundles of octagons with their dots come loose, all in one pack. The number of pieces counts both shapes.
  const loose = what === 'star and cross' || bundle && what === 'octagon and dot', both = loose && number(line(page, /^pieces per (?:box|bundle)/i)); if (both) notes.push({ label: `Pieces in a ${bundle ? 'bundle' : 'box'}`, value: `${both}, both shapes together` });
  if (stuff === 'Terracotta' && /\bmarble\b/i.test(head)) notes.push({ label: 'Dots', value: 'marble' });
  const face = size ? inches(size[0]) * inches(size[1]) : 0, each = pieces && area ? +area * 144 / +pieces : 0, hexArea = size ? inches(size[1]) ** 2 * Math.sqrt(3) / 2 : 0;
  if (kind === 'tile' && shape === 'rectangle' && deco && size && size[0] !== size[1] && each && Math.abs(each / face - 1) > 0.15 && Math.abs(each / hexArea - 1) < 0.08) { shape = 'hexagon'; what = 'hexagon'; byArea = true; notes.push({ label: 'Length and width on its page', value: `${long} x ${wide} in` }); size = [size[1], size[1]]; }
  const should = shape === 'hexagon' ? hexArea : face, wrong = kind === 'tile' && shape !== 'other' && each > 0 && Math.abs(each / should - 1) > 0.2; if (wrong) notes.push({ label: 'In a box, on its page', value: `${area} sq ft and ${pieces} pieces, which do not go with its size: ask before you order` });
  const pack: Item['pack'] = trim ? { kind: 'box', pieces: +pieces || null, area: null, litres: null, kg: null } : { kind: single ? 'piece' : 'box', pieces: single ? 1 : wrong || kind === 'mosaic' && !sheets ? null : +(kind === 'mosaic' ? sheets : pieces) || null, area: area && !wrong ? `${area.replace(/^\./, '0.')} sqft` : null, litres: null, kg: null };
  const thick = line(page, /^thickness:/i), range = [...thick.replace(/\(.*\)/, '').matchAll(new RegExp(`(${NUMBER})"`, 'g'))].map(m => m[1]); if (range.length > 1) notes.push({ label: 'Thickness', value: `${range.map(inch).join(' to ')}, from piece to piece` });
  // Of a range the thickest counts: trim and leveling have to go with it.
  const thickness = range.length ? inch(range.toSorted((a, b) => value(b) - value(a))[0]) : null;

  // The name without what is said elsewhere is its color; of a decorated tile, the name of the pattern and its colors.
  let rest = head.replace(/\bterracotta (?:&|and) marble\b/i, ' ').replace(new RegExp(`${NUMBER}\\s*x\\s*${NUMBER}(?:\\s*x\\s*${NUMBER})?`, 'gi'), ' ').replace(new RegExp(`${NUMBER}"`, 'g'), ' ').replace(/\b(?:tiles?|mosaic|hand[- ]painted|artisan|dimensional relief|thin bejmat|chiseled|solid|unglazed|moroccan|brazilian|bloem|metallic|formed|flat)\b/gi, ' ');
  if (shaped) rest = rest.replace(shaped[0], ' '); if (trim) rest = rest.replace(/\b(?:round|pencil|trim)\b/gi, ' ');
  if (stuff !== 'Terracotta') rest = rest.replace(new RegExp(`\\b${stuff}\\b`, 'gi'), ' '); rest = rest.replace(/\b(?:marble|limestone|venezia|vanderbilt)\b/gi, ' ').replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim();
  const say = (s: string) => s.replace(/\s*(?:,\s*(?:&|and)?|&)\s*/g, ' and ').replace(/\s+/g, ' ').trim(); let series = '', color = say(rest), main = '', words = finish;
  if (deco) {
    const list = [...rest.replace(/,/g, ' ,').split(' '), ...after && !finish ? after.split(' ') : []].filter(Boolean); let a = 0, z = list.length; while (z > 1 && HUES.test(list[z - 1])) z--; if (z === list.length) while (a < z - 1 && HUES.test(list[a])) a++;
    const pattern = list.slice(a, z).join(' '), hues = say([...list.slice(0, a), ...list.slice(z)].join(' ')).replace(/^and | and$/g, '');
    series = [pattern, hues].filter(Boolean).join(' '); color = pattern === '50/50' ? '50/50 half and half' : say(pattern); main = colorSaid(hues) ? hues : ''; words = [finish, relief ? 'raised relief deco' : /hand[- ]painted/i.test(head) ? 'hand-painted deco' : 'deco', ...bloem ? ['zellige'] : []].filter(Boolean).join(' ');
  } else if (stuff === 'Zellige') { series = brand || 'Moroccan'; words = `${finish} zellige`.trim(); }
  else if (stuff === 'Terrazzo') series = `${/venezia/i.test(head) ? 'Venezia ' : /vanderbilt/i.test(head) ? 'Vanderbilt ' : ''}Terrazzo`;
  else if (stuff === 'Cement') series = 'Solid Cement'; else if (stuff === 'Ceramic') series = /\bformed\b/i.test(head) ? 'Formed Ceramic' : 'Flat Ceramic'; else if (stuff === 'Terracotta') { series = 'Terracotta'; color = color || 'Terracotta'; }
  else if (stuff === 'Slate') series = 'Brazilian Slate'; else if (/\bmoroccan\b/i.test(head)) series = `Moroccan ${stuff}`; else series = color;
  if (!color && /\bmetallic\b/i.test(head)) color = 'Metallic';
  if (!color) return 'its name does not say its color'; if (what === 'octagon and dot') { const two = rest.split(/\s*&\s*/).filter(Boolean); if (stuff === 'Terracotta') color = `${/terracotta/i.test(two[0]) ? two[0] : `${two[0]} Terracotta`}/${two[1] ?? two[0]}`; else if (two.length === 2) color = two.join('/'); }
  return { page, read, series, color, main, words, what, shape, kind, body, stuff, finish: relief ? 'textured' : finish, brand, size, thickness, pack, notes, byArea, loose };
}

/** "4 x 12", or "2 in" for a shape as wide as it is high. */
const label = (m: Made): string => { if (!m.size) return ''; const [b, a] = m.size.map(s => s.replace(/ in$/, '')); return a === b && m.shape !== 'rectangle' ? `${a} in` : `${a} x ${b}`; };
/** Glaze that is not called matte shines; of anything whose page names no finish, "matte" only says how it is drawn. */
const shine = (m: Made): Product['face'] => m.finish === 'glazed' || m.finish === 'metallic' ? 'gloss' : /tumbled|hammered/.test(m.finish) && !/honed/.test(m.finish) ? 'matte' : faceOf(m.finish.replace('unglazed', 'matte'), '');

export function riadCatalog(all: { page: RiadPage; read: string }[], left: string[] = []): CatalogFile {
  const rows: Made[] = [], seen = new Set<string>();
  for (const { page, read } of all.toSorted((a, b) => a.page.url < b.page.url ? -1 : a.page.url > b.page.url ? 1 : 0)) {
    const m = make(page, read); if (typeof m === 'string') { left.push(`${page.title}: ${m}`); continue; }
    if (seen.has(slug(page.sku))) { left.push(`${page.title}: its number ${page.sku} stands on another page too`); continue; } seen.add(slug(page.sku)); rows.push(m);
  }
  const groups = Map.groupBy(rows, m => [m.series, m.words, m.what, m.kind, m.kind === 'mosaic' ? m.size?.join('x') : '', m.shape, m.body, m.stuff, m.brand, m.main, m.byArea, m.page.uses.join()].join('|')), named = [...groups.values()].map(list => { const m = list[0], size = m.kind === 'mosaic' ? label(m) : ''; return { list, name: [m.series, m.words, m.kind === 'tile-trim' ? 'pencil trim' : m.kind === 'mosaic' ? `${[m.what, m.loose ? '' : 'mosaic'].filter(Boolean).join(' ')}${size && `, ${size}`}` : m.what].filter(Boolean).join(', ') }; });
  for (const more of [(g: typeof named[number]) => g.list[0].stuff.toLowerCase(), (g: typeof named[number]) => g.list[0].page.uses.includes('Interior Floors') ? 'for floors and walls' : 'for walls', (g: typeof named[number]) => [...new Set(g.list.map(label))].sort().join(' and '), (g: typeof named[number]) => g.list[0].page.sku]) for (const same of Map.groupBy(named, g => slug(g.name)).values()) if (same.length > 1) { const add = same.map(more); if (new Set(add).size > 1) same.forEach((g, n) => { g.name = `${g.name}, ${add[n]}`; }); }
  const sources: Source[] = [], products: Product[] = [], cut = (s: string) => s.length <= 80 ? s : `${s.slice(0, 71).replace(/-$/, '')}-${createHash('sha1').update(s).digest('hex').slice(0, 8)}`;
  for (const { list, name } of named) {
    const m = list[0], uses = m.page.uses.filter(u => u !== STEAM), has = (...w: string[]) => w.some(x => uses.includes(x)), wet = has('Shower', 'Shower Walls') ? 'yes' as const : 'unknown' as const, floors = has('Interior Floors') ? 'yes' as const : 'unknown' as const;
    // Outdoor walls alone do not make a tile for terraces: the list itself is kept as a fact.
    const exterior = has('Exteriors') || has('Exterior Walls') && has('Exterior Floors') ? 'yes' as const : 'unknown' as const, pan = has('Shower Floors'), trim = m.kind === 'tile-trim', sheet = m.kind === 'mosaic';
    const own = list.map(x => ({ x, item: { sku: x.page.sku, seen: `${x.page.title}, sku ${x.page.sku}`, name: `${x.color}${label(x) && `, ${label(x)}`}${sheet && !x.loose ? ' mosaic' : trim ? ', pencil' : ''}`, color: null, size: x.size, thickness: x.thickness, pack: x.pack } satisfies Item }));
    const about = trim ? 'Pencil molding of the same stone, for edges.' : `${m.stuff === 'Zellige' ? 'Hand-cut zellige' : m.body === 'stone' ? `Stone (${m.stuff.toLowerCase()})` : m.stuff} ${sheet && !m.loose ? 'mosaic on sheets' : 'tile'}${floors === 'yes' ? ' for floors and walls' : has('Interior Walls') ? ' for walls' : ''}.${m.loose ? m.what === 'star and cross' ? ' Stars and crosses come loose, in one box.' : ' Octagons and dots come together in one bundle.' : ''}${m.byArea ? ' A hexagon by its measures and by what a box holds; its page does not use the word.' : ''}${/\bdeco\b/.test(m.words) ? ' It has a pattern of its maker’s own.' : ''}${m.finish || trim ? '' : ' Its page names no finish: it is drawn matte.'}`;
    const p: Product = { id: cut(`riad-${slug(name)}`), maker: 'Riad Tile', name, kind: m.kind, about, body: trim ? '' : m.body, shape: trim ? '' : m.shape, face: trim ? '' : shine(m), wet: trim ? 'unknown' : wet, floors: trim ? 'unknown' : floors, exterior: trim ? 'unknown' : exterior, dcof: null, joint: null, coverage: [], facts: [], goesWith: [], proof: [], items: [], ...pan && !trim ? { showerFloor: 'yes' as const } : {} };
    const good = own.filter(({ x, item }) => { if (trim || !(m.shape === 'other' ? !layingOf(p, item) : !item.size)) return true; left.push(`${x.page.title}: ${!item.size ? 'its page gives no size for one piece' : whyNotLaid(p, item).replace(/^It(s?) /, (_, s: string) => `it${s} `)}`); return false; }); if (!good.length) continue;
    p.items = good.map(g => g.item); const notes = new Map<string, string[]>(); for (const { x } of good) for (const n of x.notes) notes.set(`${n.label}|${n.value}`, [...notes.get(`${n.label}|${n.value}`) ?? [], n.label.startsWith('Pieces') ? x.color : label(x)]);
    p.facts = [...uses.length ? [{ label: 'Its page lists it for', value: uses.map(u => u.toLowerCase().replace(/^uv/, 'UV')).join(', ') }] : [], ...m.main ? [{ label: 'Main color', value: m.main }] : [], ...m.brand ? [{ label: 'Brand on its page', value: m.brand }] : [], ...[...notes].map(([k, sizes]) => { const [what, says] = k.split('|'), some = new Set(sizes); return { label: what, value: sizes.length === good.length ? says : `${says} (${[...some].join(', ')})` }; })];
    // One source for the product, as with Daltile: nineteen addresses under one find would bury it. Every item keeps the title of its own page, and lines that say the same are kept once.
    const id = cut(`riad-page-${slug(decodeURIComponent(new URL(good[0].x.page.url).pathname.split('/').at(-1)!))}`), lines = [...new Set(good.map(({ x }) => x.page.specs.join('; ')).filter(Boolean))];
    sources.push({ id, title: good.length > 1 ? `Riad Tile ${name}, a product page for each color and size, this one first` : `Riad Tile ${good[0].x.page.title}, product page`, url: good[0].x.page.url, by: 'seller', dated: '', read: good.reduce((d, { x }) => x.read < d ? x.read : d, good[0].x.read) });
    p.proof.push({ source: id, page: '', says: `${good[0].item.seen}${m.brand && `, brand ${m.page.brand}`}`, for: ['sku', 'size', 'facts'] }, ...lines.map(says => ({ source: id, page: '', says, for: ['size' as const, 'thickness' as const, 'pack' as const, 'facts' as const] })));
    if (uses.length) p.proof.push({ source: id, page: '', says: uses.join(', '), for: [...trim ? [] : ['wet' as const, 'floors' as const, 'exterior' as const], 'facts'] });
    products.push(p);
  }
  return { kind: 'tile-catalog', sources, products };
}
