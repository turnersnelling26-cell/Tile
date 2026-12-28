// The first round of a design session: six finished designs of one space, from quiet to bold, each of another kind and in another color, from tile of the catalog.
//
// They are starts. What goes into them follows what the owner's customers liked (docs/DESIGNING.md): the tile itself laid well, a familiar shape with a grout one can see,
// a gradient of small tile with many steps, two tiles that belong together, relief in one color, one deep color. No figures are made up here. Who designs looks at them, names them and goes on.
// The rest of the room (shower floor, niche, curb, floor, metal) is chosen by core/roomIdea.ts; which tile may lie where, by core/suggest.ts. The same job gives the same six; `seed` and `not` give others.
import { addChoice, changeChoice, openChoice } from './choices.ts';
import { makersJoint, materialWarnings, narrowPieces } from './checks.ts';
import { clearNiche } from './clearNiche.ts';
import { compose } from './compose.ts';
import { tryLayout } from './findings.ts';
import { groutLineFor, isGray, refusesGray, sealantToMatch, takesJoint } from './grouts.ts';
import { resize } from './fitted.ts';
import { bounds } from './geometry.ts';
import { USUAL_PAINT, type FieldLayer, type Job, type Material, type Surface } from './job.ts';
import { largestCuts } from './largest.ts';
import { cover, type Cover } from './lay.ts';
import { colorKey, hexOf, photographed } from './looks.ts';
import { itemKey, pickedItems } from './picks.ts';
import type { Product } from './catalog.ts';
import { useProduct, type Catalog } from './products.ts';
import { withKitchen, withMetal, withTrim } from './roundRoom.ts';
import { withoutKitchen } from './saidParts.ts';
import { hearWishes, ofTile } from './saidWishes.ts';
import { askedMetal, carry, leadOf, metalOf, restOf, tileWords, type Carried, type Carry } from './roomIdea.ts';
import { candidates, CHIPS, placesOf, suits, type Cand } from './suggest.ts';
import { toRoom } from './surface.ts';
import { inches } from './units.ts';
import { patternWords } from './words.ts';
import { colorGap, joining, lab } from './wear.ts';

export class RoundError extends Error {}

