// Reads one average color for each tile color from the pictures on its maker's site:  node tools/read-colors.ts <daltile|marazzi|msi|riad|wow|happy> [--until HH:MM] [--write]
// Needs the pages of tools/read-maker.ts in runs/<maker>; what was read is kept in runs/<maker>/averages.json, so a reading that was broken off goes on. Pictures are never kept (server/readers/colors.ts).
// Riad Tile shows each item's own tile first on its page, so that picture is taken; colors whose name says none go first, tile with a pattern last. WOW shows one picture beside each number on its collection pages (runs/wow, from tools/read-maker.ts). --until stops at that time of day, and the next run goes on.
// --write asks for nothing and puts what was read for all makers into src/core/tileColors.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCatalog, type Product } from '../src/core/catalog.ts';
import { colorKey, lookFromWords } from '../src/core/looks.ts';
import { lab } from '../src/core/wear.ts';
import { averageOf, listed, picturesOf, pixelsOf, type Pixels } from '../server/readers/colors.ts';
import { ownTone } from '../server/readers/ownTone.ts';
import { MAKERS as SITES } from '../server/readers/makers.ts';
import { politePages, Refused } from '../server/readers/polite.ts';
import { gunzipSync } from 'node:zlib';

/** A page's first picture shows the tile itself, by itself or as a group on white; one whose name speaks of a room does not. */
const SHOWN_IN = /(?<!sh)room|install|kitchen|bath|shower|backsplash|lifestyle|scene|fireplace|patio/i;
/** The picture without an even ground that is light but not white, which `averageOf` would take for tile: what is joined to the edge and as good as the corners. Null where there is none. */
function offGround({ width: w, height: h, data }: Pixels): Pixels | null {
  const at = [0, w - 1, (h - 1) * w, h * w - 1].map(i => [0, 1, 2].map(c => data[i * 4 + c])), mean = [0, 1, 2].map(c => at.reduce((t, x) => t + x[c], 0) / 4);
  if (Math.min(...at.flat()) < 190 || at.flat().every(v => v >= 251) || at.some(x => x.some((v, c) => Math.abs(v - mean[c]) > 5))) return null;
  const out = Uint8ClampedArray.from(data), next: number[] = [], see = (i: number) => { if (out[i * 4 + 3] && mean.every((m, c) => Math.abs(data[i * 4 + c] - m) <= 12)) { out[i * 4 + 3] = 0; next.push(i); } };
  for (let x = 0; x < w; x++) { see(x); see(w * h - 1 - x); } for (let y = 0; y < h; y++) { see(y * w); see(y * w + w - 1); }
  while (next.length) { const i = next.pop()!, x = i % w; if (x) see(i - 1); if (x < w - 1) see(i + 1); if (i >= w) see(i - w); if (i < w * (h - 1)) see(i + w); }
  // What is left has to be a body of its own. Where a light tile fills the picture, only its veins and joints would be left.
  let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1; for (let i = 0; i < w * h; i++) if (out[i * 4 + 3]) { n++; x0 = Math.min(x0, i % w); x1 = Math.max(x1, i % w); y0 = Math.min(y0, Math.floor(i / w)); y1 = Math.max(y1, Math.floor(i / w)); }
  return n >= w * h * 0.15 && n >= (x1 - x0 + 1) * (y1 - y0 + 1) * 0.5 ? { width: w, height: h, data: out } : null;
}
/** Read, and not believed when they were compared with their names (2026-12-27): the name decides, or a stand-in where it says nothing. */
const DOUBTED: Record<string, string> = {
  'riad tile/venezia terrazzo/nightfall': 'very light, as if its picture and that of Snow Cap had been exchanged on the site', 'riad tile/venezia terrazzo/snow cap': 'nearly black, see Nightfall',
  'riad tile/terracotta/terracotta': 'a pale peach, far lighter than its other terracotta: too much light',
  'riad tile/solid cement/merlot': 'salmon, where the name says a wine red: one of the old, too bright pictures',
};
/** Riad's pictures are bright: glare makes a middle gray of some black stones and glazes. Lighter than this (L*), the word “black” is believed and not the picture. Our own judgment. */
const NOT_BLACK = 35;
/** Its older pictures, of tiles in a group, are brighter still. A color of its formed ceramic that is this much lighter (L*) than the same color of its flat ceramic is not believed either. */
const TOO_BRIGHT = 12;
/** An own tone taken from less of the tile than this is no tone to speak of. */
const LEAST = 0.25;
/** Riad's patterned tile: its two or three colors average to a gray that is none of them (a blue and white one to gray green), and its name says them. */
const patterned = (): Set<string> => {
  // Happy Floors: the picture read is that of the plain tile, where a color has one.
  const happyOnes = readCatalog(JSON.parse(readFileSync(path('../src/catalog/happy.json'), 'utf8'))).products.filter(p => p.kind === 'tile' && !/\bdeco\b/.test(p.name)).flatMap(p => p.items.map(i => colorKey(p, i))), plainToo = (p: Product) => p.items.every(i => happyOnes.includes(colorKey(p, i)));
  return new Set(['riad', 'wow', 'speartek', 'happy'].flatMap(m => readCatalog(JSON.parse(readFileSync(path(`../src/catalog/${m}.json`), 'utf8'))).products).filter(p => /\bdeco\b/.test(p.name) && !(p.maker === 'WOW' && /raised relief/.test(p.name)) && !(p.maker === 'Happy Floors' && plainToo(p))).flatMap(p => p.items.map(i => colorKey(p, i))));
};
/** What goes into the app. A glaze whose pixels lie far apart only with its own tone, never as the gray average of gleam and joints. */
const believed = (key: string, { color, spread, share }: NonNullable<Read[string]>, all: Read) => { const flat = all[key.replace('/formed ceramic/', '/flat ceramic/')]; return !DOUBTED[key] && !(glaze(key) && (share === undefined ? spread > GLEAMS : share < LEAST)) && !(flat && lab(color)[0] - lab(flat.color)[0] > TOO_BRIGHT) && !(/^riad tile\/.*(?:black$|\/black terracotta$|nero marquina$)/.test(key) && !/ and |white/.test(key) && lab(color)[0] > NOT_BLACK); };
type Read = Record<string, { color: string; spread: number; /** Read as the glaze's own tone (server/readers/ownTone.ts): how much of the tile it was taken from. */ share?: number; picture: string; read: string } | null>;
/** One glaze whose pixels lie further apart than this (L*) shows gleam and joints, not its color: then its own tone is read. Stone, terrazzo and tile of two colors stay with the plain average, which is what one sees from afar. */
const GLEAMS = 30, glaze = (key: string) => /^riad tile\/(?:new wave|formed ceramic|flat ceramic)\/[^/&]+$|^wow\/(?:3d bars|colour notes|fayenza|sweet bars|potters|micare|nagare|pure comb|sabil)\b/.test(key);
const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), MAKERS = ['daltile', 'marazzi', 'msi', 'riad', 'wow', 'speartek', 'happy'], file = (m: string) => path(`../runs/${m}/averages.json`), got = (m: string): Read => existsSync(file(m)) ? JSON.parse(readFileSync(file(m), 'utf8')) : {};
if (process.argv.includes('--write')) {
  const every = Object.assign({}, ...MAKERS.map(got)) as Read, deco = patterned(), all = Object.entries(every).flatMap(([k, v]) => v && !deco.has(k) && believed(k, v, every) ? [[k, v] as const] : []).sort(([a], [b]) => a < b ? -1 : 1), series = Map.groupBy(all, ([k]) => k.slice(0, k.lastIndexOf('/')));
  const q = (s: string) => JSON.stringify(s), days = all.map(([, v]) => v.read).sort();
  writeFileSync(path('../src/core/tileColors.ts'), `// Written by tools/read-colors.ts, not by hand: the average color of each tile color in the pictures on its maker's site, read ${days[0]} to ${days.at(-1)}. One number each and
// nothing else of the pictures (docs/CATALOG.md). "color,spread": the spread is how far its pixels lie from light to dark (L*); for a glossy glaze read as its own tone, only those counted (16 at most). By maker and series, then the name of the color.
export const TILE_COLORS: Record<string, Record<string, string>> = {\n${[...series].map(([s, l]) => `  ${q(s)}: { ${l.map(([k, v]) => `${q(k.slice(s.length + 1))}: ${q(`${v.color},${v.spread}`)}`).join(', ')} },`).join('\n')}\n};\n`);
  console.log(`${all.length} colors written`); process.exit();
}
const maker = process.argv[2]; if (!MAKERS.includes(maker)) throw new Error(`Which maker? ${MAKERS.join(', ')}`);
const slow = SITES.find(m => m.id === maker)?.slow, site = politePages({ folder: '', ...slow ? { pause: slow.pause, patient: true } : {} }), read = got(maker), msi = maker === 'msi', riad = maker === 'riad', wow = maker === 'wow', happy = maker === 'happy';
type Wanted = { codes: Set<string>; series: string; color: string; /** Its pictures, best first, where the page itself says which. */ own: string[]; /** The tile fills its picture. */ whole?: boolean };
const wanted = new Map<string, Wanted>(), names = new Set<string>(), items = readCatalog(JSON.parse(readFileSync(path(`../src/catalog/${maker}.json`), 'utf8'))).products.flatMap(p => p.items.flatMap(i => { const look = lookFromWords(p, i); return look ? [{ p, i, look }] : []; }));
if (riad) {
  // The picture a page gives for links is the first of the item, so no name has to be compared.
  const shown = new Map<string, string>(), known = JSON.parse(gunzipSync(readFileSync(path('../server/readers/known/riad.json.gz'))).toString('utf8')) as Record<string, { page: { sku: string } | null }>;
  for (const [url, { page }] of Object.entries(known)) {
    const at = path(`../runs/riad/pages/${url.split('/').at(-1)}.html.gz`); if (!page || !existsSync(at)) continue;
    const src = /property="og:image:secure_url" content="(https:\/\/riadtile\.com\/cdn\/shop\/files\/([^"?]+)\.(?:jpg|png|webp))[^"]*"/i.exec(gunzipSync(readFileSync(at)).toString('utf8')); if (src && !SHOWN_IN.test(src[2])) shown.set(page.sku, `${src[1]}?width=240`);
  }
  // A single plain tile says more than one with joints, and a big one more than a small one.
  const worth = ({ p, i, look }: typeof items[number]) => (look.standIn ? 1000 : 0) + (p.kind === 'mosaic' ? 500 : 0) + (p.shape !== 'rectangle' ? 200 : 0) - (i.size ?? []).reduce((t, s) => t + parseFloat(s ?? '0'), 0), rank = new Map<string, number>();
  for (const x of items.toSorted((a, b) => worth(a) - worth(b))) { const k = colorKey(x.p, x.i), w = wanted.get(k) ?? { codes: new Set<string>(), series: x.p.name.split(',')[0], color: x.i.name, own: [] }, src = shown.get(x.i.sku ?? ''); wanted.set(k, w); if (src) w.own.push(src); if (!rank.has(k)) rank.set(k, x.look.standIn ? 2 : x.look.told ? 1 : 0); }
  const order = [...wanted].sort(([a], [b]) => rank.get(a)! - rank.get(b)!); wanted.clear(); for (const [k, w] of order) wanted.set(k, w);
} else if (happy) {
  // tools/build-lists.ts wrote down one picture for each color. A tile fills it; a sheet lies on white.
  const shown = JSON.parse(readFileSync(path('../runs/happy/pictures.json'), 'utf8')) as Record<string, string>;
  for (const { p, i } of items) { const k = colorKey(p, i), w = wanted.get(k) ?? { codes: new Set<string>(), series: p.name.split(',')[0], color: i.name, own: shown[k] ? [`${shown[k]}?width=360`] : [] }; wanted.set(k, w); if (p.kind === 'tile') w.whole = true; }
} else if (wow) {
  const pages = politePages({ folder: path('../runs/wow') }), shown = new Map<string, string>();
  for (const url of Object.keys(JSON.parse(readFileSync(path('../runs/wow/index.json'), 'utf8')))) for (const card of (pages.kept(url)?.text ?? '').split('class="type-tiles-list"').slice(1)) { const code = /entry-code">(?:&nbsp;|\s)*(\d{4,7})/.exec(card)?.[1], src = /<img[^>]*src="(https:\/\/www\.wowdesigneu\.com\/[^"?]+\.(?:jpg|png|webp))"/.exec(card)?.[1]; if (code && src && !shown.has(code)) shown.set(code, src); }
  for (const { p, i } of items) { const k = colorKey(p, i), w = wanted.get(k) ?? { codes: new Set<string>(), series: p.name.split(',')[0], color: i.name, own: [] }, src = shown.get(i.sku ?? ''); wanted.set(k, w); if (src) w.own.push(src); }
} else {
  const pages = politePages({ folder: path(`../runs/${maker}`) });
  for (const url of Object.keys(JSON.parse(readFileSync(path(`../runs/${maker}/index.json`), 'utf8')))) {
    const text = pages.kept(url)?.text ?? ''; if (!text || text.startsWith('<?xml')) continue;
    for (const [, n] of text.matchAll(msi ? /(https:\/\/cdn\.msisurfaces\.com\/images\/(?:mosaics|porcelainceramic|colornames|skus|colornames\/skus|hardscaping\/detail)\/[^\s"'<>()\\/]+\.(?:jpg|png))/gi : /https:\/\/s7d9\.scene7\.com\/is\/image\/daltile\/([A-Za-z0-9_.\-]+)/g)) names.add(n);
  }
  for (const { p, i } of items) {
    const w = wanted.get(colorKey(p, i)) ?? wanted.set(colorKey(p, i), { codes: new Set(), series: p.name.split(',')[0], color: i.name.split(',')[0].replace(/^matte /i, ''), own: [] }).get(colorKey(p, i))!;
    const code = /Color Code:? ([A-Z0-9]+)/.exec(i.seen)?.[1]; if (code) w.codes.add(code);
  }
}
const all = listed([...names]), pictures = (w: Wanted) => riad || wow || happy ? w.own.slice(0, 1) : picturesOf(all, [...w.codes], w.series, w.color).slice(0, 2);
const today = new Date().toISOString().slice(0, 10), save = () => writeFileSync(file(maker), JSON.stringify(read, null, 1)); let n = 0, none = 0;
const until = process.argv.includes('--until') ? process.argv[process.argv.indexOf('--until') + 1] : '';
console.log(`${wanted.size} colors, ${all.length || [...wanted.values()].reduce((t, w) => t + w.own.length, 0)} pictures named, ${[...wanted.values()].filter(w => pictures(w).length).length} colors with one`);
const again = ([k]: [string, Wanted]) => { const v = read[k]; return !!v && v.share === undefined && v.spread > GLEAMS && glaze(k); };
for (const [key, w] of [...[...wanted].filter(again), ...[...wanted].filter(([k]) => read[k] === undefined)]) {
  if (until && new Date().toTimeString().slice(0, 5) >= until) { console.log(`stopped at ${until}`); break; }
  let hit: Read[string] = null;
  for (const picture of pictures(w)) {
    try { const bytes = await site.bytes(msi || riad || wow || happy ? picture : `https://s7d9.scene7.com/is/image/daltile/${picture}?wid=240`), seen = bytes && await pixelsOf(bytes), plain = seen && averageOf(seen, w.whole), free = (riad || wow) && plain ? offGround(seen!) : null, mean = free ? averageOf(free) : plain, tone = mean && mean.spread > GLEAMS && glaze(key) ? ownTone(free ?? seen!) : null, a = tone ?? mean; if (riad && a) console.log(`  ${key}: ${a.color}, ${a.spread}${free ? `, its light ground left out (${plain!.color}, ${plain!.spread} with it)` : ''}${tone ? `, own tone from ${Math.round(tone.share * 100)} % of it (${mean!.color}, ${mean!.spread} on average)` : ''}`); if (a) { hit = { ...a, picture, read: today }; break; } }
    catch (e) { if (e instanceof Refused) { save(); throw e; } console.log(`  ${key}: ${(e as Error).message}`); }
  }
  if (hit || read[key] === undefined) read[key] = hit; if (!hit) none++; if (++n % (riad ? 5 : 25) === 0) save(); if (n % 100 === 0) console.log(`${n} read, ${none} without`);
}
save(); console.log(`done: ${Object.values(read).filter(Boolean).length} of ${wanted.size}`);
