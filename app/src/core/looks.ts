// What a real tile looks like, in our own hand: worked out from words alone. The kind of tile, the name of its color, how its maker describes the finish, and
// the shade variation it states are facts; its picture is not used, copied or sampled. The same words always give the same look, and `from` says which words led to it,
// so that a person can see why a tile is drawn as it is and put it right. The colors of the words are our own judgment. Needs no browser and no 3D code.
import { lengthMm, type Item, type Product } from './catalog.ts';
import { finishSaid, SURFACES } from './finishes.ts';
import type { Material } from './job.ts';
import { averageOf, kindFor, kindNamed, motifColors, MOTIFS } from './motifs.ts';
import { TILE_COLORS } from './tileColors.ts';
import { lab } from './wear.ts';

export const TILE_KINDS = {
  marble: 'Veined marble', travertine: 'Layered travertine', limestone: 'Fine-grained limestone', slate: 'Split slate', stone: 'Cloudy stone', concrete: 'Troweled concrete', wood: 'Wood grain', cloth: 'Woven cloth',
  terrazzo: 'Terrazzo chips', speckled: 'Fine speckles', brick: 'Brick', handmade: 'Hand-made glaze', pebble: 'Smooth pebble', metal: 'Metal', glass: 'Glass', plain: 'Plain color',
} as const;
export type TileKind = keyof typeof TILE_KINDS;
type Face = Pick<Material, 'veins' | 'relief' | 'marks' | 'bumps' | 'motif'>;
export type TileLook = Face & {
  kind: TileKind; color: string; variation: number;
  /** It is sold with a pattern of its own, which is not what is drawn: one of ours of the same kind (`motif`), or none. */ standIn: boolean;
  /** Whether its name says a color. When not, `color` is a middle tone that stands for "not known". */ told: boolean;
  /** Which words led to what, to show beside it. */ from: { words: string; gave: string }[];
};