// ---- Colors, by the words of the customer ----
/** A color from deep to pale, and one beside it for the design that steps out of line. Our own values, near glazes that are really sold. */
type Hue = { said: RegExp; name: string; deep: string; mid: string; soft: string; beside: string };
const HUES = {
  green: { said: /\b(green|sage|olive|moss|forest|emerald|eucalyptus|fern|garden|jade|leaf|plants?)/, name: 'green', deep: '#2f4f40', mid: '#5c7f68', soft: '#a3b19c', beside: '#2d5f66' },
  teal: { said: /\b(teal|petrol|turquoise|aqua|lagoon|peacock)/, name: 'blue-green', deep: '#1d4a58', mid: '#3f6f78', soft: '#a5bdba', beside: '#3f6350' },
  blue: { said: /\b(blue|navy|indigo|ocean|sea|coast\w*|beach|denim|sky|water)/, name: 'blue', deep: '#1f3f58', mid: '#56809c', soft: '#a4bac6', beside: '#2d5f66' },
  clay: { said: /\b(terra ?cotta|clay|rust|orange|copper|brick|caramel|mediterranean|spanish|adobe|earth\w*)/, name: 'clay', deep: '#8f5a3e', mid: '#ae7a58', soft: '#d3ae90', beside: '#c39355' },
  gold: { said: /\b(yellow|gold(?:en)?|honey|ochre|mustard|amber)/, name: 'honey', deep: '#9a7440', mid: '#b48b58', soft: '#dcc59c', beside: '#b36c48' },
  rose: { said: /\b(pink|rose|blush|coral|peach)/, name: 'rose', deep: '#c08a80', mid: '#d3a497', soft: '#e5c7ba', beside: '#b36c48' },
  sand: { said: /\b(cream|sand\w*|beige|tan|warm|natural|neutral|taupe|linen|wood\w*|cozy|earthy)/, name: 'sand', deep: '#947a5c', mid: '#bda586', soft: '#ddcfb8', beside: '#b36c48' },
  white: { said: /\b(white|bright|light|clean\b|airy)/, name: 'white', deep: '#cfc8ba', mid: '#e2dccf', soft: '#efebe1', beside: '#a3b19c' },
  gray: { said: /\b(gr[ae]y|concrete|silver|stone)/, name: 'gray', deep: '#5b5f60', mid: '#8e9192', soft: '#c6c7c3', beside: '#56809c' },
  dark: { said: /\b(black|dark|moody|dramatic|charcoal)/, name: 'dark', deep: '#26282a', mid: '#46494b', soft: '#8b8c89', beside: '#1f3f58' },
  brown: { said: /\b(brown|chocolate|walnut|bronze|whiskey|leather|earth tones?)/, name: 'brown', deep: '#633a24', mid: '#8b674c', soft: '#c4a98c', beside: '#94502f' },
} as const satisfies Record<string, Hue>;
export type HueName = keyof typeof HUES;
/** Shades people name that are not the usual one of their family: who says olive wants no bottle green, and petrol is neither navy nor turquoise. */
const SHADES: { said: RegExp; of: HueName; hue: Pick<Hue, 'deep' | 'mid' | 'soft' | 'beside'>; /** How much stronger than the aim a tile may be, and by how many degrees its hue may differ. */ loud: number; turn: number }[] = [
  { said: /\bolives?\b/, of: 'green', hue: { deep: '#54552f', mid: '#7b7f5c', soft: '#a6a98a', beside: '#837e5c' }, loud: 17, turn: 24 },
  { said: /\b(petrol|peacock)\b/, of: 'teal', hue: { deep: '#1f4a54', mid: '#3a626c', soft: '#7f9ea4', beside: '#255d62' }, loud: 10, turn: 18 },
];
const STRONG: HueName[] = ['green', 'teal', 'blue', 'clay', 'gold', 'rose', 'gray', 'dark', 'brown'], CALM = /\b(calm|spa|quiet|serene|zen|relax\w*|soft|peaceful|simple|minimal\w*)\b/;
/** Metal is spoken of in colors, but is no color of the tile. */
/** “Matte, bronze.”: a metal alone between commas is the metal of the fittings, and bronze nearly always is. */
const LONE = /\b(?:oil[- ]rubbed |brushed |polished |aged |antique |dark )?bronze\b(?!\s+(?:tiles?|glazed?|tones?|colou?r))|(?<=(?:^|[,.;])\s*(?:(?:brushed|polished|aged|antique) )?)copper(?=\s*(?:[,.;]|$))/g;
/** White oak is a wood and asks for no white tile. */
const PURE = /\bnatural\s+(?=white\b)/g /* “natural white” is a white, not sand */, WOOD = /\b(?:(?:white|red|dark|light|natural)\s+)?(?:oak|walnut|maple|cherry|birch|ash)\b|\bwood(?:en)?\s+(?:cabinets?|kitchen|vanity|floors?|shelf|shelves|beams?)\b/g;
const METAL = /\b(?:(?:brass|gold|bronze|copper|silver|black|nickel|chrome)\s+(?:or|and)\s+)?(?:brass|gold|bronze|copper|silver|black|nickel|chrome)\s+(?:accents?|fixtures?|faucets?|hardware|fittings?|trim|taps?|metal|handles?)\b/g, REFUSED = /\b(?:no|not|without|never|don'?t (?:like|want)|do not (?:like|want)|hates?|avoid|nothing|instead of)\s+(?:too |very |any |much |more |so )*([a-z -]{2,40}?)(?=[,.;!]|\band\b|\bbut\b|$)/g;
/** “No pale blue seat” speaks of the seat, and refuses no blue. */
const PART = /\b(?:seats?|bench(?:es)?|stools?|shel(?:f|ves)|ledges?|niches?|curbs?|sills?|ceilings?|doors?|footrests?|sinks?|toilets?|vanit(?:y|ies))\b/;
/** “Dark blue” is a blue, not something dark and something blue. */
const SHADE = /\b(?:dark|deep|light|pale|bright|soft|warm|rich)(?:er)?[ -](?=(?:blue|green|teal|gr[ae]y|brown|pink|rose|red|clay|navy|sage|olive|white|wood|beige)\b)/g;
/** Colors a customer asked for and those they refused, in their own order. */
export function huesIn(words: string): { want: HueName[]; no: HueName[]; calm: boolean; /** Rather no deep color at all. */ light: boolean } {
  const all = ofTile(words.toLowerCase().replace(/[’]/g, "'")).replace(METAL, ' ').replace(LONE, ' ').replace(/\b(petrol|peacock|teal|turquoise|aqua)[ -](?:blue|green)\b/g, '$1') /* one color, not two */.replace(WOOD, ' ').replace(SHADE, '').replace(PURE, ''), refused = [...all.matchAll(REFUSED)].map(m => m[1]).filter(m => !PART.test(m)).join(' '), left = all.replace(REFUSED, ' '), names = Object.keys(HUES) as HueName[];
  const no = names.filter(n => HUES[n].said.test(refused)), want = names.map(n => ({ n, at: left.search(HUES[n].said) })).filter(x => x.at >= 0 && !no.includes(x.n)).sort((a, b) => a.at - b.at).map(x => x.n);
  return { want, no, calm: CALM.test(left), light: no.includes('dark') || /\b(light|bright|airy|fresh)\b/.test(left) && !want.includes('dark') };
}
/** The hue a tile belongs to, for a round that follows picked tile. */
export function hueOf(hex: string): HueName {
  const [l, a, b] = lab(hex), strong = Math.hypot(a, b), turn = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  if (l < 24 && strong < 10) return 'dark'; if (l > 85 && strong < 10) return 'white'; if (strong < 6) return l < 40 ? 'dark' : l > 80 ? 'white' : 'gray';
  if (turn >= 105 && turn < 178) return 'green'; if (turn >= 178 && turn < 232) return 'teal'; if (turn >= 232 && turn < 320) return 'blue';
  return turn < 45 || turn >= 320 ? l > 50 ? 'rose' : 'brown' : strong < 24 ? l > 55 ? 'sand' : 'brown' : turn > 72 ? 'gold' : l < 38 ? 'brown' : 'clay';
}
/** Between brown, yellow and green, and neither pale nor loud. */
const isOlive = (hex: string): boolean => { const [l, a, b] = lab(hex), c = Math.hypot(a, b), turn = Math.atan2(b, a) * 180 / Math.PI; return l < 70 && c > 11 && c < 40 && turn > 94 && turn < 120; };
/** What a color is called in the name of a design. */
export function colorWord(hex: string): string { const h = hueOf(hex), [l] = lab(hex), base = isOlive(hex) ? 'olive' : h === 'sand' ? l > 80 ? 'cream' : 'sand' : h === 'dark' ? 'charcoal' : HUES[h].name; return h === 'white' ? 'warm white' : isOlive(hex) || ['green', 'teal', 'blue', 'gray', 'rose', 'brown'].includes(h) ? `${l < 38 ? 'deep ' : l > 66 ? 'pale ' : ''}${base}` : base; }

// ---- The kinds of design ----
type Fits = (x: Cand) => boolean;
const brick: Fits = x => x.m.shape === 'rectangle' && !x.small && !x.m.laidAs, flat: Fits = x => !x.m.bumps || x.m.bumps === 'grain', sized = (w0: number, w1: number, l0: number, l1: number): Fits => x => x.wide >= w0 && x.wide <= w1 && x.long >= l0 && x.long <= l1, both = (...f: Fits[]): Fits => x => f.every(g => g(x));
const GLAZE: Fits = x => x.kind === 'handmade' || x.kind === 'plain', SLIM = both(brick, flat, GLAZE, sized(1.9, 3.6, 7.5, 12.6)), SHINY: Fits = x => x.m.finish === 'gloss' || x.m.finish === 'satin', MATTE: Fits = x => x.m.finish === 'matte';
const RIBS: Fits = both(brick, x => x.m.bumps === 'flutes' || x.m.bumps === 'waves' && GLAZE(x), sized(1.9, 12.6, 7.5, 24.5)), SHORT: Fits = x => x.long < 13, /* light plays on glazed ribs; in clay and sand matte ones are as good */ RIBBED: Fits = x => SHORT(x) && (SHINY(x) || lab(x.m.color)[2] > 3), SQUARE = both(brick, flat, sized(3.7, 5.6, 3.7, 5.6)), CHIP: Fits = x => x.small && !x.m.laidAs && x.m.shape === 'rectangle' && x.long / x.wide < 1.1 && x.wide > 0.8 && x.wide < 2.3 && flat(x);
const STAND = { pattern: 'grid', turned: 90 } as const, STAGGER = { pattern: 'running-bond', offset: 0.5, turned: 90 } as const, GRID = { pattern: 'grid' } as const, WOVEN = { pattern: 'herringbone', turned: 45 } as const, SLANT = { pattern: 'running-bond', offset: 0.5, turned: -45 } as const;
type Tone = 'deep' | 'mid' | 'soft' | 'pale' | 'beside';
type Kind = {
  /** Where on the way from quiet to bold it stands, 0 to 5: one of each is taken. */ step: number; fits: Fits; rather?: Fits; tone: Tone[]; lay?: Pick<Cover, 'pattern' | 'offset' | 'turned'>; grout: 'blend' | 'soft' | 'seen'; carry: Carry; /** Words that ask for it. */ asked: RegExp;
  /** Nothing to look at in white: always in a color. */ colored?: true; /** Comes only where its neighbors on the same step do not. */ late?: true; /** Only for tile the customer picked: it shows on one wall what may fit no other kind. */ pickOnly?: true;
  /** Only in clay, sand and brown: in green or blue the band looks like a sash. */ warm?: true;
  way?: 'gradient' | 'below' | 'mingled' | 'ribbed-wall' | 'beam' | 'feature' | 'around'; /** Only on whole walls, or only where the tile is a strip above a counter. */ on?: 'wall' | 'strip'; name: (color: string, other: string) => string; why: string;
};
const PALE = '#eee9dd', /** Narrow pieces on the walls that small shaped tile may leave. */ SLIVERS = 30;
export const KINDS = {
  stacked: { step: 0, fits: SLIM, rather: SHINY, tone: ['pale', 'soft'], lay: STAND, grout: 'soft', carry: 'light', asked: /\b(stack\w*|upright|vertical|modern|simple|minimal\w*|clean)\b/, name: c => `${c}, set upright`, why: 'One slim tile stands on end, joint above joint: quiet, and the wall looks taller.' },
  squares: { step: 0, fits: both(SQUARE, x => x.kind === 'handmade'), tone: ['soft', 'pale'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(hand ?made|zellige|square|artisan|imperfect|moroccan|rustic)\b/, name: c => `Small squares in ${c}`, why: 'Small squares with a handmade look, each a little lighter or darker than the next. That play of shades is the pattern.' },
  matte: { step: 0, fits: both(brick, flat, MATTE, x => ['handmade', 'plain', 'concrete'].includes(x.kind), sized(1.9, 4.3, 7.5, 12.6)), colored: true, tone: ['mid', 'soft', 'deep'], lay: STAGGER, grout: 'soft', carry: 'light', asked: /\b(matte|earthy|natural|soft|plaster|not (?:shiny|glossy))\b/, name: c => `Matte ${c}, offset upright`, why: 'Matte tile that takes the light softly, on end with every second column moved by half. Nothing shines, nothing shouts.' },
  star: { step: 1, fits: x => x.m.shape === 'star', tone: ['mid', 'pale', 'deep'], grout: 'seen', carry: 'light', asked: /\b(star|cross|moroccan|spanish|mediterranean|pattern\w*|tile with a shape)\b/, name: c => `Star and cross in ${c}`, why: 'Stars and crosses in one color, drawn by the line of the grout alone: an old pattern that people know and like.' },
  scale: { step: 1, fits: x => x.m.shape === 'fish-scale', tone: ['mid', 'deep', 'soft'], grout: 'soft', carry: 'light', asked: /\b(fish ?scale|scallop\w*|mermaid|fans?|curv\w*|round\w*)\b/, name: c => `Fish scale in ${c}`, why: 'Small scales in one color. Seen from the door it is one color, seen from near a soft pattern.' },
  picket: { step: 1, fits: both(x => x.m.shape === 'picket', x => GLAZE(x) && x.wide > 1.4), rather: x => x.long < 7, tone: ['mid', 'soft', 'deep'], grout: 'seen', carry: 'light', asked: /\b(pickets?|hexagon\w*|pointed|geometric)\b/, name: c => `Pickets in ${c}`, why: 'Slim tile with pointed ends, so the rows lock into each other and the grout draws a fine net.' },
  gradient: { step: 2, fits: CHIP, way: 'gradient', on: 'wall', tone: ['deep'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(gradient|ombre|fade\w*|mosaic|blend\w*|sunset|water)\b/, name: (c, o) => `${c} rising into ${o}`, why: 'Small mosaic goes from one color at the foot to a pale one at the top in small steps that mingle, all from one series.' },
  rising: { step: 2, fits: both(SLIM, SHINY), way: 'gradient', on: 'wall', tone: ['deep'], lay: STAGGER, grout: 'blend', carry: 'light', asked: /\b(gradient|ombre|fade\w*|tall)\b/, name: (c, o) => `${c} growing up into ${o}`, why: 'Slim upright tile, dense in color at the foot and loosening into the pale one above, as grass grows.' },
  back: { step: 2, fits: both(brick, flat, SLIM, GLAZE), rather: x => x.kind === 'handmade', colored: true, way: 'feature', on: 'wall', tone: ['deep', 'mid'], grout: 'soft', carry: 'light', asked: /\b(feature|accent|one wall|back wall)\b/, name: (c, o) => `${c} on the back wall, ${o} beside it`, why: 'The color stands on the one wall that everybody looks at, upright and staggered; pale slim tile on the others keeps the room light.' },
  bricks: { step: 2, on: 'strip', fits: both(brick, flat, GLAZE, sized(1.9, 3.6, 5.5, 12.6)), rather: x => x.kind === 'handmade', tone: ['mid', 'deep', 'soft'], lay: { pattern: 'running-bond', offset: 0.5 }, grout: 'soft', carry: 'light', asked: /\b(brick|subway|classic|traditional|farm ?house)\b/, name: c => `Slim bricks in ${c}`, why: 'Slim bricks, each row moved by half: everybody knows it, so the color and the surface may speak.' },
  below: { step: 3, fits: both(brick, flat, GLAZE, sized(1.9, 6.2, 3.7, 12.6)), rather: both(SLIM, x => x.kind === 'handmade') /* flat glaze on so large a field looks like paint */, way: 'below', on: 'wall', tone: ['mid', 'deep'], lay: STAND, grout: 'soft', carry: 'light', asked: /\b(two[- ]tone|half|classic|traditional|wainscot)\b/, name: (c, o) => `${c} below, ${o} above`, why: 'Two colors of one series in one size: the stronger one stands well over half way up, the pale one opens the room above it.' },
  glaze: { step: 3, fits: both(SQUARE, x => x.kind === 'handmade', SHINY), colored: true, tone: ['mid', 'deep', 'soft'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(hand ?made|zellige|artisan|imperfect|moroccan|colou?r(?:ful)?)\b/, name: c => `Handmade glaze in ${c}`, why: 'One glaze on small squares, darker here and paler there as it came out of the kiln. The color does it all, so there is no pattern beside it.' },
  beam: { step: 3, fits: both(brick, flat, MATTE, GLAZE, sized(1.9, 4.3, 7.5, 12.6)), colored: true, way: 'beam', warm: true, on: 'wall', tone: ['mid', 'soft'], lay: SLANT, grout: 'soft', carry: 'light', asked: /\b(modern|warm|sun\w*|light|diagonal|earthy|different|unusual)\b/, name: (c, o) => `A beam of ${o} across ${c}`, why: 'Matte bricks laid on the slant, and one broad band of the pale one falls across them like light through a door.' },
  feature: { step: 3, fits: x => x.long < 26, pickOnly: true, way: 'feature', on: 'wall', tone: ['mid'], grout: 'soft', carry: 'light', asked: /\b(feature|accent)\b/, name: (c, o) => `Your ${c} tile, ${o} beside it`, why: 'The tile that was picked has the wall one looks at to itself; slim pale tile stands upright on the others and leaves it the word.' },
  around: { step: 4, fits: x => x.long < 26 && x.m.shape !== 'rectangle', pickOnly: true, way: 'around', on: 'wall', tone: ['mid'], grout: 'soft', carry: 'light', asked: /\b(cozy|moody|dramatic)\b/, name: (c, o) => `Your ${c} tile between ${o} walls`, why: 'The tile that was picked on the wall one looks at, and slim tile of its own color, deeper or paler, on the others: one color with two surfaces.' },
  mingled: { step: 3, fits: both(SQUARE, GLAZE, x => strength(x.m.color) > 11 && strength(x.m.color) < 45), late: true, way: 'mingled', tone: ['mid', 'soft'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(hand ?made|zellige|mixed?|playful|colou?rful|warm)\b/, name: (c, o) => `${c} and ${o}, mingled`, why: 'Two neighboring colors of one series laid by chance, two to one, so that the wall is alive without a pattern.' },
  wall: { step: 4, fits: RIBS, rather: RIBBED, late: true, colored: true, way: 'ribbed-wall', on: 'wall', tone: ['deep', 'mid'], lay: STAND, grout: 'blend', carry: 'light', asked: /\b(texture\w*|relief|modern|accent|feature)\b/, name: c => `One ribbed wall in ${c}`, why: 'Two tiles of one series in one color: ribbed on the back wall, smooth on the others. Only the light tells them apart.' },
  ribs: { step: 4, fits: RIBS, rather: RIBBED, colored: true, tone: ['deep', 'mid'], lay: STAND, grout: 'blend', carry: 'light', asked: /\b(texture\w*|relief|flut\w*|ribb?\w*|waves?|modern|3d)\b/, name: c => `Ribs in ${c}`, why: 'Tile with a relief, in one color, with a quiet grout. The shadows are the design, and they move with the day.' },
  herringbone: { step: 5, fits: both(SLIM, x => SHINY(x) || x.kind === 'handmade' && lab(x.m.color)[1] > 6 /* clay is as good unglazed */), rather: x => x.kind === 'handmade' && (x.wide > 2.4 || MATTE(x)) /* slimmer ones leave three times the slivers at the edges */, tone: ['deep', 'beside', 'soft'], lay: WOVEN, grout: 'blend', carry: 'light', asked: /\b(herringbone|chevron|zig ?zag|elegant|bold|dramatic|luxur\w*|classic)\b/, name: c => `${c} herringbone`, why: 'One strong glaze woven in herringbone, on every wall. The bold one: a single color, and all of it.' },
} as const satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;
const kinds = Object.entries(KINDS) as [KindName, Kind][];

// ---- One round ----
export type Placed = { where: string; tile: Material[]; grout: string; how: string; picked: boolean };
export type Draft = { kind: KindName | 'as-sold'; name: string; why: string; job: Job; places: Placed[]; metal: Carried['metal']; /** Tile the customer picked lies in it. */ picked: boolean; narrow: number; chips: number; warnings: string[]; notes: string[] };
export type RoundAsk = { /** Another number, other designs. */ seed?: number; /** Kinds, series, item numbers or colors that are not wanted. */ not?: string[]; count?: number };
const chance = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) ^ h >>> 13) >>> 0) / 2 ** 32; };
const SMALL = /niche|curb|bench|seat|sill|jamb|shelf|step/i, strength = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
/** Light counts for less than hue; gray is no answer to a color, and pink none to clay. */
const off = (want: string, has: string) => { const [p, q] = [lab(want), lab(has)], c = strength(want); return Math.hypot((p[0] - q[0]) * 0.8, p[1] - q[1], p[2] - q[2]) + (c > 10 ? Math.max(0, c - strength(has)) * 0.8 : 0) + Math.max(0, strength(has) - Math.max(c, 8) - 3) * (q[1] > 5 && q[2] > 15 ? 2.2 /* orange is the loudest of all on three walls */ : 1.4) /* louder than it was asked for */; };
/** Another hue is another color, however near it is in light. */
const answers = (want: string, has: string) => { const [p, q] = [lab(want), lab(has)], c = strength(want); if (c < 7) return strength(has) < 20; const h = (Math.atan2(q[2], q[1]) * 180 / Math.PI + 360) % 360; if (hueOf(want) === 'blue' && h > 240 && (h < 274 || h < 288 && strength(has) > 20 /* a weak one so far round is a mauve gray */) && strength(has) > 5) return strength(has) > c * 0.42; /* cobalt, navy and slate are all blue, whichever of them the aim is nearer to */ const g = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180 / Math.PI; return strength(has) > c * (c < 21 ? 0.42 : 0.55) && Math.min(g, 360 - g) < (c < 14 ? 34 /* in weak colors a small step is a wide angle */ : c < 21 ? 23 : 32); };
/** Walls that meet at their corners, from left to right as one sees them, so that a picture may run on round them. */
const chain = (main: Surface, walls: Surface[]): Surface[] => {
  const end = (s: Surface, right: boolean) => { const b = bounds([s.outline]); return toRoom(s, [right ? b.x1 : b.x0, b.y0]); }, meet = (a: Surface, b: Surface) => { const [p, q] = [end(a, true), end(b, false)]; return Math.hypot(p[0] - q[0], p[1] - q[1]) < 60; }, row = [main];
  for (let more = true; more;) { more = false; for (const s of walls) if (!row.includes(s)) { if (meet(s, row[0])) { row.unshift(s); more = true; } else if (meet(row.at(-1)!, s)) { row.push(s); more = true; } } }
  return row;
};
/** Whether its color was seen in its maker's picture and is one color. A name alone may be far off. */
const trust = (x: Cand) => { const s = photographed(colorKey(x.p, x.i)); return s ? s.mixed ? 12 : 0 : 14; };
/** A pale tone between pink and yellow looks like skin on a whole wall, though its name says cream or sand. */
const peachy = (hex: string) => { const [l, a, b] = lab(hex); return l > 60 && strength(hex) > 5 && strength(hex) < 48 && b > 0 && Math.atan2(b, a) * 180 / Math.PI < 66; };
/** Handmade white is photographed in shade and measures as pale gray; whoever picked it picked a white. */
const calledWhite = (x: Cand) => /\bwhite\b/i.test(x.called) && lab(x.m.color)[0] > 70 && strength(x.m.color) < 9, wordOf = (x: Cand) => calledWhite(x) ? 'warm white' : colorWord(x.m.color);
/** Wine red is no brown and no clay. */
const wine = (hex: string) => { const [l, a, b] = lab(hex); return l < 45 && strength(hex) > 14 && a > 0 && Math.atan2(b, a) * 180 / Math.PI < 42; };
/** Between brown and green: on a whole wall it looks like mud unless somebody wants it. */
const olive = (hex: string) => { const [l, a, b] = lab(hex), turn = Math.atan2(b, a) * 180 / Math.PI; return l < 66 && strength(hex) > 9 && b > 0 && turn > 84 && turn < 118; };
const rosy: string[] = Object.values(HUES.rose).filter(x => typeof x === 'string');
/** The same hue as if it had stood in the sun for years: weaker, and neither deep nor pale. */
const faded = (hex: string) => { const [l, a, b] = lab(hex), c = Math.max(1, Math.hypot(a, b)), k = Math.min(c, 12.5) / c; return hexOf([l + (60 - l) * 0.45, a * k, b * k]); };
const whitish = (hex: string) => lab(hex)[0] > 84 && strength(hex) < 15;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The walls a design is made for, and why there may be none. */
export function wallsFor(job: Job): Surface[] {
  const { places, setting, drawn } = placesOf(job);
  if (setting !== 'room') throw new RoundError(`first_round designs showers, tubs and backsplashes. For ${setting === 'patio' ? 'a patio' : setting === 'steps' ? 'steps' : 'a fireplace'} use suggest_designs, which has designs of its own for it, then lay_tile and compose.`);
  const upright = [...places.wet ?? [], ...places.walls ?? []].filter(s => s.type === 'wall' && !SMALL.test(s.id));
  if (!upright.length) throw new RoundError(drawn.length ? `Every wall has an inlay, mosaic or border of its own (${drawn.join(', ')}), and those are left alone.` : job.surfaces.some(s => s.type === 'floor') ? 'first_round designs walls: a shower, a tub or a backsplash. This job has only floors to tile. Use suggest_designs for them, or lay_tile (herringbone, or a familiar shape) and compose.' : 'There is no wall to tile in this job yet. Begin with start_session, or add_space.');
  return upright;
}

/** The room drawn round a shower has a floor of gray stone when nobody chose one. Under six designs for somebody who wants warmth, or no gray, that is the first thing seen; oak goes with all of them. */
const onWood = (job: Job): Job => job.room || !job.surfaces.some(s => s.wet) ? job : { ...job, room: { paint: USUAL_PAINT, floor: 'oak', ceiling: null } };

export function firstRound(given: Job, c: Catalog, ask: RoundAsk = {}): { drafts: Draft[]; hues: HueName[]; notes: string[] } {
  const start = onWood(given);
  const walls = wallsFor(start), ids = walls.map(s => s.id), all = candidates(c), wish = start.wishes, words = [wish?.words ?? '', ...wish?.likes ?? [], ...(wish?.picks ?? []).filter(p => p.state !== 'sure').map(p => p.said) /* a tile that was only described is a wish like any other */].join('. '), said = huesIn(withoutKitchen(words)) /* the oak of the cabinets and the cream of the counter are not colors for the tile */, notes: string[] = [], count = Math.min(6, Math.max(1, ask.count ?? 6));
  const tall = walls.some(s => { const y = s.outline.map(p => p[1]); return Math.max(...y) - Math.min(...y) > 1100; }), key = [words, wish?.picks.map(p => p.said).join(), ask.seed ?? 0, start.surfaces.map(s => s.id).join()].join('/');
  const mine = pickedItems(start), picks = mine.size ? all.filter(x => mine.has(itemKey(x.p, x.i))) : [], forFloor = new Set((wish?.picks ?? []).filter(p => p.state === 'sure' && /\bfloors?\b/i.test(p.said)).flatMap(p => p.tiles.map(t => { const x = all.find(y => y.p.id === t.product && y.i.sku === t.item); return x ? itemKey(x.p, x.i) : ''; })).filter(Boolean)), /* what was picked for the floor does not climb the walls */ onWall = picks.filter(x => suits(start, walls, x) && !forFloor.has(itemKey(x.p, x.i)));
  // What is not wanted: a kind by its name, a color, or anything in the name or number of a tile.
  const not = (ask.not ?? []).map(n => n.trim().toLowerCase()).filter(Boolean), noKind = (k: string) => not.includes(k), noHue = new Set([...said.no, ...not.flatMap(n => huesIn(n).want)]), noTile = (x: Cand) => not.some(n => !(n in KINDS) && (x.i.sku?.toLowerCase() === n || x.p.id === n || `${x.p.maker} ${x.p.name}, ${x.i.name}`.toLowerCase().includes(n)));
  // Who wants no gray gets none under foot or in a joint either, not even one in name. The rest of the room is looked for in what is left.
  const grayName = noHue.has('gray') || refusesGray(start), named = (n: string) => grayName && /\bgr[ae]y\b/i.test(n), out = new Set(noHue.size || grayName ? all.filter(x => !mine.has(itemKey(x.p, x.i)) && (noHue.has(hueOf(x.m.color)) || grayName && hueOf(x.m.color) === 'gray' || named(x.i.name))).map(x => itemKey(x.p, x.i)) : []);
  const wanted: Catalog = out.size ? { ...c, products: c.products.map(p => { const items = p.items.filter(i => p.kind === 'grout' ? !named(i.name) : !out.has(itemKey(p, i))); return items.length === p.items.length || !items.length && p.kind === 'grout' ? p : { ...p, items }; }) } : c;
  // One-inch mosaic that may also lie outdoors is the same mosaic on a wall: core/suggest.ts keeps it for patios, where pavers are meant.
  const fine = (x: Cand) => x.out && CHIP(x) && x.wide < 1.3 && x.m.wetAreas === 'yes' && x.m.finish === 'matte' && x.m.surface !== 'grip' && !walls.some(s => s.outdoors);
  // Tile that fits the walls, once for all kinds.
  const able = all.filter(x => (suits(start, walls, x) || fine(x)) && !noTile(x) && (mine.has(itemKey(x.p, x.i)) || !out.has(itemKey(x.p, x.i)) && !/speckl/.test(x.kind)));
  
  const asked = said.want.filter(h => !noHue.has(h)), WARM: HueName[] = ['sand', 'white', 'clay', 'gold', 'rose', 'brown'], picked = [...new Set([...onWall, ...picks].map(x => calledWhite(x) ? 'white' : hueOf(x.m.color)))], lead = picked.find(h => STRONG.includes(h)), /* moody beside a picked green is that green, deep, and neither black nor gray */ strong = asked.filter(h => STRONG.includes(h) && !(h === 'dark' && lead && !/\b(black|charcoal)\b/i.test(words))), /* white was picked or asked for and no color: the others stay beside it, soft, and orange or honey is none of them */ pale = !strong.length && !lead && (picked.includes('white') || asked.length > 0 && asked.every(h => h === 'white')), sandy = !strong.length && (asked.includes('sand') || !lead && !pale && picked.includes('sand')), first = strong[0], next = strong[1] ?? first, near = (h: HueName): HueName => ({ green: 'teal', blue: 'teal', teal: 'green', clay: 'gold', gold: 'clay', rose: 'clay', brown: 'clay' } as Partial<Record<HueName, HueName>>)[h] ?? h, coin = chance(`${key}/hue`) < 0.5;
  /** The very shade that was named, in place of the usual one of its family. */
  const shade = SHADES.find(x => first === x.of && x.said.test(words.toLowerCase())), hues: Record<HueName, Hue> = shade ? { ...HUES, [shade.of]: { ...HUES[shade.of], ...shade.hue } } : HUES;
  /** Who names a very shade, and no white beside it, is shown no white in its place. */
  const only = !!shade && !asked.some(h => h === 'white' || h === 'sand');
  const inShade = (x: Cand, aim: string) => { if (!shade || !Object.values(shade.hue).includes(aim)) return true; const [, a, b] = lab(x.m.color), [, p, q] = lab(aim), g = Math.abs(Math.atan2(b, a) - Math.atan2(q, p)) * 180 / Math.PI; return Math.min(g, 360 - g) < shade.turn && strength(x.m.color) < strength(aim) + shade.loud; };
  /** The color each step begins with: mostly what was asked for, one pale and one that steps aside, so that six are not one. */
  const plan: HueName[] = first ? [asked.includes('white') || !!lead || first === 'dark' || first === 'gray' ? 'white' : first /* who asks for a color and gets white first feels unheard */, first, first, next, strong[2] ?? first, next]
    : lead ? ['white', coin ? 'white' : near(lead), lead, lead, near(lead), lead]
    : pale && !sandy ? coin ? ['white', 'white', 'green', 'sand', 'teal', 'blue'] : ['white', 'white', 'blue', 'sand', 'green', 'teal']
    : sandy || asked.length && asked.every(h => WARM.includes(h)) && !asked.includes('white') ? said.calm ? ['white', 'clay', 'sand', 'sand', 'sand', 'sand'] /* cream, oat and sand, and one soft clay: strong clay is no calm, and a pale green looks cold beside them */ : ['white', 'clay', 'sand', 'clay', 'sand', coin ? 'clay' : 'rose']
    : said.calm ? ['white', 'teal', 'blue', 'green', 'teal', coin ? 'blue' : 'green']
    : ['white', ...[1, 2, 3, 4].map((i): HueName => { const h = (['clay', 'blue', 'green', 'gold'] as const)[(i + Math.floor(chance(`${key}/hue`) * 4)) % 4]; return i === 2 && (h === 'clay' || h === 'gold') ? h === 'gold' ? 'teal' : 'blue' : i === 4 && h === 'gold' ? 'brown' : h; }), coin ? 'teal' : 'rose'];
  const spare = (['white', 'sand', 'green', 'blue', 'clay', 'gray'] as HueName[]).filter(h => !noHue.has(h)), hueAt = (step: number): HueName => noHue.has(plan[step]) ? spare[step % Math.max(1, spare.length)] ?? 'white' : plan[step];
  /** For a kind that is nothing in white: the color of its step, or the first real one of the round. */
  const vivid = (step: number): HueName => { const h = hueAt(step); return h !== 'white' ? h : [0, 1, 2, 3, 4, 5].map(hueAt).find(x => x !== 'white') ?? 'sand'; };
  /** “Dusty blue, like old linen” is a muted color: soft tones first, and no navy that turns turquoise. */
  const muted = /\b(dusty|muted|faded|washed|weathered|subtle)\b/i.test(words);
  const aimOf = (step: number, tone: Tone, other?: HueName): string => { const name = other ?? hueAt(step), h = hues[name]; return muted && STRONG.includes(name) && tone !== 'pale' ? faded(tone === 'beside' ? h.mid : h[tone]) : tone === 'pale' ? PALE : said.light && tone === 'deep' && step !== 2 && step !== 4 ? h.mid : h[tone]; };
  const gentle = (k: Kind) => said.calm || muted || pale && k.step < 5;
  /** Quiet words want quiet colors first; the last step may be a little stronger. */
  const tonesOf = (name: string, k: Kind): Tone[] => k.step === 0 && STRONG.includes(hueAt(0)) ? hueAt(0) === 'clay' ? ['mid', 'soft'] : /\b(deep|dark|rich|forest|emerald|hunter|bottle|navy|petrol|moody|dramatic)\b/i.test(words) && !muted ? ['deep', 'mid'] /* nobody who says deep green means a pale one */ : ['soft', 'mid'] : (name === 'herringbone' || name === 'back') && vivid(k.step) === 'clay' && !/\b(deep|dark|brown|moody)\b/i.test(words) ? ['mid', 'deep', 'soft'] /* terracotta is a middling color; the deep one is chocolate */ : k.step === 5 && hueAt(5) === 'green' && !/\b(sage|olive|eucalyptus|mint|pale|soft|light|dusty)\b/.test(words.toLowerCase()) /* who says green means a green: sage only for those who say so */ ? said.calm ? ['mid', 'deep', 'soft'] : ['deep', 'mid', 'beside'] : gentle(k) && k.way !== 'gradient' ? k.step === 5 ? ['soft', 'mid', 'beside'] : k.tone.toSorted((a, b) => ['soft', 'pale', 'mid', 'beside', 'deep'].indexOf(a) - ['soft', 'pale', 'mid', 'beside', 'deep'].indexOf(b)) : /\b(?:deep|dark|rich|forest|emerald|hunter|bottle|navy|petrol|moody|dramatic)\b/.test(words.toLowerCase()) && (strong.length || lead) && k.tone.includes('deep') ? ['deep', ...k.tone.filter(t => t !== 'deep')] : k.step === 0 || k.step === 5 || k.way === 'gradient' || !ask.seed /* the best tone first; others with another seed */ ? [...k.tone] : k.tone.toSorted((a, b) => chance(`${key}/${name}/${a}`) - chance(`${key}/${name}/${b}`));

  /** Grout they spoke of themselves: “black grout”, “no white grout, I hate cleaning it”. White on white is no line, so there it stays with the usual one. */
  const lineSaid = hearWishes(words).grout, askedLine = [['black', '#2b2a29'], ['charcoal', '#45433f'], ['dark', '#524d47'], ['gr[ae]y', '#96938c'], ['white', '#f3efe6']].find(([w]) => lineSaid.want.some(x => new RegExp(w).test(x)))?.[1], white0 = !!askedLine && lab(askedLine)[0] > 85, noWhite = lineSaid.no.some(x => /white|light/.test(x));
  const usedColor: string[] = [], usedItem = new Set<string>(), usedSeries = new Map<string, number>(), usedPick = new Set<string>(), drafts: Draft[] = [], /** Shapes and sizes that left too many slivers here. Another color of them would be cut the same way. */ hopeless = new Set<string>(), cutOf = (x: Cand) => [x.m.shape, ...x.m.size].join();
  /** The best tile of a kind near a color. `other`: what else the design needs from its series. */
  const best = (k: Kind, name: string, aim: string, pick: Cand | null, needs: Fits = () => true, more: (x: Cand) => number = () => 0): Cand | null => {
    let hit: Cand | null = null, least = Infinity;
    for (const x of pick ? [pick] : able) {
      if (!k.fits(x) || usedItem.has(x.m.id) || !pick && !inShade(x, aim) || !pick && hopeless.has(cutOf(x)) || !pick && (rosy.includes(aim) ? strength(x.m.color) > 28 : peachy(x.m.color) || wine(x.m.color))) continue;
      const far = pick ? 0 : off(aim, x.m.color); if (far > 34 || !pick && !answers(aim, x.m.color)) continue;
      const near = Math.min(99, ...usedColor.map(u => colorGap(u, x.m.color))), score = far + (Math.abs(lab(aim)[0] - lab(x.m.color)[0]) > 18 ? 12 : 0) + trust(x) + (lab(x.m.color)[0] < 17 && lab(aim)[0] > 20 ? 14 : 0) /* nearly black on a wall, whatever it is called */ + (olive(x.m.color) && !olive(aim) ? 14 : 0) + Math.max(0, lab(aim)[0] - lab(x.m.color)[0] - 7) * 0.9 /* darker than was asked for weighs more than paler */ + (k.rather && !k.rather(x) ? 18 : 0) + (muted && !pick ? Math.max(0, strength(x.m.color) - 17) * 1.5 : 0) + (!pick && strength(aim) > 7 && hueOf(x.m.color) !== hueOf(aim) && !(shade && inShade(x, aim)) ? muted ? 18 : 9 : 0) /* aqua is no dusty blue, however near it lies */ + (said.calm ? x.m.variation * (k.step === 5 || name === 'glaze' || name === 'squares' ? 1.6 : 0.6) : 0) /* pieces that differ much look blotchy */ + (x.p.body === 'stone' ? 8 : 0) + (x.p.body === 'glass' ? 6 : 0) + (x.kind === 'handmade' ? -4 : 0) + Math.max(0, 15 - near) * (said.calm || muted ? 0.5 : 1.1) /* a calm round may stay close together */ + (whitish(x.m.color) ? 11 * usedColor.filter(whitish).length : 0) + (name === 'star' && whitish(aim) && !whitish(x.m.color) ? 14 : 0) /* who asks for white stars gets no sand */ + 9 * (usedSeries.get(x.series) ?? 0) + chance(`${key}/${name}/${x.m.id}`) * 9;
      if (score < least && needs(x) && score + more(x) < least) { least = score + more(x); hit = x; }
    }
    return hit;
  };
  const alike = (x: Cand, y: Cand) => y.p.maker === x.p.maker && Math.abs(y.long - x.long) < 0.06 && Math.abs(y.wide - x.wide) < 0.06 && y.m.shape === x.m.shape && !y.m.laidAs === !x.m.laidAs && y.m.finish === x.m.finish && y.series === x.series;
  /** From a color to a pale one in one series: of all ways up through its colors the one with the smallest steps, so that they blend. Each is lighter than the last and none leaves the family. */
  const ladders = new Map<string, Cand[]>(), ladder = (x: Cand): Cand[] => { const had = ladders.get(x.m.id); if (had) return had; const made = climb(x); ladders.set(x.m.id, made); return made; };
  /** Who speaks of water may get a fade through turquoise; blue and white pottery has none. */
  const water = !first || first !== 'blue' || strong.includes('teal') || /\b(sea|ocean|water|lagoon|wave|beach|coast\w*|lake|pool)\b/i.test(words);
  const climb = (x: Cand): Cand[] => {
    const p = lab(x.m.color), strong = strength(x.m.color), wheel = (v: readonly number[]) => Math.atan2(v[2], v[1]) * 180 / Math.PI, turn = (v: readonly number[]) => { const g = Math.abs(wheel(v) - wheel(p)) % 360; return Math.min(g, 360 - g); };
    const kin = (v: readonly number[]) => { const c = Math.hypot(v[1], v[2]), t = (v[0] - p[0]) / Math.max(1, 93 - p[0]); // t: how far up in light
      if (strong < 7) return c < 9; if (p[2] < -3 && v[2] < 0 && v[1] > 1.5) return false; // nor violet between navy and white
      if (p[2] > 9 && p[1] > -2 && (c < 6 || v[0] < 87 && Math.abs(wheel(v) - 84) > 11)) return false; // no gray or mauve between sand and cream
      if (p[2] > 2 && v[2] < 1.5) return false; // no icy blue between green and cream
      return c < strong + 9 && (turn(v) < (p[2] < -9 && x.small && water ? 92 /* in mosaic, water goes from navy through blue-green; in large tile that is a jump */ : 38) && c > strong * 0.55 * (1 - t) - 1 || t > 0.74 && c < 14 /* only near the pale end may it be cream */); };
    const all = [x, ...able.filter(y => alike(x, y) && y !== x && flat(y) && y.kind === x.kind && trust(y) !== 12 && lab(y.m.color)[0] > p[0] + 3 && kin(lab(y.m.color))).sort((a, b) => lab(a.m.color)[0] - lab(b.m.color)[0])];
    // The square of a leap counts, so two small steps beat one large one; the 40 keeps out steps nobody would see, and a turn of color costs besides.
    const least = all.map(() => Infinity), from = all.map(() => -1); least[0] = 0;
    for (let j = 1; j < all.length; j++) for (let i = 0; i < j; i++) { const [a, b] = [lab(all[i].m.color), lab(all[j].m.color)]; if (b[0] - a[0] < 2) continue; const cost = least[i] + colorGap(all[i].m.color, all[j].m.color) ** 2 + 40; if (cost < least[j]) { least[j] = cost; from[j] = i; } }
    const top = all.map((y, i) => ({ y, i })).filter(({ y, i }) => i && least[i] < Infinity && lab(y.m.color)[0] > 86 && strength(y.m.color) < 13).sort((a, b) => colorGap(a.y.m.color, PALE) - colorGap(b.y.m.color, PALE))[0]; if (!top || lab(top.y.m.color)[0] - p[0] < 28) return [];
    const out: Cand[] = []; for (let i = top.i; i >= 0; i = from[i]) out.unshift(all[i]); return out;
  };
  const evenly = (l: Cand[]) => Math.max(0, ...l.slice(1).map((y, i) => colorGap(y.m.color, l[i].m.color)));
  /** For the walls beside a picked tile: slim tile, as pale as it goes, or of the same color but lighter or darker. A pale one gets a soft color beside it, or nobody would see where it ends. */
  const beside = (x: Cand, kin: boolean): Cand | null => { const [l, a, b] = lab(x.m.color), white = whitish(x.m.color) || calledWhite(x), soft = hues[strong[0] ?? (pale ? hueAt(2) : 'sand')], aim = kin ? white ? soft.mid : hexOf([l > 50 ? l - 20 : l + 24, a * 0.9, b * 0.9]) : white ? soft.soft : PALE;
    return able.filter(y => SLIM(y) && y !== x && !usedItem.has(y.m.id) && !peachy(y.m.color) && colorGap(x.m.color, y.m.color) > 9 && off(aim, y.m.color) < 26).map(y => ({ y, far: off(aim, y.m.color) + trust(y) + (y.p.maker === x.p.maker ? -3 : 0) + (y.m.finish === x.m.finish ? -4 : 0) })).sort((a, b) => a.far - b.far)[0]?.y ?? null; };
  const partner = (k: Kind, x: Cand): Cand | null => k.way === 'feature' || k.way === 'around' ? walls.length > 1 ? beside(x, k.way === 'around') : null :  k.way === 'below' || k.way === 'beam' ? able.filter(y => alike(x, y) && flat(y) && lab(y.m.color)[0] - lab(x.m.color)[0] > (k.way === 'beam' ? 14 : 22) && lab(y.m.color)[0] > 80 && strength(y.m.color) < 20).map(y => ({ y, far: colorGap(y.m.color, PALE) + 3 * Math.max(0, lab(y.m.color)[1] - 1) /* a pink white beside clay */ })).sort((a, b) => a.far - b.far)[0]?.y ?? null
    : k.way === 'mingled' ? able.filter(y => alike(x, y) && y !== x && y.kind === x.kind && flat(y)).map(y => ({ y, g: colorGap(x.m.color, y.m.color) })).filter(({ y, g }) => g > 4 && g < 13 && !peachy(y.m.color) && Math.abs(strength(y.m.color) - strength(x.m.color)) < 9 && (Math.abs(Math.atan2(lab(x.m.color)[2], lab(x.m.color)[1]) - Math.atan2(lab(y.m.color)[2], lab(y.m.color)[1])) < 0.4)).sort((a, b) => a.g - b.g)[0]?.y ?? null
    : k.way === 'ribbed-wall' ? able.filter(y => y.p.maker === x.p.maker && y.series === x.series && y.called === x.called && flat(y) && y.m.shape === 'rectangle' && !y.small && Math.abs(y.long - x.long) < 0.3 && Math.abs(y.wide - x.wide) < 0.3).sort((a, b) => Number(b.m.finish === x.m.finish) - Number(a.m.finish === x.m.finish))[0] ?? null : null;

  /** Shower floor and curb. Under a wall with a color they are warm white, which is what customers expect and what makes the color look clean; a floor in a pale shade of the wall came out cold and gray.
   *  Under white walls the shower floor takes the color that was asked for, or nobody finds it in that design. */
  const low = new Map<string, Cand | null>(), lowest = (what: 'pan' | 'curb', on: Surface[], white: boolean, /** Under clay and sand a cool white looks like bare concrete. */ warm = false): Cand | null => {
    if (asked[0] === 'gray' || asked[0] === 'dark') return null; const color = what === 'pan' && white ? first ? hues[first][said.calm || said.light || muted ? 'mid' : 'deep'] : said.calm || asked.includes('sand') ? HUES.sand.soft : null : null, aim = color ?? (warm ? '#e2d2b6' : '#ece5d6'), at = [what, aim, ...on.map(s => s.id)].join();
    if (!low.has(at)) low.set(at, all.filter(y => !out.has(itemKey(y.p, y.i)) && !noTile(y) && y.m.floors === 'yes' && ['plain', 'concrete'].includes(y.kind) && y.m.finish !== 'gloss' && (what === 'pan' ? CHIPS(y) && !y.m.laidAs && (y.m.shape === 'hexagon' || y.m.shape === 'round') : !y.small && y.m.shape === 'rectangle' && y.wide > 11 && y.wide < 13 && y.long > 23 && y.long < 25) && off(aim, y.m.color) < 24 && suits(start, on, y)).map(y => ({ y, far: off(aim, y.m.color) + trust(y) + (warm && lab(y.m.color)[2] < 9 ? 8 : 0) + (what === 'pan' ? y.m.shape === 'round' ? 3 : y.wide < 1.4 ? 2 : 0 : 0) })).sort((a, b) => a.far - b.far)[0]?.y ?? null);
    return low.get(at)!;
  };
  /** The same tile on the same wall is looked at once, however many of the six it is in. */
  const cleared = new Map<string, ReturnType<typeof clearNiche>>();
  /** Stars, pickets and scales begin where the fewest pieces at the edges are narrow: side to side for each wall, up and down for all of them, so that rows still meet in the corners. Color plays no part, so each shape is looked at once. */
  const settle = new Map<string, [number, number][]>();
  const settled = (job: Job, tile: Material, joint: number): Job => {
    const key = [tile.shape, ...tile.size, joint].join(), field = (j: Job, id: string) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region)!, put = (j: Job, id: string, o: [number, number]): Job => { const l = field(j, id); return { ...j, layers: j.layers.map(x => x === l ? { ...l, origin: o } : x) }; };
    const thin = (j: Job, id: string) => { const { layout } = tryLayout(j, j.surfaces.find(s => s.id === id)!); return layout ? narrowPieces(j, layout).length : Infinity; };
    if (!settle.has(key)) {
      let now = job; const STEPS = Math.min(...tile.size) > 100 ? 32 /* a star fits a wall in one place only */ : 8, by: [number, number] = [tile.size[0] + joint, (tile.shape === 'picket' ? 2 : 1) * tile.size[1] + joint], main = ids[0];
      for (const axis of [1, 0] as const) for (const id of axis ? [main] : ids) {
        const at = field(now, id).origin, all = axis && STEPS > 8 ? ids : [id]; let least = all.reduce((n, w) => n + thin(now, w), 0), best = 0;
        for (let i = 1; i < STEPS && least; i++) { const o: [number, number] = [...at]; o[axis] += by[axis] * i / STEPS; const n = axis && STEPS > 8 ? ids.reduce((n, w) => { const own = field(now, w).origin; return n + thin(put(now, w, [own[0], own[1] + by[1] * i / STEPS]), w); }, 0) : thin(put(now, id, o), id); if (n < least) { least = n; best = i; } }
        if (best) for (const w of axis ? ids : [id]) { const o = [...field(now, w).origin] as [number, number]; o[axis] += by[axis] * best / STEPS; now = put(now, w, o); }
      }
      const sum = (j: Job) => ids.reduce((n, id) => n + thin(j, id), 0); if (sum(now) >= sum(job)) now = job;
      settle.set(key, ids.map(id => { const [p, q] = field(now, id).origin, [r, s] = field(job, id).origin; return [p - r, q - s]; }));
    }
    return settle.get(key)!.reduce((j, [dx, dy], i) => { const [p, q] = field(j, ids[i]).origin; return put(j, ids[i], [p + dx, q + dy]); }, job);
  };
  const draft = (name: KindName | 'as-sold', k: Kind, x: Cand): Draft | null => {
    let job = start; const moved: string[] = [], take = (y: Cand): Material => { const made = useProduct(job, c, y.p, y.i); job = made.job; return job.materials.find(m => m.id === made.id)!; };
    const steps = k.way === 'gradient' ? ladder(x) : [], mate = partner(k, x); if (k.way === 'gradient' ? steps.length < 4 : k.way && !mate) return null;
    const tile = take(x), added = tile.shape === 'star' ? job.materials.find(m => m.shape === 'cross' && !start.materials.includes(m)) : undefined, sister = added && able.find(y => y.p.id === added.product && y.called === x.called);
    if (sister) job = useProduct(job, c, sister.p, sister.i, { replace: added!.id }).job; // one color, drawn by the grout; the app would add a cross that stands out
    const cross = added && job.materials.find(m => m.id === added.id), other = mate && take(mate), tones = steps.map(take), joint = tile.sheet?.joint ?? Math.max(makersJoint(x.p, false) ?? 0, inches(1 / 8));
    const own = groutLineFor(job, wanted, joint, job.materials.find(m => m.type === 'grout' && m.product && job.layers.some(l => l.grout === m.id))?.product), noGray = refusesGray(job), cool = !noGray && askedMetal(start) !== 'brass' && [...asked, ...picked].some(h => ['teal', 'blue', 'gray'].includes(h));
    /** The real grout for a tile: near the tone of deep and mid colors, so that the tile speaks and not its joints, and a line one can see only in white. */
    const groutBy = (hex: string, show: Kind['grout'], gap: number, over?: string): string | undefined => {
      const line0 = white0 && whitish(hex) ? undefined : askedLine, [l, ma, mb] = lab(hex), white = whitish(hex), cold = ma < -3 || mb < -3;
      // White stars drawn in clay are the design that was liked best of all; beside blue and gray the clay is paler.
      const seen = shade?.of === 'green' ? '#8c8562' /* olive lines in cream */ : cool ? '#b39171' : said.calm ? '#b89c7e' /* a line one can see and nobody hears */ : '#a86d45';
      // Pale tile in pale grout is a bare wall: there a sand joint draws every tile. Mosaic has so many joints that they would gray it.
      const aim = over ?? line0 ?? (show === 'seen' && white ? seen : show === 'seen' && l >= 74 && strength(hex) > 6 ? '#f4efe4' /* white lines in a pale color */
        : hexOf(l > 84 && !steps.length ? [l - (said.calm ? 9 : show === 'blend' ? 11 : 14), cool ? 0 : 1, cool ? 4 : 9] : show !== 'blend' && l > 60 && ma > 0 && mb > 10 ? [l - 3, ma * 0.6, mb * 0.8] /* beside sand and pale clay the line takes their color: a paler one draws a net, a duller one is gray */
          : [l + (show === 'blend' ? 2 : l < 72 ? show === 'seen' ? 9 : ma > 6 ? 2 /* clay in a paler joint is a brick wall */ : 6 : -8), ma * (l < 50 || ma > 6 ? 0.7 : 0.45), mb * (l < 50 || ma > 6 ? 0.7 : 0.45)]));
      const far = (i: { color: string | null }) => { const [, p, q] = lab(i.color!), [, s, u] = lab(aim); return colorGap(i.color!, aim) + (cold ? 3 * Math.hypot(p - s, q - u) : 0) /* beside blue and green a brownish gray turns pink, and a blue one in green tile looks like a mistake */ + (over ? Math.max(0, lab(aim)[0] - lab(i.color!)[0]) * 0.8 : 0) /* rather too pale than dark lines in the white */ + (!over && !line0 && l < 60 ? Math.max(0, lab(i.color!)[0] - l - 9) * 2.2 + Math.max(0, l - lab(i.color!)[0] - 9) * 1.6 : 0) /* a pale net on deep tile is louder than another tint */; };
      const fits = (p: Product) => { const all = p.items.filter(i => i.color && !/translucent/i.test(i.name)), warm = all.filter(i => !(noGray && isGray(i)) && !(noWhite && lab(i.color!)[0] > 78)); return (warm.length ? warm : all).map(i => ({ p, i, far: far(i) + (warm.length ? 0 : 60) /* a line that has only what was refused */ })).sort((x, y) => x.far - y.far)[0]; };
      let hit = own && fits(own); if (!hit) return job.materials.find(m => m.type === 'grout')?.id;
      // Most lines have no green, no blue and no clay. Where the usual one has nothing near, another line has it, first one of the same maker.
      if (hit.far > 10) for (const p of wanted.products) if (p.kind === 'grout' && p !== own && p.wet === 'yes' && takesJoint(p, gap)) { const x = fits(p), more = p.maker === own!.maker ? 2 : 5; if (x && x.far + more < hit.far) hit = { ...x, far: x.far + more }; }
      const made = useProduct(job, c, hit.p, hit.i); job = made.job; return made.id;
    };
    // Two colors in one grout: a tone between them is the least loud on both.
    const both2 = k.way === 'beam' && other ? (() => { const [p, q] = [lab(tile.color), lab(other.color)]; return hexOf([p[0] + 0.42 * (q[0] - p[0]), p[1] * 0.6, p[2] * 0.6]); })() : undefined;
    const grout = groutBy(steps.length ? steps[Math.floor(steps.length * 0.7)].m.color /* near the pale end: there every line shows */ : tile.color, k.grout, joint, both2); if (!grout) return null;
    const line = c.products.find(p => p.id === job.materials.find(m => m.id === grout)?.product), alone = k.way === 'feature' || k.way === 'around', mateJoint = mate ? mate.m.sheet?.joint ?? Math.max(makersJoint(mate.p, false) ?? 0, inches(1 / 8)) : joint, mateGrout = alone && mate ? groutBy(mate.m.color, 'soft', mateJoint) ?? grout : grout; // other tile on the side walls has its own
    let layers: string[] = [];
    const wide = (s: Surface) => { const v = s.outline.map(p => p[0]); return Math.max(...v) - Math.min(...v); }, main = walls.toSorted((a, b) => wide(b) - wide(a))[0];
    for (const s of walls) {
      const m = other && (k.way === 'ribbed-wall' || alone) && s !== main ? other : tile, was = job, how: Cover = { grout: alone && m !== tile ? mateGrout : grout, joint: m === tile ? joint : alone ? mateJoint : m.sheet?.joint ?? joint, ...m.laidAs ? {} : alone ? m === tile ? tile.shape !== 'rectangle' ? {} : x.long / x.wide > 1.4 ? STAGGER : { pattern: 'running-bond', offset: 0.5 } /* squares in rows stand on all walls in another of the six */ : STAND : k.lay };
      let made; try { made = cover({ ...job, layers: job.layers.filter(l => l.surface !== s.id || l.type !== 'field') }, s, m, how); } catch { return null; }
      if (made.added.some(a => !a.product)) return null; // a size nobody sells
      job = made.job; layers.push(made.id); if (was === job) return null;
    }
    if (!(k.way === 'feature' || k.way === 'around')) job = joining(job, layers); // other tile round the corner has no rows to meet layers = layers.filter(id => job.layers.some(l => l.id === id));
    // The metal of the room, first of all: its trim takes a little of the wall, and the cuts are looked at beside it.
    let metal: Carried['metal'] = { ...metalOf(job, leadOf(job, ids)), said: [] };
    if (!askedMetal(start) && !job.parts.some(p => p.fixture) && /\b(warm|natural|cozy|earthy|oak|walnut|maple|cherry)\b/i.test(words) && ['nickel', 'chrome', 'black'].includes(metal.family)) metal = { ...metal, family: 'brass', why: 'warm, as the room is wished for' };
    job = withTrim(job, c, metal.family);
    // Wider cuts at the ends where that costs nothing elsewhere.
    const count = (j: Job, on: string[]) => { let narrow = 0, chips = 0; for (const s of j.surfaces) if (on.includes(s.id)) { const { layout } = tryLayout(j, s); for (const p of layout ? narrowPieces(j, layout) : []) if (Math.min(...p.material.size) > 70) narrow++; else chips++; } return { narrow, chips }; };
    if (tile.shape === 'rectangle') { const even = largestCuts(job, layers)?.job; if (even) {
      // Moved both ways, only sideways, or not at all: what mends the ends of the side walls may cut the row under the ceiling to a strip.
      const was = job, aside = { ...even, layers: even.layers.map(l => { const o = was.layers.find(z => z.id === l.id); return l.type === 'field' && o?.type === 'field' ? { ...l, origin: [l.origin[0], o.origin[1]] as [number, number] } : l; }) };
      const all = [even, aside, was].map(j => ({ j, n: count(j, ids) })), sum = (n: { narrow: number; chips: number }) => n.narrow * 4 + n.chips; job = all.sort((a, b) => sum(a.n) - sum(b.n))[0].j;
    } }
    else job = settled(job, tile, joint);
    // Small tile of a shape that no start and no other size saves from slivers all along the walls: better another design.
    if (['picket', 'fish-scale'].includes(tile.shape) && !mine.has(itemKey(x.p, x.i)) && (n => n.narrow + n.chips)(count(job, ids)) > SLIVERS) { hopeless.add(cutOf(x)); return null; }
    // Tile without straight joints leaves slivers round a niche nearly anywhere: a place and size near it is looked for, for a second or two.
    if (tile.shape !== 'rectangle') for (const s of walls) for (const o of s.openings.filter(o => o.type === 'niche' && !o.ready)) {
      const many = tryLayout(job, s).layout?.layers.reduce((n, y) => n + y.pieces.length, 0) ?? Infinity, own = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s.id)!, at = [tile.product, tile.sku, s.id, o.id, own.joint, ...own.origin].join('/');
      if (!cleared.has(at)) cleared.set(at, clearNiche(job, s.id, o.id, undefined, Math.min(120, Math.floor(36000 / many)))); const to = cleared.get(at); if (!to || to.was - to.now < 3) continue;
      const b = bounds([o.outline]), inch = (n: number) => start.units === 'in' ? `${Math.round(n / 25.4 * 4) / 4} in` : `${Math.round(n)} mm`;
      try { const next = resize(job, s.id, o.id, to.box); if (next.loose || next.unready) continue; job = next.job; moved.push(`${o.name} is ${inch(to.box.x1 - to.box.x0)} wide and ${inch(to.box.y1 - to.box.y0)} high in this design (it was ${inch(b.x1 - b.x0)} by ${inch(b.y1 - b.y0)}) and sits a little otherwise, so that the tile round it is cut well: ${to.was} narrow cuts on that wall became ${to.now}.`); } catch { /* it stays where it is */ }
    }
    const unit = start.units === 'in' ? inches(1) : 1, at = 1 + Math.floor(chance(`${key}/${name}/w`) * 90), wave = start.units === 'in' ? 13 : 330;
    // The line between two colors goes over a niche or under it, never through it.
    const low = Math.min(...main.outline.map(p => p[1])), high = Math.max(...main.outline.map(p => p[1])) - low, holes = walls.flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => { const y = o.outline.map(p => p[1]), foot = Math.min(...s.outline.map(p => p[1])); return [Math.min(...y) - foot, Math.max(...y) - foot]; }));
    let line2 = high * 0.66; const cut = holes.find(([a, b]) => line2 > a - tile.size[0] / 2 && line2 < b + tile.size[0] / 2); if (cut) line2 = cut[1] + tile.size[0] / 2 + 10 < high * 0.84 ? cut[1] + tile.size[0] / 2 + 10 : cut[0] - tile.size[0] / 2 - 10;
    let high2: string | null = null;
    try {
      if (steps.length) { const names = Object.fromEntries(tones.map((m, i) => [`t${i}`, m.id])); job = compose(job, { surfaces: ids, tiles: names, paint: [{ tiles: Object.keys(names), tone: `clamp(${tall ? '1.12 * y / h - 0.06' : 'y / h'} + ${tall ? 0.16 : 0.24} * (noise(x / ${wave}, y / ${wave * 2}, ${at}) - 0.5), 0, 1)`, spread: 1 }], unit, keepNumbers: true }).job; }
      else if (other && k.way === 'below') {
        // Each color in its own grout, as a setter does it where a level line parts them: in one grout, customers saw a dark cage on the pale tile or a pale net on the deep one before they saw anything else.
        const upper = groutBy(other.color, 'blend', joint) ?? grout; high2 = upper;
        for (const s of walls) {
          const { layout } = tryLayout(job, s), foot = Math.min(...s.outline.map(p => p[1])), whole = layout?.layers.flatMap(l => l.pieces).map(p => bounds([p.whole])) ?? [], at = whole.map(b => b.y0).sort((p, q) => Math.abs(p - foot - line2) - Math.abs(q - foot - line2))[0]; if (at === undefined) return null;
          const b = bounds([s.outline]), y = at - joint / 2; job = cover(job, s, other, { grout: upper, joint, ...k.lay, region: [[b.x0 - 1, y], [b.x1 + 1, y], [b.x1 + 1, b.y1 + 1], [b.x0 - 1, b.y1 + 1]] }).job;
        }
      }
      else if (other && k.way === 'beam') { const row = chain(main, walls), before = row.slice(0, row.indexOf(main)).reduce((n, s) => n + wide(s), 0), mid = (before + wide(main) / 2 + high * 0.52) / unit, half = Math.min(wide(main), high) * 0.2 * Math.SQRT2 / unit; job = compose(job, { surfaces: row.map(s => s.id), tiles: { ground: tile.id, light: other.id }, paint: [{ tiles: ['ground'] }, { tiles: ['light'], where: `abs(x + y - ${mid.toFixed(2)}) < ${half.toFixed(2)}` }], unit, keepNumbers: true }).job; }
      else if (other && k.way === 'mingled') job = compose(job, { surfaces: ids, tiles: { most: tile.id, some: other.id }, paint: [{ tiles: ['most'] }, { tiles: ['some'], where: '0.36', seed: at }], unit, keepNumbers: true }).job;
    } catch { return null; }
    // The rest of the room, by the rules of carry_idea.
    const warmWall = ['clay', 'sand', 'gold', 'rose', 'brown'].includes(hueOf(tile.color));
    const slim = (at: Surface[]): Cand | undefined => able.filter(y => SLIM(y) && y.p.body !== 'stone' && colorGap(y.m.color, tile.color) < (whitish(tile.color) ? 9 : 7) && suits(start, at, y)).map(y => ({ y, far: colorGap(y.m.color, tile.color) + Math.hypot(lab(y.m.color)[1] - lab(tile.color)[1], lab(y.m.color)[2] - lab(tile.color)[2]) * 1.5 /* a blue green in a yellow green wall shows at once */ + trust(y) * 0.5 + (y.p.maker === x.p.maker ? -4 : 0) + (y.wide < 2.4 ? 2 : 0) })).sort((a, b) => a.far - b.far)[0]?.y;
    const lead = leadOf(job, ids), rest = restOf(job, ids);  const places: Placed[] = [], extra: string[] = moved, isMine = (m: Material) => picks.some(p => p.p.id === m.product && (p.i.sku ?? '') === (m.sku ?? '')), field = (j: Job, id: string) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region)!;
    const wallTiles = steps.length ? tones : other ? [tile, other] : cross ? [tile, cross] : [tile], how = `${patternWords(field(job, ids[0]).pattern)}${Math.abs(field(job, ids[0]).rotationDeg) === 90 ? ', on end' : ''}${high2 && high2 !== grout ? `, the upper color in a grout of its own, ${job.materials.find(m => m.id === high2)!.name}` : ''}`;
    places.push({ where: 'Walls', tile: wallTiles, grout: job.materials.find(m => m.id === grout)!.name, how, picked: wallTiles.some(isMine) });
    if (rest.length) try {
      const made = carry(job, wanted, k.carry, lead); job = made.job; extra.push(...made.notes.filter(n => !/^The curb is one strip/.test(n)));
      // A floor tile that was picked takes the place of the one found, in every second design.
      for (const p of made.places) {
        const on = p.surfaces.map(id => job.surfaces.find(s => s.id === id)!), curbs = on.filter(s => /curb/i.test(s.id)), bench = on.some(s => !/curb/i.test(s.id)), own = (p.place === 'pan' || p.place === 'floor') && (drafts.length % 2 === 0 || forFloor.size) ? picks.find(y => (!forFloor.size || forFloor.has(itemKey(y.p, y.i))) && !onWall.some(w => w.m.id === y.m.id && wallTiles.some(isMine)) && suits(start, on, y) && (p.place === 'floor' ? !y.small : y.small)) : undefined;
        // In stars and scales a niche is only scraps at its narrow sides. There slim tile in the same color, as in the design that was liked best.
        if (p.place === 'niche' && ['star', 'fish-scale', 'picket'].includes(tile.shape)) {
          const y = slim(on);
          if (y) { const gap = y.m.sheet?.joint ?? Math.max(makersJoint(y.p, false) ?? 0, inches(1 / 8)), m = take(y), line = groutBy(y.m.color, 'blend', gap) ?? grout; for (const s of on) job = cover(job, s, m, { grout: line, joint: gap, ...STAND }).job; places.push({ where: 'Niche', tile: [m], grout: job.materials.find(z => z.id === line)!.name, how: 'slim tile in the color of the walls', picked: isMine(m) }); continue; }
        }
        let m = p.tile, g = p.grout; const white = wallTiles.every(z => whitish(z.color)), mine = own ?? (p.place === 'pan' ? lowest('pan', on, white) : null), slab = p.place === 'curb' && curbs.length && !(m && isMine(m)) ? lowest('curb', curbs, white, warmWall) : null; if (mine) { m = take(mine); const j = m.sheet?.joint ?? inches(1 / 8), floorLine = groutLineFor(job, wanted, j, line?.id), [fl, fa, fb] = lab(m.color), aim = mine !== own && fa < -6 && fl < 60 ? '#cfc6b4' /* a green or blue floor: no line has its color, and a gray one is cold */ : mine !== own && fl > 80 ? '#dacaaf' /* cream under a pale floor: one sees the hexagons, and a gray joint made the whole floor look gray */ : hexOf([fl - 6, fa * 0.5, fb * 0.5]), tint = floorLine?.items.filter(i => i.color).toSorted((a, b) => colorGap(a.color!, aim) - colorGap(b.color!, aim))[0]; /* its own grout, not that of the wall */ if (floorLine && tint) { const made = useProduct(job, c, floorLine, tint); job = made.job; g = job.materials.find(z => z.id === made.id)!; } else g = job.materials.find(z => z.id === grout)!; for (const s of on) job = cover(job, s, m, { grout: g.id, joint: j }).job; }
        if (slab) {
          // Strips sawn from large tile: mosaic and bricks leave scraps on a curb, most of them on its inside.
          const s2 = take(slab), j = Math.max(inches(1 / 8), makersJoint(slab.p, false) ?? 0), line2 = groutLineFor(job, wanted, j, line?.id), pale = line2?.items.filter(i => i.color).toSorted((a, b) => colorGap(a.color!, slab.m.color) - colorGap(b.color!, slab.m.color))[0]; let curbGrout = grout; if (line2 && pale) { const made = useProduct(job, c, line2, pale); job = made.job; curbGrout = made.id; }
          for (const s of curbs) { const b = bounds([s.outline]), flat = b.x1 - b.x0 > b.y1 - b.y0; job = cover(job, s, s2, { grout: curbGrout, joint: j, pattern: 'grid', turned: s2.size[0] > s2.size[1] === flat ? 0 : 90 }).job; }
          places.push({ where: 'Curb', tile: [s2], grout: job.materials.find(z => z.id === curbGrout)!.name, how: 'one strip wide, sawn from large tile; a slab in one piece comes from a stone shop', picked: false }); if (!bench) continue;
        }
        places.push({ where: { pan: 'Shower floor', floor: 'Floor', niche: 'Niche', curb: bench ? curbs.length && !slab ? 'Curb and bench' : 'Bench' : 'Curb', walls: 'Other walls' }[p.place], tile: m ? [m] : [], grout: g?.name ?? '', how: m ? '' : 'the wall runs on into it', picked: !!m && isMine(m) });
      }
      // A bench belongs to the walls: its upright sides wear their tile, on end, and one sits on the same large pale tile as on the curb. In small hexagons from the shower floor it looked like a box somebody had left there.
      const seats = rest.filter(s => /bench|seat/i.test(s.id)); if (seats.length) {
        const up = seats.filter(s => s.place.tiltDeg > 45), flat = seats.filter(s => s.place.tiltDeg <= 45), side = places.find(p => p.where === 'Niche' && p.how.startsWith('slim'))?.tile[0], shaped = tile.shape !== 'rectangle' || !!tile.sheet, kin = shaped && !steps.length && !side && up.length ? slim(up) : undefined, m = steps.length ? tile.sheet ? null : tile /* the color at the foot */ : !shaped ? k.way === 'below' || k.way === 'beam' || !alone ? tile : other! : side ?? (kin ? take(kin) : null);
        if (m && up.length) { const own = m === tile ? grout : m === other ? mateGrout : groutBy(m.color, 'blend', joint) ?? grout, gap = m === tile ? joint : mateJoint; for (const s of up) job = cover(job, s, m, { grout: own, joint: gap, ...k.lay && k.lay.turned !== 90 && k.lay.pattern === 'grid' ? GRID : STAND }).job; places.push({ where: 'Bench, sides', tile: [m], grout: job.materials.find(z => z.id === own)!.name, how: 'the tile of the walls', picked: isMine(m) }); }
        const top = flat.length ? lowest('curb', flat, false, warmWall) : null; if (top) { const s2 = take(top), j = Math.max(inches(1 / 8), makersJoint(top.p, false) ?? 0), tint = groutLineFor(job, wanted, j, line?.id)?.items.filter(i => i.color).toSorted((a, b) => colorGap(a.color!, top.m.color) - colorGap(b.color!, top.m.color))[0], of = tint && groutLineFor(job, wanted, j, line?.id); let g = grout; if (of && tint) { const made = useProduct(job, c, of, tint); job = made.job; g = made.id; }
          for (const s of flat) { const b = bounds([s.outline]), long = b.x1 - b.x0 > b.y1 - b.y0; job = cover(job, s, s2, { grout: g, joint: j, pattern: 'grid', turned: s2.size[0] > s2.size[1] === long ? 0 : 90 }).job; } places.push({ where: 'Bench, top', tile: [s2], grout: job.materials.find(z => z.id === g)!.name, how: 'large tile cut to size; a slab in one piece comes from a stone shop', picked: false }); }
        // What the tile of the shower floor was to do on the bench is no longer so.
        const at = places.findIndex(p => p.where === 'Bench'); if (top && at >= 0) { if (m) places.splice(at, 1); else places[at] = { ...places[at], where: 'Bench, sides' }; }
      }
      // Water stands in a relief that lies flat: sills and the top of a curb get the smooth tile of the series, or that of the shower floor.
      const wetLying = tile.bumps ? rest.filter(s => s.type !== 'floor' && Math.abs(s.place.tiltDeg) < 45 && job.materials.find(m => m.id === field(job, s.id)?.material)?.bumps) : [], smooth = wetLying.length ? partner(KINDS.wall, x) : null, pan = job.surfaces.find(s => s.type === 'floor' && s.wet), under = pan && field(job, pan.id);
      if (wetLying.length) { const m = smooth ? take(smooth) : under && job.materials.find(z => z.id === under.material); if (m) { for (const s of wetLying) job = cover(job, s, m, { grout, joint: m.sheet?.joint ?? joint, ...smooth ? { pattern: 'grid', turned: 90 } : {} }).job; places.push({ where: 'What lies flat (sill, curb)', tile: [m], grout: '', how: 'smooth, so that no water stands in it', picked: isMine(m) }); } }
    } catch (e) { extra.push(`The rest of the room is not laid yet: ${(e as Error).message}`); }
    job = withMetal(withKitchen(job, ids, words, metal.family), c, metal.family);
    job = sealantToMatch(job, c, job.layers.map(l => l.id)).job;
    const tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), { narrow, chips } = count(job, tiled.map(s => s.id)), warnings = [...new Set(tiled.flatMap(s => materialWarnings(job, s.id).filter(w => w.unsuitable).map(w => w.text)))];
    const word = wordOf(x), second = mate ? wordOf(mate) : steps.length ? wordOf(steps.at(-1)!) : '', close = second === word && k.way === 'mingled' ? `two shades of ${word}` : null;
    return { kind: name, name: cap(close ? `${close}, mingled` : k.name(word, second)), why: k.why, job, places, metal, picked: places.some(p => p.picked), narrow, chips, warnings, notes: extra };
  };
  const keep = (d: Draft, x: Cand) => { drafts.push(d); usedColor.push(x.m.color); usedItem.add(x.m.id); usedSeries.set(x.series, (usedSeries.get(x.series) ?? 0) + 1); };
  /** The same tile in the same pattern is there already: a second shade strewn in makes no other design. */
  const twin = (d: Draft) => { const first = (x: Draft) => x.places[0], [a] = first(d).tile; return ['squares', 'glaze', 'mingled'].includes(d.kind) && drafts.some(e => ['squares', 'glaze', 'mingled'].includes(e.kind) && first(e).how === first(d).how && first(e).tile[0]?.product === a.product && first(e).tile[0]?.sku === a.sku); };
  const room = (k: Kind, own = false) => (own ? k !== KINDS.back /* picked tile has “feature” for that */ : !k.pickOnly) && (!k.on || k.on === (tall ? 'wall' : 'strip'));

  // Picked tile first: in about half of them, each color in the kind that suits it, and the first of them soon.
  const half = Math.ceil(count / 2), order = [5, 0, 1, 3, 2, 4], taken = new Set<number>();
  if (onWall.length) {
    const pickColors = [...new Map(onWall.map(x => [`${x.series}/${x.called}`, x])).keys()];
    for (let round = 0; round < half * 2 && usedPick.size < half; round++) {
      const color = pickColors[round % pickColors.length], tiles = onWall.filter(x => `${x.series}/${x.called}` === color), tries = kinds.filter(([n, k]) => !noKind(n) && room(k, true) && !taken.has(k.step)).sort((a, b) => Number(a[1].pickOnly ?? false) - Number(b[1].pickOnly ?? false) || Number(b[1].asked.test(words)) - Number(a[1].asked.test(words)) || order.indexOf(a[1].step) - order.indexOf(b[1].step));
      let done = false;
      for (const [n, k] of tries) { const x = tiles.find(y => k.fits(y)); if (!x) continue; usedItem.delete(x.m.id); const d = draft(n, k, x); if (!d || twin(d)) continue; keep(d, x); taken.add(k.step); usedPick.add(n); done = true; break; }
      // Large stone and the like: laid as it is sold, once.
      if (!done && !usedPick.has(color) && !drafts.some(d => d.places[0].tile.some(m => m.product === tiles[0].p.id))) { const x = tiles.toSorted((a, b) => b.long - a.long).find(y => y.long < 50) ?? tiles[0], k: Kind = { step: 0, fits: () => true, tone: ['pale'], grout: 'blend', carry: 'calm', asked: /x/, lay: x.m.laidAs || x.m.shape !== 'rectangle' ? undefined : x.long / x.wide > 1.4 ? { pattern: 'running-bond', offset: 1 / 3 } : GRID, name: w => `Your tile in ${w}, laid plainly`, why: 'The tile that was picked, laid without any trick so that it can be seen as it is, with the room chosen to go with it.' }, d = draft('as-sold', k, x); if (d) { keep(d, x); taken.add(taken.has(0) ? [1, 3, 4].find(s => !taken.has(s)) ?? 2 : 0); usedPick.add(color); } }
    }
  }
  for (const step of [0, 1, 5, 2, 3, 4]) { // the bold one has nothing but its color, so it chooses before the others
    if (drafts.length >= count) break; if (taken.has(step)) continue;
    const list = kinds.filter(([n, k]) => k.step === step && !noKind(n) && room(k)).map(([n, k]) => ({ n, k, at: chance(`${key}/${n}`) - (k.asked.test(words.toLowerCase()) ? 0.6 : 0) + (k.late ? 2 : 0) + (step === 0 && k.colored && (strong.length || pale) ? 0.8 : 0) /* one of the six is white */ + (n === 'beam' && said.calm ? 1 : 0) - (n === 'star' && (['white', 'clay'].includes(hueAt(step)) || !!shade && !only) ? 0.6 : 0) /* stars in white or clay, drawn by the grout: the best liked of all */ + (['blue', 'teal', 'green'].includes(vivid(step)) ? n === 'back' ? 1 : n === 'rising' && vivid(step) === 'green' ? -0.5 : 0 : n === 'gradient' ? 1.6 : n === 'rising' ? 0.8 : 0) + (muted && k.way === 'gradient' ? 2 : 0) /* a fade in blue and green is what the owner graded best of all kinds, twice; AI customers thought of a hotel pool, and that counts less. In sand and clay nobody has graded one */ - (n === 'wall' && said.calm ? 3 : 0) /* ribs on one wall are calm, on three they are heavy */ + (n === 'glaze' && drafts.some(d => d.kind === 'squares') ? 1 : 0) })).sort((a, b) => a.at - b.at); fill(list);
  }
  // Where a step has nothing near these colors, another kind comes instead, in any color that is left.
  if (drafts.length < count) for (const loose of [false, true]) for (const [n, k] of kinds) if (drafts.length < count && !noKind(n) && room(k) && (loose || !drafts.some(d => d.kind === n))) fill([{ n, k }], loose);
  function fill(list: { n: KindName; k: Kind }[], loose = false): void {
    // First in the color of the step, then, where nobody makes it so, in a quiet one beside it.
    for (const hue of [undefined, ...(['white', 'sand'] as HueName[]).filter(h => !noHue.has(h))]) for (const { n, k } of list) for (const tone of loose ? (['soft', 'mid', 'deep', 'pale'] as Tone[]) : /* one of the six is white, and star and cross can be */ n === 'star' && !usedColor.some(whitish) && !only ? ['pale', ...tonesOf(n, k)] as Tone[] : tonesOf(n, k).filter(t => t !== 'pale' || !only)) {
      if (k.colored && (tone === 'pale' || hue === 'white')) continue; if (k.warm && !['clay', 'sand', 'gold', 'brown'].includes(hue ?? vivid(k.step))) continue;
      const aim = aimOf(k.step, tone, hue ?? (k.colored ? vivid(k.step) : undefined)), needs: Fits = k.way === 'gradient' ? y => { const l = ladder(y); return l.length >= (k === KINDS.gradient ? 5 : 4) && evenly(l) < (k === KINDS.gradient ? 32 : 38); } : k.way ? y => !!partner(k, y) : () => true;
      const x = best(k, n, aim, null, needs, k.way === 'gradient' ? y => { const l = ladder(y); return evenly(l) * 0.6 - l.length * 2.5 + (y.wide > 1.5 && y.small ? 22 : 0); } : undefined), d = x && draft(n, k, x); if (x && d) { keep(d, x); return; }
    }
  }
  const at = (d: Draft) => d.kind === 'as-sold' ? 0 : KINDS[d.kind].step; drafts.sort((a, b) => at(a) - at(b));
  for (const [i, d] of drafts.entries()) { const same = drafts.slice(0, i).filter(x => x.name === d.name || x.name.startsWith(`${d.name} (`)).length; if (same) d.name = `${d.name} (${same + 1})`; }
  const nowhere = (wish?.picks ?? []).filter(p => p.state === 'sure' && !drafts.some(d => d.places.some(x => x.tile.some(m => p.tiles.some(t => t.product === m.product && (t.item === m.sku || !m.sku)))))); if (nowhere.length) notes.push(`In none of these: ${nowhere.map(p => `“${p.said}”`).join(', ')}. Lay it yourself with lay_tile, or tell the customer why it does not go there.`);
  const unsure = (wish?.picks ?? []).filter(p => p.state === 'open' && p.tiles.length); if (unsure.length) notes.push(`Not used, because it is not settled which tile is meant: ${unsure.map(p => `“${p.said}”`).join(', ')}. Settle it with start_session, then ask again.`);
  if (drafts.length < count) notes.push(`Only ${drafts.length} here: the catalog has no more that differs enough. Leave something out of “not”, or design the others with lay_tile and compose.`);
  return { drafts, hues: [...new Set([...asked, ...picked])], notes };
}

