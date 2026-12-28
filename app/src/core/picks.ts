// Which tile of the catalog a customer means when they name one the way people do: “the bee hive one in ash gray”, “Marazi zellige neo”, “P009”, “dal tile, something wheel, white, 3 by 6”.
//
// The answer is one of three, and never a guess dressed up as an answer. sure: one tile in one color; its sizes and finishes are named when nobody said which. open: it may be one of a few,
// or it only describes a tile. missing: the catalog does not have it. What was read another way than it was written, and what speaks against a match, is said in `note`.
import type { Item, Product } from './catalog.ts';
import type { Job, Picked } from './job.ts';
import { lengthMm } from './catalog.ts';
import type { Catalog } from './products.ts';
import { BLUE_GREEN } from './nearColor.ts';
import { lab } from './wear.ts';

export type Tile = { p: Product; i: Item };
export type Read = Omit<Picked, 'id'>;
type Entry = Tile & { text: string; sizes: [number, number][]; trim: boolean };
type Group = { maker: string; series: string; color: string; seriesWords: string[]; colorWords: string[]; entries: Entry[] };
type Index = { groups: Group[]; /** Name words, and two that stand side by side as one: “beehive”. */ words: Map<string, { of: Set<number>; parts: string[] }>; codes: Map<string, Entry[]>; makers: string[]; groupOf: Map<Entry, Group> };

const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f®™©]/g, '').replace(/\bgrey/g, 'gray').replace(/([a-z])gr[ae]y\b/g, '$1gray');
const tight = (s: string) => plain(s).replace(/[^a-z0-9]+/g, '');
const wordsOf = (s: string) => plain(s).split(/[^a-z0-9]+/).filter(w => w.length > 1 || /[0-9]/.test(w));

// ---- Words that say what a tile is like, and not what it is called ----
const has = (r: RegExp) => (e: Entry) => r.test(e.text), short = (e: Entry) => Math.min(...e.sizes[0] ?? [99]), long = (e: Entry) => Math.max(...e.sizes[0] ?? [0]);
const FISH = /fish.?scale|scallop|\bfans?\b/i, STAR = /\bstars?\b[^a-z0-9]*(?:(?:and|n|with|plus)\b[^a-z0-9]*)?(?:a )?cross(?:es)?\b/;
const LIKE_THAT: [RegExp, (e: Entry) => boolean][] = [
  [/^(matte?|flat)$/, e => e.p.face === 'matte' || /matte|unglazed/.test(e.text)], [/^(gloss|glossy|shiny|polished|glazed)$/, e => e.p.face === 'gloss' || /gloss|polish/.test(e.text)], [/^satin$/, has(/satin/)], [/^honed$/, has(/honed/)], [/^tumbled$/, has(/tumbled/)], [/^textured$/, has(/textur|structur/)],
  [/^(hex|hexes|hexagons?|hexagonal|honeycomb)$/, has(/hexagon/)], [/^(penny|pennies|rounds?|circles?)$/, has(/penny|round/)], [/^(picket|pickets)$/, has(/picket/)], [/^(chevrons?)$/, has(/chevron/)], [/^(herringbone)$/, has(/herringbone/)], [/^basket ?weaves?$/, has(/basket ?weave/)],
  [/^fishscale$/, e => FISH.test(e.p.name)], [/^(arabesques?|lanterns?)$/, has(/arabesque|lantern/)],
  [/^(subway|subways)$/, e => e.p.shape === 'rectangle' && short(e) <= 6.2 && long(e) / short(e) >= 1.8 && long(e) <= 16.5], [/^(squares?)$/, e => !!e.sizes[0] && long(e) / short(e) < 1.03], [/^(planks?)$/, e => long(e) / short(e) > 3.4], [/^(mosaics?|sheets?)$/, e => e.p.kind === 'mosaic'], [/^(bullnose|trim)$/, e => e.trim],
  [/^(handmade|handcrafted|artisan)$/, has(/handmade|hand.?crafted|zellige|undulat|artisan/)], [/^(crackled?)$/, has(/crackle/)],
  [/^(wavy|waves?|undulating)$/, has(/wave|undulat/)], [/^(fluted|flutes|ribbed|ribs|reeded|grooves?|grooved)$/, has(/flut|\brib|\bgroove/)], [/^(patterned|encaustic|deco)$/, has(/encaustic|\bdeco|pattern/)], [/^(3d|dimensional)$/, has(/3d|dimensional|wave|flut/)],
  [/^(wood|wooden)$/, has(/wood/)], [/^(marble)$/, has(/marble/)], [/^(stone|natural)$/, has(/stone|slate|marble|quartzite/)], [/^(concrete|cement)$/, has(/concrete|cement/)], [/^terrazzo$/, has(/terrazzo/)], [/^travertine$/, has(/travertine/)], [/^limestone$/, has(/limestone/)], [/^slate$/, has(/slate/)], [/^bricks?$/, has(/brick/)],
  [/^porcelain$/, e => e.p.body === 'porcelain'], [/^ceramic$/, e => e.p.body === 'ceramic'], [/^glass$/, e => e.p.body === 'glass'], [/^zell?iges?$/, has(/zellige/)],
];
const hue = (test: (l: number, c: number, h: number) => boolean) => (e: Entry) => { if (!e.i.color) return false; const [l, a, b] = lab(e.i.color); return test(l, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360); };
/** Everyday colors, by lightness, strength and hue. The limits are our own; such a word alone never makes a match sure. */
const HUES: Record<string, (e: Entry) => boolean> = {
  white: hue((l, c) => l > 84 && c < 10), cream: hue((l, c, h) => l > 74 && c >= 6 && c < 26 && h > 55 && h < 105), beige: hue((l, c, h) => l > 58 && l < 88 && c >= 6 && c < 28 && h > 50 && h < 100), gray: hue((l, c) => l > 28 && l < 86 && c < 8), black: hue(l => l < 32), brown: hue((l, c, h) => l < 58 && c > 9 && h > 30 && h < 90),
  green: hue((_, c, h) => c > 7 && h >= 108 && h < 190), blue: hue((_, c, h) => c > 7 && h >= 215 && h < 300), teal: hue((_, c, h) => c > 7 && h >= 170 && h < 240), pink: hue((l, c, h) => l > 62 && c > 8 && (h > 330 || h < 52)), red: hue((l, c, h) => l <= 62 && c > 25 && (h > 340 || h < 42)), yellow: hue((l, c, h) => l > 60 && c > 28 && h >= 72 && h < 108), orange: hue((l, c, h) => l > 45 && c > 35 && h >= 42 && h < 75), purple: hue((_, c, h) => c > 9 && h >= 300 && h < 345),
};
const like = (w: string): ((e: Entry) => boolean) | null => LIKE_THAT.find(([r]) => r.test(w))?.[1] ?? HUES[w.replace(/ish$/, '')] ?? null;
/** Said round a name. They count when a tile is called so (“Color Wheel”) and are passed over otherwise. */
const FILL = new Set(`the a an and or of in on at to for from with without by it its is was were that this those these one ones some thing something kind sort type like liked love loved really very nice pretty please maybe think called name named tile tiles tiled item number no sku code tag color colour colors colored shade
 series collection line we i my our you they saw see seen show showroom display board sample wall walls floor floors shower bath bathroom kitchen backsplash pan corner back front left right top bottom shelf row big large small little long thin inch inches size sized look looks looking style version finish maybe probably also but not just only there where which what used want wanted would could brand made maker has have had same other new old light dark shape shapes shaped pattern guess sure perhaps similar believe`.split(/\s+/));