/** Words that are a color, or a thing everyone knows the color of. The longest match counts first. Judged by us from the words, not taken from any product. */
const COLORS: Record<string, string> = {
  white: '#f3f2ee', bianco: '#efeeea', bianca: '#efeeea', blanc: '#f1f0eb', grey: '#94948f', gray: '#94948f', grigio: '#97968f', gris: '#97968f', black: '#26272a', nero: '#232326', beige: '#d8c8ae', brown: '#6d4d38', blue: '#4b7096', green: '#5f7f63', red: '#a6322c', taupe: '#93857a', greige: '#b5aa9b',
  cream: '#efe5cf', creme: '#efe5cf', creamy: '#e9dcc0', ivory: '#ebe2cd', almond: '#e5d9c2', biscuit: '#e8dcc6', bone: '#e4dac7', linen: '#e8dfd0', chalk: '#efede7', gesso: '#eceae4', canvas: '#ebe6da', alabaster: '#ece8df', coconut: '#efe9dd', eggshell: '#efe7d6', oyster: '#d5d0c3', pearl: '#e6e3dc', opal: '#e1e6e4', shell: '#e9dccd', seashell: '#e9ddd0', lace: '#edeae3', rice: '#ece6d8', powder: '#e6e2dc', salt: '#e6e4df', sugar: '#f2f1ed', snow: '#f4f6f6', arctic: '#f2f5f5', frost: '#eaf0f1', ice: '#dfebee', icicle: '#e4eef0', glacier: '#d9e4e7', tusk: '#e6dcc8', magnolia: '#efe6dc', swan: '#eeeeea', feather: '#efeeea', talco: '#edebe5', cloud: '#e2e4e4', casper: '#eceeec', cameo: '#e8d8c9', petal: '#e5cfc9', bridal: '#f3f0ea', washed: '#e8e4da', cashmere: '#d9c9b8', porcelain: '#eff0ee', origami: '#f0eee7', milk: '#f3efe6', offwhite: '#ebe6da',
  fog: '#c4c7c6', mist: '#cdd3d3', misty: '#cdd3d3', vapor: '#d5d9d9', smoke: '#8b8c8c', smoky: '#77706b', smokey: '#8a8a89', smoked: '#a29e99', ash: '#b3b0a9', ashen: '#b5b2ac', ashgrey: '#aaa9a4', dove: '#b9b8b4', silver: '#c0c3c4', argento: '#c3c5c5', platinum: '#c9c9c5', steel: '#8b949b', mercury: '#a9aeb0', iron: '#5c5e60', nickel: '#a8a59e', pewter: '#8b8d8c', cement: '#a5a39d', concrete: '#a5a39d', koncrete: '#a5a39d', masonry: '#a19c94', stone: '#b1a899', pebble: '#a89f92', pebbles: '#a89f92', pebbl: '#a89f92', rock: '#8f8980', cliff: '#a39a8c', shale: '#6f7173', slate: '#5b646a', basalto: '#4c4d4f', basalt: '#4c4d4f', granite: '#8d8a87', graphite: '#4a4b4d', lead: '#6a6d70', storm: '#69737b', stormy: '#7b858b', thunder: '#5c6167', cavalry: '#6b6a5f', castlerock: '#8d8a83', armor: '#777b7e', chrome: '#c3c7c9', mineral: '#9d9d98', mink: '#8d7f77', pumice: '#c8c4bc', pomice: '#c8c4bc', suede: '#a39a90', driftwood: '#a4988a', drift: '#c5beb2', travertine: '#d8c6a8',
  charcoal: '#454648', carbon: '#38393b', coal: '#313234', anthracite: '#3c3f43', ebony: '#2b2725', obsidian: '#1f2023', pepper: '#4d4b49', ink: '#24272e', midnight: '#232b3c', night: '#272c38', nightfall: '#2c3142', shadow: '#5f6164', chalkboard: '#3b3f3e', tuxedo: '#262628', domino: '#2a2a2b', raven: '#26272b', jet: '#222225', volcanic: '#4d4a48', truffle: '#6a5a4f',
  sand: '#d6c3a1', sandy: '#d6c3a1', dune: '#cfbc9c', desert: '#c9ae88', beach: '#dccdb2', wheat: '#d8bf8e', rye: '#a98a5f', jute: '#c0a883', buff: '#d8c19a', buffstone: '#cfb891', fawn: '#c3a37d', camel: '#bd9569', tan: '#c4a57f', khaki: '#a99a77', putty: '#b7a98f', honey: '#c8994f', caramel: '#b57a42', latte: '#c5a582', butter: '#ecd9a2', cornsilk: '#eedfb3', straw: '#dcc689', maple: '#c8a06c', oak: '#b5925f', teak: '#9c6f42', pine: '#cfae7a', hickory: '#9c7650', elm: '#a88864', pecan: '#8c6240', walnut: '#5f4634', fir: '#9a7f63', cypress: '#7d7357', ash_wood: '#cbbda4', mahogany: '#6b3427', cherry: '#8b4430', chestnut: '#6b4431', birch: '#dcc9a6',
  chocolate: '#4d3527', cocoa: '#5a3f31', coffee: '#4b372b', noce: '#8a6748', nociolla: '#b08d68', espresso: '#3b2a22', mocha: '#6f5442', sepia: '#705138', umber: '#635147', brownberry: '#4b3530', soil: '#5b4a3e', earth: '#8b7355', earthy: '#94805f', mud: '#7c6a57', fango: '#7c6a57', clay: '#b07a5c', terra: '#a5674a', terracotta: '#b5653f', cotto: '#b4683f', brick: '#9e4e39', rust: '#9c4f2b', rustic: '#94714f', spice: '#a4532f', sienna: '#a4633d', sahara: '#cda877',
  gold: '#c39a45', golden: '#cda65b', brass: '#b8964f', bronze: '#7d603c', bronzed: '#86663f', copper: '#b06a40', mustard: '#c69a2f', saffron: '#dba033', amber: '#c9812f', ambra: '#c08444', ochre: '#c08a3c', ocra: '#c08a3c', sunflower: '#e8b92f', sunshine: '#efce57', marigold: '#e0a02d', yellow: '#e6c545', sun: '#e6b84a', lemon: '#ecd755',
  orange: '#d9702a', clementine: '#dd7a35', pumpkin: '#c4682b', peach: '#ecc3a3', coral: '#dd8068', salmon: '#dd9a85', blush: '#e2c0b6', pink: '#dfa9ab', rose: '#c98f8f', peony: '#d9a3aa', berry: '#7f3550', plum: '#5e3a56', currant: '#7b2935', bordeaux: '#5b1f2c', marsala: '#8a4a45', crimson: '#8f2433', wine: '#5e2230', purple: '#5d4679', violet: '#6e5a92', lilac: '#b7a6c9', lavender: '#b9b0cf', morganite: '#e4c0b1',
  navy: '#26364f', naval: '#2b3d56', nautical: '#2c4a6b', indigo: '#323b63', cobalt: '#24509a', cobalto: '#2b539a', sapphire: '#24497f', azurite: '#28568f', ocean: '#33617f', sea: '#6d9ba0', aegean: '#3f6f92', lagoon: '#3f9aa6', aqua: '#8cc5c6', aquamarine: '#86c4bd', turquoise: '#43a6a4', turkish: '#4a93a0', teal: '#2f7277', peacock: '#17626d', cerulean: '#3f86ac', sky: '#a9c7d9', azure: '#5b97c6', celestite: '#b9cedb', celestine: '#b5c9d5', angelite: '#a9b9d0', bluegrass: '#4f7f86', bluestone: '#5d6b76', waterfall: '#a9c3c6', water: '#a8c4c7', rain: '#a3b5bc', winter: '#c3d1d9', spa: '#bcd3cc', denim: '#4d6787', twilight: '#5b6079', galaxy: '#2c3140', reef: '#4d9793', horizon: '#a8bfcb', tide: '#6f9aa4', cyclade: '#3e78a8',
  sage: '#a3ac91', sequoia: '#7b4a35', olive: '#75734a', moss: '#6d7549', forest: '#2f4a3a', emerald: '#1f6b51', jade: '#5f9f84', mint: '#bcd9c6', lime: '#a9c14c', fern: '#6c8a59', ivy: '#3d5a41', juniper: '#3f5b50', aloe: '#9fb59b', willow: '#a4ab88', succulent: '#8aa285', herbal: '#8c9a78', prairie: '#b3a572', verdelite: '#4b7f60', malachite: '#1f6a50', jasper: '#9a4a37', eucalyptus: '#97aa9b', pistachio: '#b7c493',
  carrara: '#e9e9e7', calacatta: '#f1f0ec', thassos: '#f5f6f5', volakas: '#e9e7e2', dolomiti: '#ecebe7', bardiglio: '#7d828a', marfil: '#e4d4b8', palissandro: '#b9b1a6', statuary: '#f2f2f0', statue: '#efeeea', saran: '#eceae5', mirror: '#aab0b2', chenille: '#e6e2d8', macaron: '#e2d0bd', blonde: '#d9c096', palomino: '#c8a372', cremello: '#ead9c0', artisan_brown: '#6b4a37', natural: '#c7b497', persimmon: '#cf6a3a', metallic: '#a7a9aa', antiqued: '#8f7a55',
  // Italian and French, which makers like for their colors, and a few more things everyone knows the color of.
  blu: '#3d5f8c', bleu: '#4b7096', noir: '#232326', crema: '#e9dcc2', lana: '#e6dfd0', cielo: '#a9c7d9', bosco: '#3f5a45', carbone: '#38393b', argilla: '#b07a5c', petrolio: '#1f4f5a', salvia: '#a3ac91', turchese: '#43a6a4', laguna: '#3f9aa6', arabescato: '#efeeea', calacata: '#f1f0ec', calcatta: '#f1f0ec', avorio: '#ebe2cd', talc: '#edebe5', emperador: '#6f5644',
  cafe: '#6f5442', vanilla: '#eee0c0', champagne: '#d9c9a8', syrah: '#4e2230', ginger: '#b9814a', nutmeg: '#8a5f3c', tangerine: '#e07f35', rattan: '#b8946a', cotton: '#efece4', lichen: '#a9ab94', artichoke: '#8d9275', bark: '#6a5442', boulder: '#8f8980', stucco: '#d8cfc0', saddle: '#8b5e3c',
  // Horses, whose coats have set colors.
  roan: '#76818e', grullo: '#8f8578',
};
/** Words that push a color: lightness and strength in CIE Lab. */
const PUSH: Record<string, [light: number, strong: number]> = { light: [13, 0.85], pale: [16, 0.6], soft: [6, 0.75], dark: [-17, 1], drk: [-17, 1], deep: [-13, 1.15], brilliant: [3, 1.2], bright: [5, 1.25], electric: [2, 1.6], weathered: [-3, 0.7], aged: [-4, 0.85], distressed: [-4, 0.85], multi: [0, 1], pristine: [2, 0.9], medium: [0, 1], jewel: [-8, 1.1], warm: [2, 1], cool: [2, 1], whisper: [14, 0.6], winter: [6, 0.8] };
/** Names of color that only lean another one: "Desert Gray" is a gray. */
const BASES = new Set(['white', 'grey', 'gray', 'black', 'beige', 'brown', 'blue', 'green', 'red', 'taupe', 'greige', 'cream', 'ivory', 'yellow', 'orange', 'purple', 'pink', 'teal', 'gold', 'bianco', 'grigio', 'nero', 'blanc', 'gris']);
/** Names of places, series and patterns that hold a color word but are not one. */
/** Metals name the veins of a marble, not its ground: "Calacatta Gold". */
const MARBLES = /^(calacatt?a|carrara|statuary|thassos|volakas)$/, METALS = /^(gold|golden|brass|bronze|copper|silver|topaz)$/;
const NOT_COLORS = /\b(color wheel|colou?r|earth tide|sand and stone|slate attache|pebble oasis|continental slate|crystal shores|marble attache|penny|mother pearl|saddle brook|sleigh creek|willow bend|linden point|cove creek|emerson wood|ayers rock|white oak|ice cream|rigid clay|mizuya clay|brickwork|emerald city|golden gate)\b/g;