/** What a design changes in a job. The rest (client, prices, records) belongs to the job. */
const laidOf = ({ surfaces, layers, materials, composed, parts, things, build }: Job): Partial<Job> => ({ surfaces, layers, materials, composed, parts, things, build });
/** Puts the designs into the job as designs to choose from, with the first one open. A design that is there already stays, before them. */
export function withRound(job: Job, drafts: Draft[]): { job: Job; ids: string[] } {
  const ids: string[] = []; let now = onWood(job);
  for (const [i, d] of drafts.entries()) {
    const empty = i === 0 && !job.layers.length && !job.choices;
    if (empty) { now = { ...now, ...laidOf(d.job) }; continue; }
    now = addChoice(now, d.name); if (i === 1 && !ids.length) { const first = now.choices![0].id; now = changeChoice(now, first, { name: drafts[0].name, note: drafts[0].why }); ids.push(first); }
    now = changeChoice({ ...now, ...laidOf(d.job) }, now.openChoice!, { note: d.why }); ids.push(now.openChoice!);
  }
  return { job: ids.length ? openChoice(now, ids[0]) : now, ids };
}
/** One design in a few lines. */
export function draftLines(d: Draft): string[] {
  return [`${d.name}. ${d.why}`, ...d.places.map(p => `  ${p.where}: ${p.tile.length ? p.tile.map(m => `${tileWords(m)}${m.sku ? `, item ${m.sku}` : ''}`).join(' + ') : p.how}${p.tile.length && p.how ? `; ${p.how}` : ''}${p.grout ? `; grout ${p.grout}` : ''}${p.tile.length ? p.picked ? ' (PICKED BY THE CUSTOMER)' : ' (found by the app)' : ''}`), `  Metal: ${d.metal.family}, ${d.metal.why}.`];
}