/** Makers people name whose tile is not here. One that the catalog has by now is taken from it and never from this list. */
const ELSEWHERE = ['Bedrosians', 'Fireclay', 'Heath', 'Cle', 'Zia', 'Ann Sacks', 'Emser', 'Interceramic', 'Florida Tile', 'Porcelanosa', 'Tilebar', 'Crossville', 'American Olean', 'Arizona Tile', 'Walker Zanger', 'Jeffrey Court', 'Merola', 'Atlas Concorde', 'Ragno', 'Riad', 'Popham', 'Granada', 'Ceramica', 'Artistic Tile', 'Sonoma', 'Mercury Mosaics', 'Pratt and Larson', 'Motawi', 'Mutina', 'Equipe', 'Roca', 'Stonepeak', 'Milestone', 'Happy Floors', 'Tile Shop', 'Floor and Decor'];

const shortMaker = (m: string) => m.replace(/ (tile|ceramics?|stone)$/i, '');
const NUMBERS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', eighteen: '18', 'twenty four': '24', 'twenty-four': '24', 'forty eight': '48', 'forty-eight': '48' };
const ONE = String.raw`(\d+(?:\.\d+)?(?:[ -]\d+\/\d+)?|\d+\/\d+)`, BY = new RegExp(String.raw`(?<![\w.\/])${ONE}\s*(?:"|”|''|in\.?|inch(?:es)?)?\s*(?:x|×|by)\s*${ONE}(?![\d\/])\s*(?:"|”|''|in\b\.?|inch(?:es)?\b)?`, 'gi');
const amount = (s: string) => s.trim().split(/[ -]/).reduce((n, x) => n + (x.includes('/') ? Number(x.split('/')[0]) / Number(x.split('/')[1]) : Number(x)), 0);
/** Sizes in a text, in inches, the shorter side first. */
function sizesIn(s: string): { sizes: [number, number][]; rest: string } {
  const sizes: [number, number][] = [], said = s.replace(new RegExp(`\\b(${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')})(?=\\s*(?:x|by)\\s)|(?<=\\b(?:x|by)\\s)(${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi'), w => NUMBERS[w.toLowerCase()]);
  return { rest: said.replace(BY, (_, a: string, b: string) => { const at = [amount(a), amount(b)].sort((x, y) => x - y) as [number, number]; sizes.push(at); return ' '; }), sizes };
}
const near = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) <= 0.55 && Math.abs(a[1] - b[1]) <= Math.max(0.55, b[1] * 0.03);

/** Letters that differ, a swapped pair counting once; more than `most` is not counted further. */
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let two: number[] = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) { let n = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, two[j - 2] + 1); row.push(n); }
    if (Math.min(...row) > most) return most + 1;
    two = one; one = row;
  }
  return one[b.length];
}
const slack = (w: string) => w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0;
/** How well a said word is a word of a name: 1 the same, less for half a word and a misspelled one, 0 for another word. */
function alike(said: string, name: string): number {
  if (said === name) return 1;
  if (`${said}s` === name || `${name}s` === said) return 0.98;
  if (/\d/.test(said + name)) return 0;
  if (said.length >= 4 && name.startsWith(said)) return 0.9;
  const most = slack(said); if (!most || name.length < 4 || said[0] !== name[0] && said.length < 7) return 0;
  const n = apart(said, name, most); return n <= most ? 0.88 - 0.04 * n : 0;
}

const indexes = new WeakMap<Catalog, Index>();
function indexOf(c: Catalog): Index {
  const had = indexes.get(c); if (had) return had;
  const by = new Map<string, Group>(), codes = new Map<string, Entry[]>(), code = (k: string, e: Entry) => { if (k.length < 4 || !/\d/.test(k) && k.length < 9) return; /* some numbers have no digit: CASABSKTWVBKH */ const at = codes.get(k); if (!at) codes.set(k, [e]); else if (!at.includes(e)) at.push(e); }, groupOf = new Map<Entry, Group>();
  for (const p of c.products) {
    if (p.kind !== 'tile' && p.kind !== 'mosaic' && p.kind !== 'tile-trim') continue;
    const series = p.name.split(',')[0].trim(), seriesWords = wordsOf(series);
    for (const i of p.items) {
      const first = i.name.split(',')[0].trim(), described = (w: string) => /^(honed|polished|matte|glossy|filled|and|tumbled|bullnose|jolly|quarter|round|mosaic|in|cove|base|side|corner)$/.test(w) || /^\d/.test(w), colorWords = wordsOf(first).filter(w => !described(w) && !seriesWords.includes(w)), color = colorWords.length ? first : '';
      const sizes = [i.name, i.sku ?? '', p.name].flatMap(s => sizesIn(s).sizes); if (i.size?.[1]) sizes.push(i.size.map(s => lengthMm(s!) / 25.4).sort((a, b) => a - b) as [number, number]);
      const e: Entry = { p, i, text: plain([p.name, p.shape, p.face, p.body, p.kind, p.about, i.name].join(' ')), sizes, trim: p.kind === 'tile-trim' }, key = `${p.maker}|${seriesWords.join(' ')}|${colorWords.join(' ')}`;
      let g = by.get(key); if (!g) by.set(key, g = { maker: p.maker, series, color, seriesWords, colorWords, entries: [] });
      g.entries.push(e); groupOf.set(e, g);
      if (i.sku) { code(tight(i.sku), e); code(tight(i.sku.split(/\s/)[0]), e); const own = /color code:?\s*([a-z0-9]+)/i.exec(i.seen ?? '')?.[1] ?? (/^(?:Daltile|Marazzi)$/.test(p.maker) ? /^[A-Z]{1,2}\d{2,3}/.exec(i.sku)?.[0] : undefined); if (own) code(tight(own), e); }
    }
  }
  const groups = [...by.values()], words: Index['words'] = new Map(), put = (w: string, n: number, parts: string[]) => { const at = words.get(w); if (at) at.of.add(n); else words.set(w, { of: new Set([n]), parts }); };
  groups.forEach((g, n) => { for (const list of [g.seriesWords, g.colorWords]) list.forEach((w, k) => { put(w, n, [w]); if (k) put(list[k - 1] + w, n, [list[k - 1], w]); }); });
  const made = { groups, words, codes, groupOf, makers: [...new Set(groups.map(g => g.maker))] }; indexes.set(c, made); return made;
}

const list = (all: string[], most = 6) => all.length > most ? `${all.slice(0, most).join(', ')} and ${all.length - most} more` : all.join(', ');
/** Shapes people call by a name. A pick that says no more than one of them, with a color or finish, is answered with real tile of that shape. */
const SHAPES: { said: RegExp; called: string; is: RegExp }[] = [
  { said: /^fishscale$/, called: 'fish scale or fan', is: FISH }, { said: /^(stars?|cross(es)?)$/, called: 'star and cross', is: /star and cross|and cross,.*\bstar\b|\b(?:star|cross) handcrafted/i }, { said: /^pickets?$/, called: 'picket', is: /picket/i }, { said: /^(hex|hexes|hexagons?|hexagonal|honeycomb)$/, called: 'hexagon', is: /hexagon/i },
  { said: /^(penny|pennies|rounds?|circles?)$/, called: 'penny round', is: /penny/i }, { said: /^(arabesques?|lanterns?)$/, called: 'arabesque or lantern', is: /arabesque|lantern/i }, { said: /^chevrons?$/, called: 'chevron', is: /chevron/i }, { said: /^herringbone$/, called: 'herringbone', is: /herringbone/i }, { said: /^zell?iges?$/, called: 'zellige', is: /zellige/i },
];
/** Beside a shape these only narrow it. A look such as “marble” or “zellige” stays a wish, with examples in the note. */
const NARROWS = /^(matte?|flat|gloss|glossy|shiny|polished|glazed|satin|honed|mosaics?|sheets?|porcelain|ceramic|glass|squares?)$/;
/** How many tiles of a shape are named. */
const SHAPES_NAMED = 6;
const UNSURE = /\b(i think|i guess|i believe|maybe|perhaps|probably|possibly|not (?:quite |really |so |too )?sure|something like|(?:kind|sort) of like|similar to|might be|could be|or something)\b/i;
const nameOf = (g: Group) => `${g.maker} ${g.series}${g.color ? `, ${g.color}` : ''}`;
const idOf = (i: Item) => i.sku ?? i.name;
const sized = (e: Entry) => { const s = e.i.name.split(',').slice(1).join(',').trim(); return s || e.i.size?.filter(Boolean).join(' x ') || ''; };
/** Where tiles of one name are told apart, the finish and shape go with it. */
const told = (p: Product) => p.name.split(',').slice(1).map(s => s.trim()).filter(s => s && !/\d/.test(s)).join(', ');
const tileOf = (e: Entry, apart = false): Picked['tiles'][number] => ({ product: e.p.id, item: idOf(e.i), name: `${e.p.maker} ${e.p.name.split(',')[0]}${apart && told(e.p) ? ` (${told(e.p)})` : ''}, ${e.i.name}` });
/** The most sizes that are kept of one sure tile. */
const SIZES_KEPT = 24;

/** Names of WOW's series that anybody says of a tile. */
const EVERYDAY = /^(?:marble|pure|solid|grace|skin|brick|stone|stripes?|strip|halo|bars|bits|drops|color|colour|notes|glow|faces|hill|valley|coast|dune|belt|bevel|handmade|hexagon|hexa|zellige|cottage|pottery|crafted|decor|mix|lines|grid|love|affairs|cut|cross|peaks?|twin|sweet|low|med|half|timber|roots|like|suit|pixel|pebbles|diamond)$/;
/** Whole names of series that are just as well plain praise or a wish: “a soft blue wall tile”, “a timeless white”, “zen”. Without the maker, the word “collection” or the whole color they are asked about. */
const PRAISE = /^(?:soft|timeless|sublime|intricate|mood|zen|sparkle|royal|radiant|feature|center|design|edge|choice|passion|connect|rhythm|link|spin|echo|structure|geometry|barn|cabin|metro|heirloom|nostalgia|impact|infinity|hollywood|ombre|hues|slate|granite|marble|iron|onyx|waves?|crash|atlantic|summit|jazz|glitz|artwork|orchard|uptown|sphere|swirl|network|texturo|savvy|unified|persona)$/;
/** What a customer said for one tile, read against the whole catalog. Who says “I think” is asked, however well the name fits. */
export function readPick(c: Catalog, said: string): Read {
  const r = readName(c, said), unsure = UNSURE.exec(said); if (r.state !== 'sure' || !unsure) return r;
  return { ...r, state: 'open', tiles: r.tiles.slice(0, 3), note: [`“${unsure[0]}” was said, so ask whether this is the one.`, r.note].filter(Boolean).join(' ') };
}
function readName(c: Catalog, said: string): Read {
  const x = indexOf(c), whole = said.trim(), { sizes, rest } = sizesIn(whole);
  const answer = (state: Read['state'], entries: Entry[], note: string[]): Read => ({ said: whole, state, tiles: entries.slice(0, state === 'sure' ? SIZES_KEPT : 3).map(e => tileOf(e, state !== 'sure')), note: note.filter(Boolean).join(' ') });

  // ---- Who makes it ----
  let text = ` ${plain(rest)} `, maker: string | null = null, other: string | null = null; const notes: string[] = [];
  const cut = (name: string): boolean => { const r = new RegExp(`[^a-z0-9]${wordsOf(name).join('[^a-z0-9]*')}(?:s|'s)?(?=[^a-z0-9])`); if (!r.test(text)) return false; text = text.replace(r, ' '); return true; };
  // “Wow factor”, “Wow!”: the maker WOW is only meant beside a number, one of its series, or words such as “tile by WOW”.
  if (/ wow /.test(text.replace(/[^a-z0-9]/g, ' ')) && !/\bwow[^a-z0-9]+(?:tiles?|design|collection|series)\b|\b(?:by|from)[^a-z0-9]+wow\b|\d{5,6}/.test(text) && !x.groups.some(g => g.maker === 'WOW' && g.seriesWords.some(w => w.length > 2 && !EVERYDAY.test(w) && text.includes(` ${w} `)))) text = text.replace(/\bwow\b/g, ' ');
  text = text.replace(/\bspear[ -]te(?:k|ch)\b/g, 'speartek');
  for (const m of x.makers) if (cut(m)) maker = m;
  // “Riad” is Riad Tile.
  if (!maker) for (const m of x.makers) if (shortMaker(m) !== m && !x.words.has(tight(shortMaker(m))) && cut(shortMaker(m))) { maker = m; break; }
  if (!maker && x.makers.includes('Daltile') && cut('dal')) maker = 'Daltile';
  if (!maker && x.makers.includes('MSI') && (cut('ms international') || / m\.? s\.? i\.? /.test(text))) { maker = 'MSI'; text = text.replace(/ m\.? s\.? i\.? /, ' '); }
  const taken = wordsOf(text);
  if (!maker) for (const w of taken) { const m = w.length > 4 && !x.words.has(w) && !like(w) ? x.makers.find(m => apart(w, tight(m), slack(w)) <= slack(w)) : undefined; if (m) { maker = m; notes.push(`“${w}” is read as ${m}.`); text = text.replace(w, ' '); break; } }
  if (!maker) for (const m of ELSEWHERE) if (!x.makers.some(y => tight(shortMaker(y)) === tight(shortMaker(m))) && !x.words.has(tight(m)) && cut(m)) { other = m; break; }
  text = text.replace(/\b(?:fish|mermaid|dragon)[^a-z0-9]*(?:scales?|tails?)\b|\bmermaids?\b|\bscallop(?:s|ed)?\b|\bfans?\b/g, ' fishscale '); if (!x.words.has('bluegreen')) text = text.replace(BLUE_GREEN, 'teal');
  if (other) return answer('missing', [], [`The catalog has no tile made by ${other}.`]);

  // ---- An item number ----
  const raw = plain(rest).split(/[\s,;()#:]+/).filter(Boolean), fits = (e: Entry) => !sizes.length || sizes.some(s => e.sizes.some(t => near(s, t)));
  let byCode: Entry[] = [], coded = '', lost = '';
  const tries = [tight(whole), ...raw.map(tight), ...raw.slice(1).map((w, k) => tight(raw[k] + w))];
  for (const k of tries) { const hit = k.length > 3 && x.codes.get(k); if (hit) { byCode = hit; coded = k; break; } }
  if (!coded) lost = raw.find(w => /\d/.test(w) && tight(w).length > 3 && !x.words.has(tight(w))) ?? '';

  // ---- Its name ----
  const all = [...new Set(wordsOf(text).filter(w => tight(w) !== coded && w !== tight(lost) && !(coded && coded.includes(w)) && !(lost && wordsOf(lost).includes(w)) && !/^\d+$/.test(w)))];
  if (byCode.length) {
    const right = byCode.filter(e => fits(e) && (!maker || e.p.maker === maker)), left = right.length ? right : byCode, groups = [...new Set(left.map(e => x.groupOf.get(e)!))];
    const called = all.filter(w => !FILL.has(w)), odd = called.filter(w => !groups.some(g => [...g.seriesWords, ...g.colorWords].some(n => alike(w, n) > 0)) && !left.some(e => like(w)?.(e)));
    const named = groups.length > 1 && called.length ? groups.filter(g => called.some(w => [...g.seriesWords, ...g.colorWords].some(n => alike(w, n) > 0))) : groups, of = named.length === 1 ? left.filter(e => x.groupOf.get(e) === named[0]) : left;
    const one = new Set(of.map(e => x.groupOf.get(e))).size === 1, good = one && right.length > 0 && !odd.length;
    if (!right.length) notes.push(maker && !byCode.some(e => e.p.maker === maker) ? `That number is a tile of ${byCode[0].p.maker}, not of ${maker}.` : `That number is not sold in ${sizes.map(s => s.join(' x ')).join(', ')}: it comes in ${list([...new Set(byCode.map(sized))])}.`);
    if (odd.length) notes.push(`The number is ${nameOf(x.groupOf.get(of[0])!)}, but “${odd.join(' ')}” does not go with it.`);
    if (good && of.length > 1) notes.push(`That number is its color: ${choices(of)}.`);
    return answer(good ? 'sure' : 'open', good ? of : byGroup(of, x), notes);
  }
  const star = STAR.test(text), names = all.filter(w => !FILL.has(w)), telling = names.filter(w => !like(w) && !(star && SHAPES[1].said.test(w)));
  type Hit = { g: Group; n: number; /** How well each said word is met, by word. */ met: Map<string, number>; own: Set<string>; score: number };
  const hits = new Map<number, Hit>(), rare = (of: number) => Math.log(1 + x.groups.length / of), weight = new Map<string, number>();
  const meet = (saids: string[], spoken: string) => {
    const good = [...x.words].flatMap(([w, at]) => { const q = alike(spoken, w); return q ? [{ q, at }] : []; }), best = Math.max(0, ...good.map(h => h.q)), few = rare(good.filter(h => h.q >= best - 0.1).reduce((n, h) => n + h.at.of.size, 0) || 1);
    for (const s of saids) if (!weight.has(s) || saids.length > 1 && best) weight.set(s, FILL.has(s) ? 0.2 : few);
    // A word that is a name as it stands is not also a misspelling of another.
    for (const { q, at } of good) if (q >= 0.9 || best < 0.98) for (const n of at.of) { const h = hits.get(n) ?? { g: x.groups[n], n, met: new Map(), own: new Set(), score: 0 }; for (const s of saids) h.met.set(s, Math.max(h.met.get(s) ?? 0, q)); for (const p of at.parts) h.own.add(p); hits.set(n, h); }
  };
  for (const w of all) meet([w], w);
  all.slice(1).forEach((w, k) => { if (x.words.has(all[k] + w) || !FILL.has(all[k]) && !FILL.has(w) && (all[k] + w).length > 6 && [...x.words.keys()].some(v => alike(all[k] + w, v) > 0.8 && !v.startsWith(all[k] + w) )) meet([all[k], w], all[k] + w); });
  const heavy = (w: string) => weight.get(w) ?? rare(1), wanted = names.reduce((n, w) => n + heavy(w), 0);
  const count = (es: Entry[]) => es.filter(e => (!maker || e.p.maker === maker) && fits(e));
  /** Its whole name was said, or, where the maker was named, its whole color of two words: “Riad zellige in natural white”. */
  const byName = (h: Hit) => [...h.g.seriesWords, ...h.g.colorWords].every(w => h.own.has(w) || FILL.has(w)) || !!maker && h.g.colorWords.length > 1 && h.g.colorWords.every(w => h.own.has(w));
  if (!telling.length) {
    // “White subway” is what it looks like, though a series is called Subway: only with its maker is it a name.
    const exact = [...hits.values()].filter(h => (maker ? h.g.maker === maker : star) && byName(h) && names.length > 1 && names.every(w => (h.met.get(w) ?? 0) > 0.9 || h.g.entries.some(e => like(w)?.(e))));
    if (lost && !exact.length) return answer('missing', [], [...notes, `The catalog has no item number “${lost}”.`]);
    const shape = !exact.length && ofShape(x, names, maker, text, fits); if (shape) return { ...answer('open', [], [...notes, shape.note]), tiles: shape.tiles.map(e => tileOf(e, true)) };
    if (!exact.length) { const n = names.length || sizes.length ? x.groups.flatMap(g => count(g.entries).filter(e => !e.trim && names.every(w => like(w)!(e)))).length : 0; return answer('open', [], [...notes, `This describes a tile and names none${n ? `; ${n} in the catalog fit` : ''}. It is kept as a wish.`]); }
  }
  // A word such as “hexagon” or “white” is met by a name that has it, or by what the tile is.
  type Fit = Hit & { left: string[]; entries: Entry[]; against: string[]; series: boolean; tint: boolean; full: boolean; byLook: boolean };
  /** Only the second color of its name was said, as the Oyster Bay of “Casa Bianca/Oyster Bay dot”. */
  const dotsOnly = (h: Hit) => { const [first, second] = h.g.color.split('/'); return !!second && ![...h.g.seriesWords.filter(w => !like(w)), ...wordsOf(first)].some(w => h.own.has(w)) && wordsOf(second).some(w => w !== 'dot' && h.own.has(w)); };
  const judged = [...hits.values()].map((h): Fit => {
    let entries = h.g.entries; const left: string[] = [], against: string[] = []; let byLook = false;
    const wantsTrim = names.some(w => /^(bullnose|trim)$/.test(w)); if (!wantsTrim && entries.some(e => !e.trim)) entries = entries.filter(e => !e.trim);
    for (const w of names) { if (h.met.get(w)) continue; const test = star && SHAPES[1].said.test(w) ? (e: Entry) => SHAPES[1].is.test(e.p.name) : like(w), those = test ? entries.filter(test) : []; if (those.length) { entries = those; if (HUES[w.replace(/ish$/, '')]) byLook = true; } else if (test) against.push(w); else left.push(w); }
    if (sizes.length) { const those = entries.filter(fits); if (those.length) entries = those; else against.push(sizes.map(s => s.join(' x ')).join(', ')); }
    // Someone who names a series means the tile, not the small pieces on sheets that go with it.
    const field = entries.filter(e => e.p.kind === 'tile'); if (field.length && !names.some(w => /^(mosaics?|sheets?)$/.test(w))) entries = field;
    const score = [...h.met].reduce((n, [w, q]) => n + q * heavy(w), 0) + (byLook ? 0.8 : 0) - against.length * 0.7 - (dotsOnly(h) ? 1.5 : 0), met = [...h.met].filter(([w]) => names.includes(w) || h.own.size > 1);
    return { ...h, left, against, entries, byLook, score, series: h.g.seriesWords.some(w => h.own.has(w)) && met.length > 0, tint: !h.g.colorWords.length || h.g.colorWords.some(w => h.own.has(w)), full: [...h.g.seriesWords, ...h.g.colorWords].every(w => h.own.has(w)) };
  }).filter(h => telling.some(w => h.met.get(w)) || !telling.length && byName(h)), mine = maker ? judged.filter(h => h.g.maker === maker) : judged;
  const strong = (h: Fit) => names.filter(w => h.met.get(w)).reduce((n, w) => n + heavy(w), 0) >= wanted * 0.45, good = mine.filter(strong).sort((a, b) => b.score - a.score || a.n - b.n);
  if (lost) notes.push(`The catalog has no item number “${lost}”.`);
  if (!good.length) {
    const from = maker ? judged.filter(h => strong(h) && !h.left.length && !h.byLook && !h.against.some(a => !/\d/.test(a))).sort((a, b) => b.score - a.score || a.n - b.n) : [];
    if (from.length) return answer('open', byGroup(from.slice(0, 3).flatMap(h => h.entries.slice(0, 1)), x), [...notes, `${maker} has none of that name; ${from[0].g.maker} has.`]);
    return answer('missing', [], [...notes, lost && !telling.length ? '' : `Nothing in the catalog${maker ? ` of ${maker}` : ''} is called “${telling.join(' ') || names.join(' ')}”.`]);
  }
  const top = good[0], open = good.filter(h => h.score >= top.score - 0.35 && h.left.length <= top.left.length);
  // The whole name goes before a longer one of the same maker that begins with it.
  const rivals = open.filter(h => h !== top && !(top.full && !h.full && h.g.maker === top.g.maker)), read = names.filter(w => (top.met.get(w) ?? 1) < 0.9);
  if (read.length) notes.push(`Read as ${nameOf(top.g)}.`);
  const forms = new Set(top.entries.map(e => e.p.kind === 'mosaic' ? e.p.name.split(',').filter(s => !/joint$|matte|gloss|honed|polished/.test(s)).join() : e.p.shape));
  // “White” is not all of a tile called “Black and White”.
  const plainly = names.filter(w => HUES[w]), unsaid = plainly.length ? [...top.g.seriesWords, ...top.g.colorWords].filter(w => HUES[w] && !names.includes(w)) : [], half = unsaid.length > 0 && plainly.some(w => top.g.seriesWords.includes(w) || top.g.colorWords.includes(w));
  const others = half && ofShape(x, names, maker, text, fits); if (others && others.tiles.length > 1) return { ...answer('open', [], [...notes, others.note]), tiles: others.tiles.map(e => tileOf(e, true)) };
  const praise = !maker && !top.full && top.g.seriesWords.length === 1 && PRAISE.test(top.g.seriesWords[0]) && !/\b(?:collection|series|line|called|named)\b/.test(text);
  if (praise) notes.push(`“${top.g.seriesWords[0]}” may only say what it is like, though ${top.g.maker} has a series of that name: ask.`);
  if (half) notes.push(`It is ${unsaid.join(' and ')} too, and only ${plainly.join(' and ')} was said.`);
  if (!half && !praise && !rivals.length && top.series && top.tint && !top.left.length && !top.against.length && !top.byLook && !lost && forms.size === 1) {
    if (top.entries.length > 1) notes.push(`Not said which: ${choices(top.entries)}.`);
    if (top.entries[0].p.kind === 'tile' && top.g.entries.some(e => e.p.kind === 'mosaic')) notes.push('It is sold as mosaic on sheets too.');
    return answer('sure', top.entries, notes);
  }
  // Maker, whole color name and size were said, and one single tile answers to that: its series need not be said.
  if (!half && !rivals.length && maker && top.tint && top.entries.length === 1 && !top.left.length && !top.against.length && !top.byLook && !lost && sizes.length) return answer('sure', top.entries, [...notes, `The only tile of ${maker} that fits what was said.`]);
  if (top.left.length) notes.push(`Nothing there is called “${top.left.join(' ')}”.`);
  if (top.against.length) notes.push(`${top.g.series} is not sold as “${top.against.join(', ')}”${sizes.length && top.against.some(a => /\d/.test(a)) ? `: its sizes are ${list([...new Set(top.entries.map(sized))])}` : ''}.`);
  const colors = [...new Set(open.map(h => h.g).filter(g => g.maker === top.g.maker && g.series === top.g.series).map(g => g.color).filter(Boolean))];
  if (colors.length > 1) notes.push(`${top.g.series} comes in ${list(colors, 8)}: which color?`);
  else if (forms.size > 1 && !rivals.length) notes.push('It comes in more than one shape: which one?');
  else if (rivals.length > 2) notes.push(`${rivals.length + 1} tiles go by such a name; these are the nearest.`);
  return answer('open', rivals.length ? [top, ...rivals].flatMap(h => h.entries.slice(0, 1)) : [...new Map(top.entries.map(e => [e.p.id, e])).values()], notes);
}
/** Real tile of a shape that was said without a name: small pieces first, or large ones for “large”. Where the maker that was named has none in that color, what it has is said, and those of others are named as such. */
function ofShape(x: Index, names: string[], maker: string | null, text: string, fits: (e: Entry) => boolean): { tiles: Entry[]; note: string } | null {
  const shape = SHAPES.find(s => names.some(w => s.said.test(w)) && (s !== SHAPES[1] || STAR.test(text))); if (!shape) return null;
  const more = names.filter(w => !shape.said.test(w)), colors = more.filter(w => HUES[w.replace(/ish$/, '')]), area = (e: Entry) => e.sizes[0] ? e.sizes[0][0] * e.sizes[0][1] : null, large = /\b(large|big|huge)\b/.test(text);
  const every = x.groups.flatMap(g => g.entries).filter(e => !e.trim && shape.is.test(e.p.name)), right = every.filter(e => fits(e) && more.every(w => like(w)?.(e)));
  const order = (es: Entry[]) => { const seen = new Set<string>(); return [...es].sort((a, b) => { const [p, q] = [area(a), area(b)]; return p === null || q === null ? Number(p === null) - Number(q === null) : large ? q - p : p - q; }).filter(e => { const g = x.groupOf.get(e)!, k = `${g.maker}|${g.series}`; return !seen.has(k) && !!seen.add(k); }); };
  const called = (es: Entry[]) => [...new Set(es.map(e => nameOf(x.groupOf.get(e)!)))].slice(0, SHAPES_NAMED).join('; '), wish = colors.join(' and ');
  // “Zellige” is a kind of tile that makers have by the hundred. With the maker and a color said, the few colors called so are the ones they stood before: “which of the three whites?”.
  if (shape.called === 'zellige' && maker && colors.length && more.every(w => HUES[w.replace(/ish$/, '')] || NARROWS.test(w))) {
    const called = new Map(every.filter(e => e.p.maker === maker && fits(e) && !/mosaic/.test(e.p.kind) && colors.some(w => plain(e.i.name).split(/[^a-z]+/).includes(w.replace(/ish$/, '')))).sort((a, b) => Number(b.p.shape === 'rectangle') - Number(a.p.shape === 'rectangle') || (area(b) ?? 0) - (area(a) ?? 0)).reverse().map(e => [x.groupOf.get(e), e])); // the last of a color stands: a plain square or brick before a hexagon
    if (called.size && called.size <= 6) return { tiles: [...called.values()], note: `${maker} has ${called.size === 1 ? 'one zellige' : `${called.size} zelliges`} called ${colors.join(' or ')}: ${[...called.keys()].map(g => g!.color).join(', ')}. ${called.size === 1 ? 'Is it this one?' : 'Which one?'}` };
  }
  if (more.some(w => !HUES[w.replace(/ish$/, '')] && !NARROWS.test(w)) || shape.called === 'zellige') return { tiles: [], note: `This describes a tile and names none; ${right.length} in the catalog fit${right.length ? `, for instance ${called(order(right).slice(0, 3))}` : ''}. It is kept as a wish.` };
  const own = maker ? every.filter(e => e.p.maker === maker) : [], mine = maker ? order(right.filter(e => e.p.maker === maker)) : order(right);
  if (mine.length) return { tiles: mine.slice(0, SHAPES_NAMED), note: `“${shape.called}” is a shape and no name: ${mine.length} series${maker ? ` of ${maker}` : ''} in the catalog ${mine.length === 1 ? 'has' : 'have'} it${more.length ? ` in ${more.join(', ')}` : ''}, most in more colors and sizes. Which one?` };
  // A two-colored tile of the maker with the color in its name may be the one they saw.
  const partly = colors.length ? order(own.filter(e => colors.some(w => { const g = x.groupOf.get(e)!; return g.seriesWords.includes(w) || g.colorWords.includes(w); }))) : [], others = order(right).filter(e => e.p.maker !== maker);
  const has = !maker ? `No ${shape.called} tile in the catalog is ${more.join(', ')}.` : own.length ? `${maker} has this shape only as ${called(own)}: none of them is ${more.join(', ') || 'of that size'}${wish ? ' alone' : ''}.` : `${maker} has no ${shape.called} tile in the catalog.`;
  const next = (others.length ? others : maker ? [] : order(every)).slice(0, SHAPES_NAMED - partly.length);
  return { tiles: [...partly, ...next], note: `${has}${next.length ? ` ${maker ? `NOT of ${maker}, but the nearest${wish ? ` ${wish} ones` : ''} of other makers` : 'The same shape otherwise'}: ${called(next)}.` : ''}` };
}
/** One tile for each name. */
const byGroup = (es: Entry[], x: Index): Entry[] => [...new Map(es.map(e => [x.groupOf.get(e), e])).values()];
function choices(es: Entry[]): string {
  const finish = [...new Set(es.map(e => e.p.name.split(',').slice(1).find(s => /matte|gloss|polished|honed|satin|textured/.test(s))?.trim()).filter(Boolean))], sizes = [...new Set(es.map(sized).filter(Boolean))];
  return `sold in ${[finish.length > 1 && finish.join(' and '), sizes.length > 1 && list(sizes, 8)].filter(Boolean).join('; ') || `${es.length} kinds`}`;
}

// ---- What is kept in the job ----
export type Wishes = NonNullable<Job['wishes']>;
const cutAt = (s: string, most: number) => s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s, oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Series and color, without a size nobody said. */
export const calledPick = (p: Picked): string => p.state !== 'sure' ? `“${cutAt(oneLine(p.said), 60)}”` : p.tiles.length === 1 ? p.tiles[0].name : p.tiles[0].name.split(', ').slice(0, 2).join(', ');
export const pickWords = (p: Picked): string => p.state === 'sure' ? calledPick(p) : p.state === 'missing' ? `${calledPick(p)} (not in the catalog)` : `${calledPick(p)} (${p.tiles.length ? 'open' : 'a description'})`;
/** What the customer picked and wished, in one line for whoever designs now; empty where nothing was said. */
export function wishLine(job: Pick0): string {
  const w = job.wishes; if (!w || !w.picks.length && !w.likes.length && !w.words) return '';
  return `THE CUSTOMER ${[w.picks.length ? `picked ${w.picks.slice(0, 6).map(pickWords).join('; ')}${w.picks.length > 6 ? ` and ${w.picks.length - 6} more` : ''}` : 'picked no tile', w.likes.length ? `likes ${cutAt(w.likes.join('; '), 160)}` : '', w.words ? `said “${cutAt(oneLine(w.words), 220)}”` : ''].filter(Boolean).join('. Also ')}`.replace(/([.!?])”$/, '$1”').replace(/([^.!?”]|[^.!?]”)$/, '$1.');
}
type Pick0 = { wishes?: Job['wishes'] };
/** Tile the customer named that was never settled: not in the catalogs, or one of several. In their own words, to ask them about; a mere description (“something green”) is no question. */
export const openPicks = (job: Pick0): string[] => (job.wishes?.picks ?? []).filter(p => p.state === 'missing' || p.state !== 'sure' && p.tiles.length > 0).map(calledPick);
/** The items that were surely picked, as product/item. */
export const pickedItems = (job: Pick0): Set<string> => new Set(job.wishes?.picks.flatMap(p => p.state === 'sure' ? p.tiles.map(t => `${t.product}/${t.item}`) : []));
export const itemKey = (p: Product, i: Item): string => `${p.id}/${idOf(i)}`;