/** Out of CIE Lab again, held to what a screen can show. */
export function hexOf([l, a, b]: readonly number[]): string {
  const fy = (l + 16) / 116, back = (t: number) => t > 6 / 29 ? t ** 3 : 3 * (6 / 29) ** 2 * (t - 4 / 29), x = 0.95047 * back(fy + a / 500), y = back(fy), z = 1.08883 * back(fy - b / 200);
  return `#${[3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z].map(v => Math.min(1, Math.max(0, v))).map(v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')}`;
}
export const shift = (hex: string, light: number, strong = 1, warm = 0): string => { const [l, a, b] = lab(hex); return hexOf([Math.min(98, Math.max(4, l + light)), a * strong + warm * 0.25, b * strong + warm]); };

/** Another color for a tile that has a pattern: its markings move along, so that they stay as light or dark against it as they were. */
export function recolored(m: Pick<Material, 'color' | 'veins'>, color: string): Pick<Material, 'color' | 'veins'> {
  const [from, to, mark] = [lab(m.color), lab(color), lab(m.veins.color)];
  return { color, veins: { ...m.veins, color: hexOf([Math.min(98, Math.max(4, mark[0] + to[0] - from[0])), mark[1] + to[1] - from[1], mark[2] + to[2] - from[2]]) } };
}

