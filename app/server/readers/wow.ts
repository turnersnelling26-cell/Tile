// Reads WOW Design's own collection pages into the form of the catalog, the way riad.ts does for Riad Tile: no LLM, no prices, nothing of its descriptions, nothing guessed, and the same pages always give the same file.
//
// A page is one collection: its versions (plain, ribbed, square ...), each color with its item number, size and finish, and a table of where each body may go, with slip and wear. Sizes are WOW's centimetres: 5 x 15 cm is what its US name "2 x 6" really measures.
// What the names leave open (which piece is a capsule, which has ribs) stands in `VERSIONS` below, by a person's or an LLM's look at one picture of each version on 2026-12-28. Nothing else is taken from pictures here.
import { createHash } from 'node:crypto';
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';

export const WOW_MAP = 'https://www.wowdesigneu.com/collection-sitemap.xml';
/** Its collections in English; robots.txt closes the Spanish ones. */
export const wowPages = (all: { url: string; changed: string }[]) => all.filter(x => /^https:\/\/www\.wowdesigneu\.com\/collection\/[^/?#]+\/$/.test(x.url)).sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);

type Tile = { /** The version, as printed over the color. */ version: string; color: string; size: string; finish: string; /** Empty where it prints none. */ code: string };
type Uses = { body: string; /** Where it may go, with the condition printed there. */ places: { where: string; yes: boolean; note: string }[]; slip: string[]; wear: string[] };
export type WowPage = { url: string; name: string; /** "Porcelain Body", "White Body", as its head says. */ bodies: string[]; /** When it comes to the USA, where the page says so. */ usa: string; sections: { title: string; sub: string; tiles: Tile[] }[]; uses: Uses[] };

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? all);
const clean = (s = '') => decode(s.replace(/<[^>]*>/g, ' ')).replace(/[″”“]/g, '"').replace(/×/g, 'x').replace(/–/g, '-').replace(/\s+/g, ' ').trim();
/** Decimal commas as points: "12,5x25 cm". A comma between words stays. */
const points = (s: string) => s.replace(/(\d),(?=\d)/g, '$1.');

/** One collection page. Null when it is not laid out like one. */
export function readWow(url: string, html: string): WowPage | null {
  const start = html.search(/<h1\b/), cards = html.indexOf('class="type-tiles-list"', start); if (start < 0 || cards < 0) return null;
  const head = clean(html.slice(start, cards)), name = clean(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]).replace(/\s*COLLECTION$/, ''), told = /\bPRODUCT ((?:(?:PORCELAIN|WHITE) BODY ?|STONEWARE ?)+)/.exec(head)?.[1] ?? '';
  const page: WowPage = { url, name, bodies: told.match(/PORCELAIN BODY|WHITE BODY|STONEWARE/g) ?? [], usa: /((?:Terre Neuve )?Available in the USA\W+(?:in )?(?:[A-Z][a-z]+ )?20\d\d)/.exec(head)?.[1] ?? '', sections: [], uses: [] };
  for (const m of html.matchAll(/<p class="sec-title">([\s\S]*?)<\/p>|<p class="sec-subtitle">([\s\S]*?)<\/p>|<div class="entry-title">([\s\S]*?)<\/div>\s*(?:<div class="entry-size">([\s\S]*?)<\/div>\s*)?(?:<div class="entry-cat">([\s\S]*?)<\/div>\s*)?(?:<div class="entry-code">([\s\S]*?)<\/div>)?/g)) {
    if (m[1] !== undefined) { page.sections.push({ title: clean(m[1]), sub: clean(m[2]), tiles: [] }); continue; }
    const at = page.sections.at(-1); if (!at) continue;
    if (m[2] !== undefined) { at.sub = clean(m[2]); continue; }
    const [version, ...color] = m[3].split(/<br\s*\/?>/); if (m[4] === undefined) continue;
    at.tiles.push({ version: clean(version), color: clean(color.join(' ')), size: points(clean(m[4])), finish: clean(m[5]), code: /^\d{4,7}\b/.exec(clean(m[6]))?.[0] ?? '' });
  }
  for (const table of html.split('<div class="uses-table').slice(1)) {
    const [top, rest = ''] = table.split('row-second'), below = rest.split('class="pie"')[0], places: Uses['places'] = [];
    for (const [, where, cell] of top.matchAll(/uses-th3">([\s\S]*?)<\/div>([\s\S]*?)(?=uses-th3|$)/g)) if (/icon-(?:no)?punto/.test(cell)) places.push({ where: clean(where), yes: /icon-punto/.test(cell), note: clean(/<p>([\s\S]*?)<\/p>/.exec(cell)?.[1]) });
    const lines = (s = '') => [...s.matchAll(/uses-sflex">([\s\S]*?)<\/div>/g)].map(m => points(clean(m[1]))).filter(Boolean), [slip, wear] = below.split(/uses-th4">\s*PEI/);
    page.uses.push({ body: clean(/uses-th2">([\s\S]*?)<\/div>/.exec(top)?.[1]), places, slip: lines(slip), wear: lines(wear) });
  }
  return page.sections.some(s => s.tiles.length) ? page : null;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), slug = (s: string) => plain(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ACROSS = 'Its ribs run the short way of the tile. The app draws ribs the long way: lay it turned when you judge a picture.', SCORED = 'One tile whose face is scored into small squares or bars, to be filled with grout like joints. The app draws it without the scoring.';
type Version = { leave?: string; shape?: Product['shape']; what?: string; words?: string; about?: string };
const RELIEF = 'It has a raised pattern of its maker’s own.', PRINT = 'It has a pattern of its maker’s own.';
/** What the versions are, by collection and version ("casablanca/CB Comb"). The first that fits decides. */
const VERSIONS: [RegExp, Version][] = [
  [/^(?:reef|icon)\//, { leave: 'a hollow block or beam for screens, which the catalog has no kind for' }], [/^(?:aquarelle|casablanca|grace|cross-cut)\/.* O$/, { leave: 'a capsule with round ends, a shape the app cannot lay yet' }], [/^pure\/.*Nexo/, { leave: 'a tapered piece whose narrow end its page does not give' }],
  [/^trencadis\/Gaudi/, { leave: 'an irregular star of broken pieces that reach into each other' }], [/^60\/Trapezium/, { leave: 'a trapezoid whose short side its page does not give' }], [/^60\/Chevron/, { leave: 'sold as left and right pieces with ends at 60°, where the app would order one tile and assume 45°' }],
  [/Crayon/, { shape: 'other', what: 'picket' }], [/Hexa(?:gon)?\b/, { shape: 'hexagon', what: 'hexagon' }],
  [/^(?:colour-notes\/CN|potters\/Potters|faces\/) ?Bars|^sweet-bars\/|^twin-peaks\/TP|^micare\/.*Canale/, { words: 'ribbed', about: ACROSS }],
  [/^3d-bars\/|^raster\/(?:Grid|Lines)|Pixel$/, { about: SCORED }], [/^trencadis\/Guell/, { about: 'One tile whose face is scored like broken pieces, to be filled with grout. The app draws it without the scoring.' }],
  [/^casablanca\/.*Comb/, { words: 'ribbed', about: 'Its ridges show the bare clay, and the color lies only in the grooves: from afar it is far more beige than its color name says. The app draws it in that mixed tone.' }],
  [/^stripes\/Stripes Transition/, { words: 'ribbed', about: 'Its ribs run out into a flat face, to go between Stripes and Liso.' }], [/^stripes\/Stripes$|Belt$|\bComb$|^london-calling\/LC Bars|^twister\/Er$|^nouvelle\/.*Vague/, { words: 'ribbed' }],
  [/^faces\/(?:Valley|Hill|Coast|Dune)/, { words: 'wave' }], [/^alchemist\/.*Bevel|^micare\/.*Rim/, { words: 'bevel' }],
  [/^enso\/Wabi|^twister\/Twist/, { words: 'raised relief arcs deco', about: RELIEF }], [/^yoko\/Origami/, { words: 'raised relief prism deco', about: RELIEF }], [/^(?:glow|casbah)\/.*Decor|^nagare\/Suji/, { words: 'raised relief deco', about: RELIEF }],
  [/^terre\/Terre Neuve Half/, { words: 'diagonal deco', about: 'Half clay, half glossy glaze, parted from corner to corner.' }], [/^terre\/Terre Neuve Mix/, { words: 'triangles deco', about: PRINT }], [/^aqua\/.*Decor/, { words: 'botanical deco', about: PRINT }], [/^bejmat\/Decor/, { words: 'star deco', about: PRINT }],
  [/^enso\/Kintsugi/, { words: 'deco', about: 'It has a fine line of gold like a mended crack, by its maker’s own design.' }], [/Decor|Antique|Cosmic|^tesserae\/|Pattern Mix/, { words: 'deco', about: PRINT }], [/^gea\/.*Carved/, { words: 'textured' }],
];
/** What a collection's own text says it is like. */
const LIKE: [RegExp, string][] = [[/^(?:casablanca|potters|bejmat|crafted\/Handmade)/, 'handcrafted look'], [/^crafted\/Brick/, 'brick look'], [/^(?:gea|vestige)/, 'marble look'], [/^(?:cross-cut|halo|sukabumi|love-affairs\/Petra)/, 'stone look'], [/^love-affairs\/(?:Contempo|Timber)/, 'wood look'], [/^roots/, 'cotto look'], [/^drops/, 'terrazzo'], [/^micare/, 'speckled']];
const METALLIC = /^(?:fez\/.*(?:Copper|Steel)|london-calling\/.*(?:Silver|Golden)|pottery\/.*Gold)$/;
/** Collections that come in several sizes of one look, told apart by a letter. In others (Raster's Lines S and M) the letter is another pattern. */
const BY_LETTER = /^(?:roots|abbey-stone|cross-cut|halo|aqua|solid)$/;
/** "VALLEY" as "Valley"; its short names (CB, TP, 3DB) stay. */
const said = (s: string) => plain(s).split(' ').map(w => /^[A-Z]{3,}$/.test(w) && !/^X+[SL]$/.test(w) ? w[0] + w.slice(1).toLowerCase() : w).join(' ');

type Made = { page: WowPage; read: string; key: string; series: string; version: string; color: string; seen: string; sku: string | null; kind: 'tile' | 'tile-trim'; how: Version; words: string; body: 'porcelain' | 'ceramic'; size: [string, string]; label: string; note: string; r11: boolean; uses: Uses | null; wet: Product['wet']; floors: Product['floors']; exterior: Product['exterior']; cautions: string[]; dcof: number | null };

/** "Except Gold", "Only Linen", "Biscuit - Tan only": whether this color is among those that may go there. */
function allows(note: string, color: string): boolean {
  const has = (list: string) => list.replace(/\bfinish(?:es)?\b|[()]/g, '').split(/,|&|\band\b| - /).map(s => s.trim().toLowerCase()).filter(Boolean).some(s => color.toLowerCase() === s || color.toLowerCase().startsWith(`${s} `)), first = note.split(/\.| - Suitable/)[0];
  const not = /^\(*Except (.+)/i.exec(first), only = /^\(*Only (?!with\b)(.+)/i.exec(first) ?? /^\(*(.+?) only\b/i.exec(first); return not ? !has(not[1]) : only ? has(only[1]) : true;
}
/** What a product says of steam has its place in core/steam.ts, with a person's reading behind it (see riad.ts): “Showers & Steam S.” stays with the page in known/. */
const named = (where: string) => where.replace(/^Showers.*/, 'Showers');
/** The value that stands for the whole collection, or for the matte ones. Glossy tile gets none: the pages themselves call it slippery when wet. Values for single colors stay in the words. */
function slipOf(lines: string[], glossy: boolean): number | null {
  if (glossy) return null; const all = lines.flatMap(s => { const m = /^(?:DCOF )?>\s*(0\.\d+)\s*(?:DE?COF)?\s*(?:\(?matte?\)?)?$/i.exec(s); return m ? [+m[1]] : []; }); return all.length === 1 ? all[0] : null;
}
const SIZE = /(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i;

function make(page: WowPage, read: string, section: WowPage['sections'][number], t: Tile): Made | string {
  const at = page.url.split('/').at(-2)!, trim = /\bedge\b/i.test(`${t.version} ${section.title}`), series = said(page.name.toLowerCase() === 'fez' ? 'Fez' : page.name);
  if (/^custom/i.test(t.version)) return 'made to order in a color of your own, without a number';
  const letter = BY_LETTER.test(at) ? /\s(?:XXL|XL|XS|L|M|S)$/ : /(?!)/, printed = said(t.version), version = printed.replace(letter, '').replace(/(?:^| )Square$/, '') || series, how = VERSIONS.find(([r]) => r.test(`${at}/${version}`))?.[1] ?? {};
  if (how.leave) return how.leave;
  const cm = SIZE.exec(t.size), inch = SIZE.exec(t.size.slice((cm?.index ?? 0) + (cm?.[0].length ?? 0)).replace(/"/g, '')); if (!cm || !inch) return 'its size could not be read';
  const [a, b] = [+cm[1], +cm[2]].sort((x, y) => y - x), hex = how.shape === 'hexagon', words = `${section.title} ${section.sub}`, head = page.bodies.length === 1 ? page.bodies[0] : '', of = /porcelain body/i.test(words) ? 'PORCELAIN BODY' : /white body/i.test(words) ? 'WHITE BODY' : head; if (!of) return 'its page does not say which body it is made of';
  if (!trim && !t.code) return 'its page gives no number'; if (!trim && !t.color) return 'its page names no color';
  const uses = page.uses.find(u => u.body.toLowerCase() === of.toLowerCase()) ?? null, place = (where: string) => uses?.places.find(p => p.where.startsWith(where)), may = (where: string): Product['wet'] => { const p = place(where); return !p ? 'unknown' : p.yes && allows(p.note, t.color) ? 'yes' : 'no'; };
  // "Selected outdoor floor applications" is no yes for terraces.
  const outWall = may('Outdoor Wall'), outFloor = may('Outdoor Floor'), exterior = outWall === 'yes' && outFloor === 'yes' && !/selected outdoor/i.test(place('Outdoor Floor')!.note) ? 'yes' as const : outWall === 'no' && outFloor === 'no' ? 'no' as const : 'unknown' as const;
  const gloss = /gloss/i.test(t.finish), matte = /matt/i.test(t.finish), metallic = METALLIC.test(`${at}/${t.color}`), finish = [metallic ? 'metallic' : '', gloss ? 'gloss' : '', matte ? 'matte' : ''].filter(Boolean).join(' and ');
  const like = LIKE.find(([r]) => r.test(at) || r.test(`${at}/${version}`))?.[1], full = slug(version).includes(slug(series)) ? version : `${series} ${version}`;
  return { page, read, key: at, series, version: full, color: t.color || 'All colours', seen: clean([series, t.version, t.color, t.code].join(' ')), sku: t.code || null, kind: trim ? 'tile-trim' : 'tile', how, words: [finish, like, how.words].filter(Boolean).join(', '), body: of === 'PORCELAIN BODY' ? 'porcelain' : 'ceramic',
    size: hex ? [`${b} cm`, `${b} cm`] : [`${a} cm`, `${b} cm`], label: [+inch[1], +inch[2]].sort((x, y) => x - y).join(' x '), note: hex ? `${b} x ${a} cm, measured flat to flat and point to point` : '', r11: /R11/.test(t.finish), uses, wet: may('Showers'), floors: may('Indoor Floor'), exterior,
    cautions: [...new Set((uses?.places ?? []).filter(p => p.yes && p.note).map(p => `${named(p.where)}: ${p.note}`))], dcof: slipOf(uses?.slip ?? [], gloss) };
}

export function wowCatalog(all: { page: WowPage; read: string }[], left: string[] = []): CatalogFile {
  const rows: Made[] = [], seen = new Map<string, string>();
  // A page also shows tile of another collection beside its own (Abbey Stone shows Roots): that belongs where it has its name from.
  const collections = all.map(x => slug(x.page.name)).filter(n => n.length > 3), guest = (x: { page: WowPage; t: Tile }) => collections.some(n => slug(x.t.version).startsWith(n) && !slug(x.page.name).startsWith(n));
  for (const { page, read, s, t } of all.toSorted((a, b) => a.page.url < b.page.url ? -1 : a.page.url > b.page.url ? 1 : 0).flatMap(({ page, read }) => page.sections.flatMap(s => s.tiles.map(t => ({ page, read, s, t })))).sort((a, b) => Number(guest(a)) - Number(guest(b)))) {
    const m = make(page, read, s, t), name = clean(`${page.name} ${t.version} ${t.color} ${t.code}`); if (typeof m === 'string') { left.push(`${name}: ${m}`); continue; }
    if (m.sku) { const other = seen.get(m.sku); if (other) { left.push(`${name}: its number stands at ${other} too`); continue; } seen.set(m.sku, m.seen); } rows.push(m);
  }
  const sources: Source[] = [], products: Product[] = [], ids = new Set<string>(), cut = (s: string) => s.length <= 80 ? s : `${s.slice(0, 71).replace(/-$/, '')}-${createHash('sha1').update(s).digest('hex').slice(0, 8)}`;
  // Trim of a collection is one product: its page gives a size and "all colours", mostly without a number.
  const groups = [...Map.groupBy(rows, m => m.kind === 'tile-trim' ? `${m.key}|trim` : [m.key, m.version, m.words, m.body, m.wet, m.floors, m.exterior, m.dcof, m.r11].join('|')).values()], floorsSay = (m: Made) => m.floors === 'yes' ? 'for floors and walls' : 'for walls';
  const names = groups.map(list => { const m = list[0]; return m.kind === 'tile-trim' ? `${m.series} edge pieces` : [m.version, m.words, m.how.what].filter(Boolean).join(', '); });
  for (const n of new Set(names)) { const same = names.flatMap((x, i) => x === n ? [i] : []); if (same.length < 2) continue; for (const i of same) names[i] = `${n}, ${floorsSay(groups[i][0])}`; if (new Set(same.map(i => names[i])).size < same.length) for (const i of same) names[i] = `${names[i]}, ${groups[i][0].body}`; }
  for (const [n, list] of groups.entries()) {
    const m = list[0], trim = m.kind === 'tile-trim', name = names[n], source = `wow-${slug(m.key)}`, id = cut(`wow-${slug(name)}`); if (ids.has(id)) throw new Error(`two products are called ${name}`); ids.add(id);
    if (!sources.some(s => s.id === source)) sources.push({ id: source, title: `WOW ${m.page.name}, collection page`, url: m.page.url, by: 'maker', dated: '', read: m.read });
    const items: Item[] = list.map(x => ({ sku: x.sku, seen: x.sku ? x.seen : '', name: `${x.color}, ${x.label}`, color: null, size: x.size, thickness: null, pack: { kind: trim ? 'piece' : 'box', pieces: trim ? 1 : null, area: null, litres: null, kg: null } }));
    const facts: Product['facts'] = [], fact = (label: string, value: string) => { if (value) facts.push({ label, value }); }, notes = [...new Set(list.map(x => x.note).filter(Boolean))];
    fact('Collection', m.page.name); fact('Body on its page', m.body === 'porcelain' ? 'porcelain body' : 'white body'); fact('In the USA', /^Terre Neuve/.test(m.page.usa) && !/Neuve/.test(m.version) ? '' : m.page.usa);
    if (!trim) {
      if (m.r11) fact('Slip class', 'R11'); if (m.uses) { const listed = m.uses.places.filter(p => p.yes).map(p => named(p.where).toLowerCase()); fact('Its page lists the collection for', listed.join(', ')); }
      for (const c of m.cautions) fact('Condition on its page', c); fact('Slip (DCOF) on its page', m.uses?.slip.join('; ') ?? ''); fact('Wear (PEI) by color', m.uses?.wear.join('; ') ?? ''); notes.forEach(v => fact('Length and width on its page', v));
    }
    const used = !trim && !!m.uses, p: Product = { id, maker: 'WOW', name, kind: m.kind, about: trim ? 'Thin rounded or square pieces that finish the edge of a wall in the colors of the collection. Most have no number on its page: order them by collection, color and size.' : [`${m.body === 'porcelain' ? 'Porcelain' : 'Ceramic'} tile ${floorsSay(m)}.`, m.how.about].filter(Boolean).join(' '),
      body: trim ? '' : m.body, shape: trim ? '' : m.how.shape ?? 'rectangle', face: trim ? '' : /textured|raised relief/.test(m.words) ? 'textured' : /gloss/.test(m.words) && !/matte/.test(m.words) ? 'gloss' : 'matte', wet: trim ? 'unknown' : m.wet, floors: trim ? 'unknown' : m.floors, exterior: trim ? 'unknown' : m.exterior, dcof: trim ? null : m.dcof, joint: null, coverage: [], facts, goesWith: [], proof: [], items };
    const lines = Map.groupBy(list, x => `${x.version} ${x.size.join(' x ')}`); let first = true;
    for (const [of, some] of lines) { p.proof.push({ source, page: '', says: `${of}: ${some.map(x => [x.color, x.sku].filter(Boolean).join(' ')).join(', ')}`, for: [...some.some(x => x.sku) ? ['sku' as const] : [], 'size', ...first ? ['facts' as const] : []] }); first = false; }
    if (used) p.proof.push({ source, page: '', says: `${m.uses!.body}: ${m.uses!.places.map(x => `${named(x.where)} ${x.yes ? 'yes' : 'no'}${x.note && ` (${x.note})`}`).join('; ')}`, for: ['wet', 'floors', 'exterior', 'facts'] }); if (used && m.uses!.slip.length) p.proof.push({ source, page: '', says: `Anti-Slip (DCOF) ${m.uses!.slip.join('; ')}`, for: [...p.dcof !== null ? ['dcof' as const] : [], 'facts'] });
    products.push(p);
  }
  return { kind: 'tile-catalog', sources, products };
}