const wordsOf = (s: string) => s.toLowerCase().replace(/\boff[- ]white\b/g, 'offwhite').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(NOT_COLORS, ' ').split(/[^a-z]+/).filter(Boolean);
/** The color a name says, and the second one of a blend such as "Biscuit/Black Dot". Null when it says none: "Zion" is a place, not a color. */
export function colorSaid(name: string, wood = false): { color: string; second: string | null; words: string } | null {
  const parts = name.split(/\s*(?:\/|\band\b|&|\bet\b)\s*/i).filter(Boolean), all: { color: string; words: string }[] = [];
  let loose: [number, number, number] = [0, 1, 0]; const pushed: string[] = [];
  for (const part of parts) {
    const words = wordsOf(part), hits = words.flatMap(w => { const c = wood && w === 'ash' ? COLORS.ash_wood : wood && w === 'natural' ? COLORS.oak : COLORS[w]; return c ? [{ w, c }] : []; });
    let push: [number, number, number] = [0, 1, 0]; const by: string[] = [];
    for (const w of words) { const p = PUSH[w]; if (!p || hits.length === 1 && hits[0].w === w) continue; push = [push[0] + p[0], push[1] * p[1], push[2] + (w === 'warm' ? 6 : w === 'cool' ? -5 : 0)]; by.push(w); }
    if (!hits.length) { loose = push; pushed.push(...by); continue; }
    // "Dove Grey": the plain color counts most, the other leans it. Several plain ones in a row, "Beige Red Green Black", are a mix: the first is the ground.
    const plain = hits.filter(h => BASES.has(h.w)), lean = hits.filter(h => !BASES.has(h.w));
    if (plain.length > 1 && (!lean.length || hits[0].w === 'arctic')) { all.push(...plain.map(h => ({ color: h.c, words: h.w }))); continue; }
    const ground = lean.find(h => MARBLES.test(h.w)), metal = ground && hits.find(h => METALS.test(h.w)); if (ground && metal) { all.push({ color: ground.c, words: ground.w }, { color: metal.c, words: metal.w }); continue; }
    // White and black stay white and black, whatever leans them; a gray or a brown is moved further.
    const base = plain.at(-1), own = base && /white|blanc|bianco|black|nero/.test(base.w) ? 0.85 : 0.6, share = base && lean.length ? [[base, own], [lean[0], 1 - own]] as const : base ? [[base, 1]] as const : lean.slice(0, 2).map(h => [h, 1 / Math.min(2, lean.length)] as const), mixed = [0, 1, 2].map(i => share.reduce((t, [h, k]) => t + k * lab(h.c)[i], 0));
    all.push({ color: shift(hexOf(mixed), ...push), words: [...by, ...share.map(([h]) => h.w).sort((a, b) => words.indexOf(a) - words.indexOf(b))].join(' ') });
  }
  if (!all.length) return pushed.some(w => w === 'warm' || w === 'cool') ? { color: shift('#c9c5bc', loose[0], loose[1], loose[2]), second: null, words: pushed.join(' ') } : null;
  return { color: all[0].color, second: all[1]?.color ?? null, words: all.map(x => x.words).join(' and ').replaceAll('offwhite', 'off white') };
}

/** What a tile is made to look like, by the words of its maker. The first that fits counts; the words that led there are kept. */
const KIND_RULES: [TileKind, RegExp][] = [
  ['pebble', /\bpebbles?\b/], ['wood', /\bwood(?:en)?[- ]look\b|\bplank\b|\bhardwood\b/], ['terrazzo', /\bterrazzo\b|\bpalladiana\b/], ['speckled', /\bspeckle[ds]?\b|\bgranite\b/], ['travertine', /\btravertine\b|\bstria\b|\bvein[- ]cut\b/],
  ['slate', /\bslate\b|\bcleft\b|\bbluestone\b|(?<!\bveined )\bquartzite\b/], ['limestone', /\blimestone\b|\bsandstone\b|\bhaddonstone\b|\bsand and stone\b/], ['brick', /\bbrickwork\b|\bbrick[- ]look\b|\bthin brick\b/], ['metal', /\bmetal(?:lic)?\b|\bantiqued brass\b/],
  ['cloth', /\bfabric\b|\blinen\b|\btextile\b|\btweed\b/], ['marble', /\bmarbled?\b|\bveined quartzite\b|\bcarrara\b|\bcalacatt?a\b|\barabescato\b|\bthassos\b|\bstatuary\b|\bpalissandro\b|\bdolomiti\b|\bonyx\b/], ['concrete', /\bconcrete\b|\bcement\b|\bplaster\b/],
  ['handmade', /\bhand-?(?:made|crafted)\b|\bundulated?\b|\bzellige\b|\bwavy\b|\bartisanal\b|\bcotto look\b/], ['stone', /\bstone[- ]look\b|\bstone\b(?! color)/],
];
/** The neutral middle tone that stands in where a name says no color, for each kind. */
const UNTOLD: Partial<Record<TileKind, string>> = { marble: '#dcdad5', wood: '#a88b69', travertine: '#cfc0a7', slate: '#74777a', limestone: '#cdc3b1', concrete: '#a9a7a2', stone: '#b9b2a6', brick: '#a0614a', metal: '#a5a49f', glass: '#c3cfce', pebble: '#aaa296' };
/** Light to dark from tile to tile, in percent, for the four grades a maker states. How much each grade means in numbers is our own judgment: the grades are words. */
const GRADES: Record<string, number> = { 1: 1.5, 2: 4, 3: 8, 4: 14 };

/** The same for glaze of high variation and for hand-made glaze, whose tiles differ far more to the eye: how much darker the darkest of a box is than its color, in percent. Our own judgment, as
 *  is that of zellige, the most uneven of all; `none` where the page states no grade. */
const GLAZES: Record<string, number> = { 1: 1.5, 2: 5, 3: 14, 4: 21, none: 10, zellige: 16 }, MOST_UNEVEN = 30;
/** How a glaze varies: from tile to tile by its grade, and more where the picture it was read from shows light and dark (`spread`, L*); and within a tile, where it pools (`veins`, `view/slab.ts`).
 *  Low variation stated by its maker stays low. */
export function glazeOf(color: string, grade: string, spread: number): { variation: number; clouds: number; pool: string } {
  const [l] = lab(color), base = GLAZES[grade], shown = spread < MIXED ? 100 * spread / 2 / (l + 8) : 0, variation = Math.round(grade === '1' ? base : Math.min(MOST_UNEVEN, Math.max(base, 0.6 * base + 0.8 * shown)));
  // Dark glaze is drawn from its thin places and light glaze from its thick ones: either way there is room to go.
  const deep = Math.min(grade === '1' ? 9 : 9 + variation * 0.7, l < 30 ? 4 + l * 0.5 : l - 8) * (l > 80 ? Math.max(0.35, 1 - (l - 80) / 18) /* white shows every shade */ : 1);
  return { variation: grade === '1' ? base : variation, clouds: 60, pool: l < 30 ? shift(color, deep, 1.1, 1) : shift(color, -deep, 1 + deep / 70) };
}

/** Marbles that everyone in the trade knows by how they are veined. How strong and how far apart is our own judgment. */
const DRIFTING = /carrara|bardiglio|venatino/i, BOLD = /cala?catt?a|statuar/i;
/** Veined stone differs from piece to piece by its veins far more than by its ground, so little of its grade goes to the shade. Our own judgment. */
const GROUND_SHARE = 0.35;

/** Markings and relief of each kind on a face of this color. `long` is the long side of one piece (mm): markings of a small piece are finer than those of a slab.
 *  `called` is the name of its color: some marbles are known for the way they are veined. */
export function faceOf(kind: TileKind, color: string, second: string | null, face: Material['finish'], long: number, lively: number, called = ''): Face {
  const [l] = lab(color), dark = l < 45, small = Math.min(1, Math.max(0.35, long / 300)), flat = { height: 0, spacing: 40 }, k = 0.75 + Math.min(14, lively) / 16;
  const veins = (amount: number, clouds: number, spacing: number, mark: string) => ({ amount: Math.min(95, Math.round(amount * k)), clouds: Math.min(80, Math.round(clouds * k)), spacing: Math.round(Math.max(2, spacing) * 10) / 10, color: second ?? mark });
  const rough = face === 'textured';
  switch (kind) {
    case 'marble': {
      // Gray drift with fine veins close together, or a few bold ones on a clean ground. Any other lies between the two.
      const mark = dark ? shift(color, 52, 0.5) : l > 88 ? shift(color, -38, 1, 1) : shift(color, -26, 1), [amount, clouds, apart] = DRIFTING.test(called) ? [46, 42, 115] : BOLD.test(called) ? [88, 24, 290] : [72, 32, 170];
      return { veins: veins(amount, dark ? 7 : clouds, apart * small, mark), relief: flat };
    }
    case 'travertine': return { marks: 'layers', veins: veins(38, 30, 34 * small, dark ? shift(color, 22) : shift(color, -21, 1.05)), relief: rough ? { height: 0.6, spacing: 40 } : flat };
    case 'limestone': return { marks: 'chips', veins: veins(30, 24, 3.4, dark ? shift(color, 18) : shift(color, -17, 1.2)), relief: rough ? { height: 0.8, spacing: 35 } : flat };
    case 'slate': return { marks: 'cleft', veins: veins(58, 26, 120 * small, second ?? (dark ? shift(color, 15, 0.55) : shift(color, -20, 0.7))), relief: { height: rough ? 2 : 1.1, spacing: 60 } };
    case 'stone': return { veins: veins(20, 46, 75 * small, dark ? shift(color, 20) : shift(color, -20, 1.15)), relief: rough ? { height: 1.1, spacing: 45 } : flat };
    case 'concrete': return { marks: 'trowel', veins: veins(24, 40, 230 * small, dark ? shift(color, 13) : shift(color, -13)), relief: rough ? { height: 0.5, spacing: 18 } : flat };
    case 'wood': return { marks: 'wood', veins: veins(66, 22, 26, dark ? shift(color, -15, 1) : shift(color, -27, 1.15, 2)), relief: { height: rough ? 0.8 : 0.35, spacing: 9 }, bumps: 'grain' };
    case 'cloth': return { marks: 'cloth', veins: veins(46, 8, 3.2, dark ? shift(color, 22) : shift(color, -20)), relief: { height: 0.15, spacing: 3.2 }, bumps: 'weave' };
    case 'terrazzo': return { marks: 'chips', veins: veins(80, 0, 17, dark ? shift(color, 48, 0.7) : shift(color, -36, 1.2)), relief: flat };
    case 'speckled': return { marks: 'chips', veins: veins(48, 0, 2.2, dark ? shift(color, 40, 0.7) : shift(color, -36, 1)), relief: flat };
    case 'brick': return { veins: veins(0 /* it is fired clay: veins that run one way would look like wood */, 45, 44, shift(color, -13, 0.8)), relief: { height: 0.8, spacing: 17 } };
    case 'handmade': return { veins: veins(0, 34, 45 * small + 15, dark ? shift(color, 14, 1.2) : shift(color, -15, 1.4)), relief: { height: 0.9, spacing: 55 } };
    case 'pebble': return { veins: veins(26, 40, 45, dark ? shift(color, 22) : shift(color, -22)), relief: { height: 1.2, spacing: 60 } };
    case 'metal': return { marks: 'layers', veins: veins(30, 10, 2.5, shift(color, dark ? 16 : -14)), relief: flat };
    case 'glass': return { veins: veins(0, 10, 90, shift(color, -9, 1.3)), relief: { height: 0.15, spacing: 80 } };
    case 'plain': return { veins: { ...veins(0, 0, 60, shift(color, -14)) }, relief: rough ? { height: 0.5, spacing: 12 } : flat };
  }
}

/** Stacked stone is split rock, where "blue" or "gold" is a cast over gray and never the color of a glaze: this much of its strength is left. Our own judgment. */
const LEDGER = /\bledger\b|\bsplit[- ]?face\b|\bstacked stone\b/, QUIET = 0.22;
/** Relief that a design word names. Ribs run along the long side, as we draw it; the page rarely says which way. */
const RELIEFS: [RegExp, NonNullable<Material['bumps']>, number, number][] = [
  [LEDGER, 'ledger', 14, 32] /* first: “3D wave stacked stone” is a ledger panel */, [/\b(?:reverse )?flute[ds]?\b|\bfluted\b|\bribbed\b|\bridge\b|\bcrosstread\b|\blinear matte\b|\bstream\b/, 'flutes', 2.2, 22], [/\bwave\b|\bwave crest\b|\bfrequency\b/, 'waves', 3, 50], [/\bbevel(?:ed)?\b/, 'bevel', 2.5, 11], [/\bcushion(?:ed)?\b|\bpillow(?:ed)?\b/, 'cushion', 1.5, 8], [/\bpyramid\b|\bapex\b|\bstar\b/, 'pyramid', 3, 40], [/\bwoven\b|\bweave\b/, 'weave', 1, 14], [/\b(?:reverse )?dots?\b|\bcircle\b/, 'dots', 0.4, 34],
];
/** How high and how far apart each form usually is (mm): a start, to be put right by the tile in hand. */
export const USUAL_RELIEF: Record<NonNullable<Material['bumps']> | 'uneven', Material['relief']> = { ...Object.fromEntries(RELIEFS.map(([, form, height, spacing]) => [form, { height, spacing }])) as Record<NonNullable<Material['bumps']>, Material['relief']>, grain: { height: 0.3, spacing: 20 }, uneven: { height: 1, spacing: 40 } };

/** One color of a series, whatever the size, shape or finish. */
export const colorKey = (p: Product, i: Item): string => `${p.maker}/${p.name.split(',')[0]}/${i.name.split(',')[0].replace(/^matte /i, '')}`.toLowerCase();
/** The looks the user has put right, by `colorKey`: from tiles kept in their library (`withLooks` in products.ts). */
const corrected = new Map<string, Face & { color: string; variation: number }>();
export function correct(all: Map<string, Face & { color: string; variation: number }>): void { corrected.clear(); for (const [k, v] of all) corrected.set(k, v); }

/** Lighter and darker than this in one picture (L*) is glare on a glaze or several colors side by side, and an average of them is no color of the tile. */
const MIXED = 35;
/** Swatches print black as no light at all (L* 0); the blackest glaze still gives back about this much. Our own judgment. */
const DARKEST = 9;
/** The average color of its maker's picture (tileColors.ts), where one was read. It goes before the name: “Galaxy” is a blue and “Reef” a mossy green. */
export function photographed(key: string): { color: string; mixed: boolean; spread: number } | null { const at = key.lastIndexOf('/'), c = TILE_COLORS[key.slice(0, at)]?.[key.slice(at + 1)]?.split(','); return c ? { color: lab(c[0])[0] < DARKEST ? shift(c[0], DARKEST - lab(c[0])[0]) : c[0], mixed: +c[1] >= MIXED, spread: +c[1] } : null; }
/** How a tile is drawn: as the user set it, or else from its words. Null for anything that is not a tile. */
export function tileLookOf(p: Product, i: Item): TileLook | null {
  const words = lookFromWords(p, i), own = words && corrected.get(colorKey(p, i));
  return own ? { kind: words.kind, told: true, standIn: words.standIn, from: [{ words: 'your library', gave: 'the color and pattern you set for it' }], ...own } : words;
}
/** What a fact says of one color or size. Where they differ within a product, it names them: "Cobalt, Indigo: blue; Jade: green". */
function factFor(p: Product, label: string, i: Item): string | undefined {
  const told = p.facts.find(f => f.label === label)?.value; if (!told?.includes(': ') || /^V[1-4]: /.test(told)) return told; // “V3: High”
  return told.split('; ').map(s => s.split(': ')).find(([names]) => names.split(', ').some(n => i.name.split(', ').includes(n)))?.[1];
}
export function lookFromWords(p: Product, i: Item): TileLook | null {
  if (p.kind !== 'tile' && p.kind !== 'mosaic') return null;
  const called = i.name.split(',')[0], text = `${p.name}. ${called}. ${p.about}`.toLowerCase(), design = p.name.split(', ').slice(1).join(', ').toLowerCase(), from: TileLook['from'] = [];
  // Where the name says what the tile looks like, a color called Pebble, Granite or Slate does not make it another material.
  const stated = /\b(?:wood|stone|marble|concrete|limestone|travertine|slate|quartzite|cotto|fabric|onyx) look\b|\bterrazzo\b/.test(design);
  // "Octagon / dot" and "circle" name the shape of the piece on a sheet, not a relief.
  const rule = KIND_RULES.find(([k, r]) => r.test(stated ? design : text) && !(k === 'handmade' && p.body === 'glass') && !(k === 'cloth' && /\b(?:marble|stone) look\b/.test(design)) /* a color called Linen */), kind: TileKind = p.body === 'glass' && !(rule && ['metal'].includes(rule[0])) ? 'glass' : rule?.[0] ?? 'plain';
  from.push(rule && kind === rule[0] ? { words: rule[1].exec(stated ? design : text)![0], gave: TILE_KINDS[kind].toLowerCase() } : { words: kind === 'glass' ? 'glass' : 'nothing about a pattern', gave: TILE_KINDS[kind].toLowerCase() });
  // Some makers say the main color. It leads where the name has no plain color (“Zanzibar”: blue), and the name leans it: a beige called “Saddle” is a browner beige.
  const wood = kind === 'wood', main = factFor(p, 'Main color', i), leads = !!main && !wordsOf(called).some(w => BASES.has(w) || MARBLES.test(w)) && !!colorSaid(main, wood), heard = (leads ? colorSaid(`${called.replace(/\s*(?:\/|&|\band\b)\s*/gi, ' ')} ${main}`, wood) : null) ?? colorSaid(called, wood) ?? (/^(honed|polished|tumbled|filled|matte|glossy|satin|mixed)/i.test(called) ? colorSaid(p.name.split(',')[0], wood) : null),
    // "Golden Reverie" is no gold tile: a metal alone names the veins of a marble, and says nothing about its ground. A second color only shows where the kind has a place for it.
    metal = kind === 'marble' && heard && METALS.test(heard.words) ? heard : null, said = metal ? null : heard, seen = photographed(colorKey(p, i)), photo = seen && !(seen.mixed && said && kind !== 'marble') ? seen.color : null, split = p.body === 'stone' && p.kind === 'tile' && LEDGER.test(design), color = photo ?? (split && said ? shift(said.color, 0, QUIET) : said?.color ?? UNTOLD[kind] ?? '#c9c5bc'), second = metal?.color ?? (['marble', 'slate', 'terrazzo', 'speckled', 'handmade'].includes(kind) ? said?.second ?? null : null);
  if (metal) from.push({ words: metal.words, gave: 'the color of its veins' });
  from.push(photo ? { words: 'the picture on its maker’s page', gave: 'its color, as one average' } : said ? { words: said.words, gave: leads ? 'its color, led by the main color on its page' : 'its color' } : { words: `“${called}”`, gave: 'no color: a middle tone stands in until you set it' });
  const shade = factFor(p, 'Shade variation', i), grade = /V([1-4])/.exec(shade ?? '')?.[1], shine = finishSaid(p), uneven = p.face === 'gloss' && p.body !== 'stone' && (kind === 'handmade' || kind === 'plain' && +(grade ?? 0) > 2 && (shine.surface === 'glazed' || shine.surface === 'handmade')) ? glazeOf(color, grade ?? (/zellige/.test(text) ? 'zellige' : 'none'), seen?.spread ?? 0) : null, variation = uneven ? uneven.variation : grade ? GRADES[grade] * (kind === 'marble' ? GROUND_SHARE : 1) : kind === 'plain' || kind === 'glass' ? 2 : 5;
  if (grade) from.push({ words: shade!, gave: `${uneven ? 'up to ' : ''}${Math.round(variation * 10) / 10}% lighter or darker from piece to piece${kind === 'marble' ? ', and other veins on each' : ''}` });
  const finish = p.face || 'matte', long = i.size ? Math.max(...i.size.map(s => s ? lengthMm(s) : 0)) || 300 : 300;
  const face = faceOf(kind, color, second, finish, p.kind === 'mosaic' ? Math.min(long, 100) : long, grade ? GRADES[grade] : 5, called), bump = p.kind === 'tile' ? RELIEFS.find(([r, form]) => r.test(design) && !(form === 'pyramid' && p.shape === 'other') /* a star by its outline */) : undefined;
  if (bump) { from.push({ words: bump[0].exec(design)![0], gave: BUMP_WORDS[bump[1]] }); Object.assign(face, { bumps: bump[1], relief: { height: bump[2], spacing: bump[3] } }); }
  // The stones of a panel differ from each other (`view/shaped.ts`); patches or veins that run on over them would look painted.
  if (split) { delete face.marks; face.veins = { ...face.veins, amount: 0, clouds: 26, spacing: 55 }; }
  if (uneven) { face.veins = { ...face.veins, clouds: uneven.clouds, spacing: Math.max(24, face.veins.spacing), color: second ?? uneven.pool }; if (!grade || uneven.variation > GLAZES[grade]) from.push({ words: seen && uneven.variation > GLAZES[grade ?? 'none'] && seen.spread < MIXED && !/zellige/.test(text) ? 'light and dark in the picture on its maker’s page' : TILE_KINDS[kind].toLowerCase(), gave: `up to ${uneven.variation}% lighter or darker from piece to piece` }); }
  if (shine.surface) from.push({ words: shine.words, gave: `the surface “${SURFACES[shine.surface].name.toLowerCase()}”` });
  else if (shine.unread) from.push({ words: shine.unread, gave: `no one finish the app knows: drawn ${finish === 'gloss' ? 'glossy' : finish}, and to be compared with a sample` });
  const pattern = PATTERNED.exec(kind === 'wood' ? design : `${p.name} ${called}` /* a wood called Prism has no prisms */)?.[0] ?? PRINTED.exec(design)?.[0] ?? (p.kind === 'tile' && seen && seen.spread >= TWO_COLORS ? FIGURED.exec(called)?.[0] : undefined), motif = pattern ? ownMotif(p, i, pattern, kind, seen, main) : null;
  if (!motif) { if (pattern) from.push({ words: pattern.toLowerCase(), gave: 'a pattern of its maker’s own, which is not drawn: this is a stand-in without it' }); return { kind, color, standIn: !!pattern, told: !!(photo ?? said), variation, from, ...face }; }
  // Its face is that of the ground: markings of stone under a printed pattern would only cloud it.
  const plain = faceOf('plain', motif.colors[0], null, finish === 'textured' ? 'matte' : finish, long, 5), average = averageOf(motif, { shape: p.shape === 'hexagon' ? 'hexagon' : 'rectangle', size: sizeOf(i) });
  return { kind, color: average, standIn: true, told: !!(seen ?? said), variation, from: [...from.filter(f => !/its color|no color/.test(f.gave)), { words: motif.from, gave: motif.gave }, { words: motif.words, gave: `${motif.named ? '' : 'a kind its name does not say. '}In place of a pattern of its maker’s own: our own drawing, ${MOTIFS[motif.kind].name}, not its maker’s` }], ...plain, motif: { kind: motif.kind, colors: motif.colors } };
}
const sizeOf = (i: Item): [number, number] => { const [a, b] = i.size ?? [null, null], w = a ? lengthMm(a) : 200, h = b ? lengthMm(b) : w; return [w, h]; };
/** A picture whose light and dark lie this far apart (L*) shows more than one color. Our own judgment. */
const TWO_COLORS = 25, FIGURED = /\b(?:petal|weave|frame|convex)\b/i;
/** A motif of ours for a tile with a pattern: of the kind its words name, else one that patterned cement tile is known for, always the same for the same name. Null where we have none that would be fair:
 *  loose shapes, marble and slate, whose words name veins or cuts, and names of things we do not draw. */
function ownMotif(p: Product, i: Item, pattern: string, kind: TileKind, seen: ReturnType<typeof photographed>, main: string | undefined) {
  if (p.kind !== 'tile' || p.shape === 'other' || !i.size || p.body === 'stone' || p.body === 'glass' || kind === 'slate' || /cobblestone/i.test(pattern) || kind === 'marble' && (seen?.spread ?? 0) < TWO_COLORS && /arabesque|deco/i.test(pattern)) return null;
  const called = i.name.split(',')[0], text = `${p.name.split(',').slice(1).join(' ')} ${called}`, named = kindNamed(text), chosen = named?.kind ?? kindFor(called.replace(/^(?:cool|warm|matte)\s/i, '')), shape = p.shape === 'hexagon' ? 'hexagon' as const : 'rectangle' as const;
  // The colors in its name. One that is sold plain in the same series has that color.
  const series = `${p.maker}/${p.name.split(',')[0]}/`.toLowerCase(), hues = (t: string) => t.toLowerCase().replace(/\b(?:cool|warm|blend|matte|sun|petal|leaf|clover|lily)\b/g, ' ').split(/[^a-z]+/).filter(w => w && COLORS[w] && !(named && named.words.includes(w))), byName = hues(called), words = byName.length ? byName : hues(main ?? ''), said = [...new Set(words)].map(w => { const x = photographed(series + w); return x && x.spread < 15 ? x.color : COLORS[w]; });
  return { kind: chosen, named: !!named, words: (named?.words ?? pattern).toLowerCase(), from: words.length ? words.join(' and ') : 'the picture on its maker’s page', ...((x: ReturnType<typeof motifColors>) => byName.length || !words.length ? x : { ...x, gave: x.gave.replace('its name says', 'is the main color on its page') })(motifColors(chosen, { shape, size: sizeOf(i) }, said, seen, p.face === 'textured' || /ripple/i.test(pattern), ['white', 'bianco'].map(w => photographed(series + w)).find(x => x && x.spread < 15)?.color)) };
}
/** Names of printed or molded patterns that are the maker's own. They are not imitated: the tile gets a pattern of ours of the same kind (motifs.ts), or is drawn without. */
const PATTERNED = /\b(?:deco|encaustic|cube (?:negative|positive)|multiplex|sun (?:green|marsala)|honeycomb|plot|run ?up|target|asanoha|quilt|circolo|figura|fiore|petalo|rombo|piazza|sole|prism|arabesque|geometric|kaleidoscope|lattice|trellis|pinwheel|cobblestone|half moon|abstract|botanical|argyle|lumia leaf)\b/i;
/** The same, but only where the maker's word for the design says so: “Monarch” or “Lily” can also be a color. */
const PRINTED = /\b(?:birdseye|double diamond|kaleido|parisi?an|plaid|starlit|stella|peak|clover|lily|monarch|chalet|croix|fleur-de-lis|fresco|aziza|crescent|triangle(?= matte| glossy)|ripple mix)\b/;
export const BUMP_WORDS: Record<NonNullable<Material['bumps']>, string> = { flutes: 'ribs along its length', waves: 'waves', bevel: 'beveled edges round a flat field', cushion: 'edges rounded like a cushion', pyramid: 'a low pyramid, a stand-in of our own for its pattern', ledger: 'stacked stones of uneven depth', weave: 'a woven relief, our own', dots: 'raised rounds, a stand-in of our own for its pattern', grain: 'a brushed grain' };
/** For a screen or an answer: what the look is and where it comes from. */
export const LIKENESS = 'Our own likeness, made from words and at most one average color, not the maker’s picture. Check color and pattern on a real sample.';
export const lookWords = (l: TileLook): string => `${TILE_KINDS[l.kind]}: ${l.from.map(f => `${f.words} → ${f.gave}`).join('; ')}`;
