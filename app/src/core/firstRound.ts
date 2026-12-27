// The first round of a design session: six finished designs of one space, from quiet to bold, each of another kind and in another color, from tile of the catalog.
//
// They are starts. What goes into them follows what the owner's customers liked (docs/DESIGNING.md): the tile itself laid well, a familiar shape with a grout one can see,
// a gradient of small tile with many steps, two tiles that belong together, relief in one color, one deep color. No figures are made up here. Who designs looks at them, names them and goes on.
// The rest of the room (shower floor, niche, curb, floor, metal) is chosen by core/roomIdea.ts; which tile may lie where, by core/suggest.ts. The same job gives the same six; `seed` and `not` give others.
import { addChoice, changeChoice, openChoice } from './choices.ts';
import { makersJoint, materialWarnings, narrowPieces } from './checks.ts';
import { compose } from './compose.ts';
import { tryLayout } from './findings.ts';
import { groutLineFor, isGray, refusesGray, sealantToMatch } from './grouts.ts';
import type { FieldLayer, Job, Material, Surface } from './job.ts';
import { largestCuts } from './largest.ts';
import { cover, type Cover } from './lay.ts';
import { colorKey, hexOf, photographed } from './looks.ts';
import { itemKey, pickedItems } from './picks.ts';
import { useProduct, type Catalog } from './products.ts';
import { carry, leadOf, metalOf, restOf, tileWords, type Carried, type Carry } from './roomIdea.ts';
import { candidates, placesOf, suits, type Cand } from './suggest.ts';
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
  clay: { said: /\b(terra ?cotta|clay|rust|orange|copper|brick|caramel|mediterranean|spanish|adobe|earth\w*)/, name: 'clay', deep: '#94502f', mid: '#b36c48', soft: '#d3a988', beside: '#c39355' },
  gold: { said: /\b(yellow|gold(?:en)?|honey|ochre|mustard|amber)/, name: 'honey', deep: '#9a7440', mid: '#c0924f', soft: '#e2c795', beside: '#b36c48' },
  rose: { said: /\b(pink|rose|blush|coral|peach)/, name: 'rose', deep: '#8f585d', mid: '#c98f80', soft: '#e5c7ba', beside: '#b36c48' },
  sand: { said: /\b(cream|sand\w*|beige|tan|warm|natural|neutral|taupe|linen|wood\w*|cozy|earthy)/, name: 'sand', deep: '#947a5c', mid: '#bda586', soft: '#ddcfb8', beside: '#b36c48' },
  white: { said: /\b(white|bright|light|clean|airy)/, name: 'white', deep: '#cfc8ba', mid: '#e2dccf', soft: '#efebe1', beside: '#a3b19c' },
  gray: { said: /\b(gr[ae]y|concrete|silver|stone)/, name: 'gray', deep: '#5b5f60', mid: '#8e9192', soft: '#c6c7c3', beside: '#56809c' },
  dark: { said: /\b(black|dark|moody|dramatic|charcoal)/, name: 'dark', deep: '#26282a', mid: '#46494b', soft: '#8b8c89', beside: '#1f3f58' },
  brown: { said: /\b(brown|chocolate|walnut|bronze)/, name: 'brown', deep: '#5b4132', mid: '#8b674c', soft: '#c4a98c', beside: '#94502f' },
} as const satisfies Record<string, Hue>;
export type HueName = keyof typeof HUES;
const STRONG: HueName[] = ['green', 'teal', 'blue', 'clay', 'gold', 'rose', 'gray', 'dark', 'brown'], CALM = /\b(calm|spa|quiet|serene|zen|relax\w*|soft|peaceful|simple|minimal\w*)\b/;
/** Metal is spoken of in colors, but is no color of the tile. */
const METAL = /\b(?:brass|gold|bronze|copper|silver|black|nickel|chrome)\s+(?:fixtures?|faucets?|hardware|fittings?|trim|taps?|metal|handles?)\b/g, REFUSED = /\b(?:no|not|without|never|don'?t (?:like|want)|do not (?:like|want)|hates?|avoid|nothing|instead of)\s+(?:too |very |any |much |more |so )*([a-z -]{2,40}?)(?=[,.;!]|\band\b|\bbut\b|$)/g;
/** “Dark blue” is a blue, not something dark and something blue. */
const SHADE = /\b(?:dark|deep|light|pale|bright|soft|warm|rich)(?:er)?[ -](?=(?:blue|green|teal|gr[ae]y|brown|pink|rose|red|clay|navy|sage|olive|white|wood|beige)\b)/g;
/** Colors a customer asked for and those they refused, in their own order. */
export function huesIn(words: string): { want: HueName[]; no: HueName[]; calm: boolean; /** Rather no deep color at all. */ light: boolean } {
  const all = words.toLowerCase().replace(/[’]/g, "'").replace(METAL, ' ').replace(SHADE, ''), refused = [...all.matchAll(REFUSED)].map(m => m[1]).join(' '), left = all.replace(REFUSED, ' '), names = Object.keys(HUES) as HueName[];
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
/** What a color is called in the name of a design. */
export function colorWord(hex: string): string { const h = hueOf(hex), [l] = lab(hex), base = h === 'sand' ? l > 80 ? 'cream' : 'sand' : h === 'dark' ? 'charcoal' : HUES[h].name; return h === 'white' ? 'warm white' : ['green', 'teal', 'blue', 'gray', 'rose', 'brown'].includes(h) ? `${l < 38 ? 'deep ' : l > 66 ? 'pale ' : ''}${base}` : base; }

// ---- The kinds of design ----
type Fits = (x: Cand) => boolean;
const brick: Fits = x => x.m.shape === 'rectangle' && !x.small && !x.m.laidAs, flat: Fits = x => !x.m.bumps || x.m.bumps === 'grain', sized = (w0: number, w1: number, l0: number, l1: number): Fits => x => x.wide >= w0 && x.wide <= w1 && x.long >= l0 && x.long <= l1, both = (...f: Fits[]): Fits => x => f.every(g => g(x));
const GLAZE: Fits = x => x.kind === 'handmade' || x.kind === 'plain', SLIM = both(brick, flat, GLAZE, sized(1.9, 3.6, 7.5, 12.6)), SHINY: Fits = x => x.m.finish === 'gloss' || x.m.finish === 'satin', MATTE: Fits = x => x.m.finish === 'matte';
const RIBS: Fits = both(brick, x => x.m.bumps === 'flutes' || x.m.bumps === 'waves' && GLAZE(x), sized(1.9, 12.6, 7.5, 24.5)), SHORT: Fits = x => x.long < 13, SQUARE = both(brick, flat, sized(3.7, 5.6, 3.7, 5.6)), CHIP: Fits = x => x.small && !x.m.laidAs && x.m.shape === 'rectangle' && x.long / x.wide < 1.1 && x.wide > 0.8 && x.wide < 2.3 && flat(x);
const STAND = { pattern: 'grid', turned: 90 } as const, STAGGER = { pattern: 'running-bond', offset: 0.5, turned: 90 } as const, GRID = { pattern: 'grid' } as const, WOVEN = { pattern: 'herringbone', turned: 45 } as const;
type Tone = 'deep' | 'mid' | 'soft' | 'pale' | 'beside';
type Kind = {
  /** Where on the way from quiet to bold it stands, 0 to 5: one of each is taken. */ step: number; fits: Fits; rather?: Fits; tone: Tone[]; lay?: Pick<Cover, 'pattern' | 'offset' | 'turned'>; grout: 'blend' | 'soft' | 'seen'; carry: Carry; /** Words that ask for it. */ asked: RegExp;
  way?: 'gradient' | 'below' | 'mingled' | 'ribbed-wall'; /** Only on whole walls, or only where the tile is a strip above a counter. */ on?: 'wall' | 'strip'; name: (color: string, other: string) => string; why: string;
};
const PALE = '#eee9dd';
export const KINDS = {
  stacked: { step: 0, fits: SLIM, rather: SHINY, tone: ['pale', 'soft'], lay: STAND, grout: 'soft', carry: 'light', asked: /\b(stack\w*|upright|vertical|modern|simple|minimal\w*|clean)\b/, name: c => `${c}, set upright`, why: 'One slim tile stands on end, joint above joint: quiet, and the wall looks taller.' },
  squares: { step: 0, fits: both(SQUARE, x => x.kind === 'handmade'), tone: ['soft', 'pale'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(hand ?made|zellige|square|artisan|imperfect|moroccan|rustic)\b/, name: c => `Small squares in ${c}`, why: 'Small squares with a handmade look, each a little lighter or darker than the next. That play of shades is the pattern.' },
  matte: { step: 0, fits: both(brick, flat, MATTE, x => ['handmade', 'plain', 'concrete'].includes(x.kind), sized(1.9, 4.3, 7.5, 12.6)), tone: ['soft', 'pale'], lay: STAGGER, grout: 'blend', carry: 'calm', asked: /\b(matte|earthy|natural|soft|plaster|not (?:shiny|glossy))\b/, name: c => `Matte ${c}, offset upright`, why: 'Matte tile that takes the light softly, on end with every second column moved by half. Nothing shines, nothing shouts.' },
  star: { step: 1, fits: x => x.m.shape === 'star', tone: ['mid', 'pale', 'deep'], grout: 'seen', carry: 'calm', asked: /\b(star|cross|moroccan|spanish|mediterranean|pattern\w*|tile with a shape)\b/, name: c => `Star and cross in ${c}`, why: 'Stars and crosses in one color, drawn by the line of the grout alone: an old pattern that people know and like.' },
  scale: { step: 1, fits: x => x.m.shape === 'fish-scale', tone: ['mid', 'deep', 'soft'], grout: 'seen', carry: 'light', asked: /\b(fish ?scale|scallop\w*|mermaid|fans?|curv\w*|round\w*)\b/, name: c => `Fish scale in ${c}`, why: 'Small scales in one color. Seen from the door it is one color, seen from near a soft pattern.' },
  picket: { step: 1, fits: both(x => x.m.shape === 'picket', x => GLAZE(x) && x.wide > 1.4), tone: ['mid', 'soft', 'deep'], grout: 'seen', carry: 'light', asked: /\b(pickets?|hexagon\w*|pointed|geometric)\b/, name: c => `Pickets in ${c}`, why: 'Slim tile with pointed ends, so the rows lock into each other and the grout draws a fine net.' },
  gradient: { step: 2, fits: CHIP, way: 'gradient', on: 'wall', tone: ['deep'], lay: GRID, grout: 'blend', carry: 'light', asked: /\b(gradient|ombre|fade\w*|mosaic|blend\w*|sunset|water)\b/, name: (c, o) => `${c} rising into ${o}`, why: 'Small mosaic goes from one color at the foot to a pale one at the top in small steps that mingle, all from one series.' },
  rising: { step: 2, fits: both(SLIM, SHINY), way: 'gradient', on: 'wall', tone: ['deep'], lay: STAGGER, grout: 'blend', carry: 'light', asked: /\b(gradient|ombre|fade\w*|tall)\b/, name: (c, o) => `${c} growing up into ${o}`, why: 'Slim upright tile, dense in color at the foot and loosening into the pale one above, as grass grows.' },
  bricks: { step: 2, on: 'strip', fits: both(brick, flat, GLAZE, sized(1.9, 3.6, 5.5, 12.6)), rather: x => x.kind === 'handmade', tone: ['soft', 'mid', 'deep'], lay: { pattern: 'running-bond', offset: 0.5 }, grout: 'soft', carry: 'light', asked: /\b(brick|subway|classic|traditional|farm ?house)\b/, name: c => `Slim bricks in ${c}`, why: 'Slim bricks, each row moved by half: everybody knows it, so the color and the surface may speak.' },
  below: { step: 3, fits: both(brick, flat, GLAZE, sized(1.9, 6.2, 3.7, 12.6)), rather: SLIM, way: 'below', on: 'wall', tone: ['mid', 'deep'], lay: STAND, grout: 'soft', carry: 'light', asked: /\b(two[- ]tone|half|classic|traditional|wainscot)\b/, name: (c, o) => `${c} below, ${o} above`, why: 'Two colors of one series in one size: the stronger one stands well over half way up, the pale one opens the room above it.' },
  mingled: { step: 3, fits: both(SQUARE, GLAZE, x => strength(x.m.color) > 7), way: 'mingled', tone: ['mid', 'soft'], lay: GRID, grout: 'blend', carry: 'calm', asked: /\b(hand ?made|zellige|mixed?|playful|colou?rful|warm)\b/, name: (c, o) => `${c} and ${o}, mingled`, why: 'Two neighboring colors of one series laid by chance, two to one, so that the wall is alive without a pattern.' },
  wall: { step: 4, fits: RIBS, rather: SHORT, way: 'ribbed-wall', on: 'wall', tone: ['soft', 'mid'], lay: STAND, grout: 'blend', carry: 'calm', asked: /\b(texture\w*|relief|modern|accent|feature)\b/, name: c => `One ribbed wall in ${c}`, why: 'Two tiles of one series in one color: ribbed on the back wall, smooth on the others. Only the light tells them apart.' },
  ribs: { step: 4, fits: RIBS, rather: SHORT, tone: ['soft', 'deep', 'pale'], lay: STAND, grout: 'blend', carry: 'light', asked: /\b(texture\w*|relief|flut\w*|ribb?\w*|waves?|modern|3d)\b/, name: c => `Ribs in ${c}`, why: 'Tile with a relief, in one color with a grout that disappears. The shadows are the design, and they move with the day.' },
  herringbone: { step: 5, fits: both(SLIM, SHINY), rather: x => x.kind === 'handmade', tone: ['deep', 'beside', 'soft'], lay: WOVEN, grout: 'blend', carry: 'light', asked: /\b(herringbone|chevron|zig ?zag|elegant|bold|dramatic|luxur\w*|classic)\b/, name: c => `${c} herringbone`, why: 'One strong glaze woven in herringbone, on every wall. The bold one: a single color, and all of it.' },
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
const off = (want: string, has: string) => { const [p, q] = [lab(want), lab(has)], c = strength(want); return Math.hypot((p[0] - q[0]) * 0.8, p[1] - q[1], p[2] - q[2]) + (c > 10 ? Math.max(0, c - strength(has)) * 0.8 : 0) + Math.max(0, strength(has) - Math.max(c, 8) - 4) * 0.6 /* louder than it was asked for */; };
/** Another hue is another color, however near it is in light. */
const answers = (want: string, has: string) => { const [p, q] = [lab(want), lab(has)], c = strength(want); if (c < 11) return strength(has) < 20; const g = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180 / Math.PI; return strength(has) > c * 0.42 && Math.min(g, 360 - g) < (c < 21 ? 23 : 32); };
/** Whether its color was seen in its maker's picture and is one color. A name alone may be far off. */
const trust = (x: Cand) => { const s = photographed(colorKey(x.p, x.i)); return s ? s.mixed ? 12 : 0 : 14; };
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

export function firstRound(start: Job, c: Catalog, ask: RoundAsk = {}): { drafts: Draft[]; hues: HueName[]; notes: string[] } {
  const walls = wallsFor(start), ids = walls.map(s => s.id), all = candidates(c), wish = start.wishes, words = [wish?.words ?? '', ...wish?.likes ?? []].join('. '), said = huesIn(words), notes: string[] = [], count = Math.min(6, Math.max(1, ask.count ?? 6));
  const tall = walls.some(s => { const y = s.outline.map(p => p[1]); return Math.max(...y) - Math.min(...y) > 1100; }), key = [words, wish?.picks.map(p => p.said).join(), ask.seed ?? 0, start.surfaces.map(s => s.id).join()].join('/');
  const mine = pickedItems(start), picks = mine.size ? all.filter(x => mine.has(itemKey(x.p, x.i))) : [], onWall = picks.filter(x => suits(start, walls, x));
  // What is not wanted: a kind by its name, a color, or anything in the name or number of a tile.
  const not = (ask.not ?? []).map(n => n.trim().toLowerCase()).filter(Boolean), noKind = (k: string) => not.includes(k), noHue = new Set([...said.no, ...not.flatMap(n => huesIn(n).want)]), noTile = (x: Cand) => not.some(n => !(n in KINDS) && (x.i.sku?.toLowerCase() === n || x.p.id === n || `${x.p.maker} ${x.p.name}, ${x.i.name}`.toLowerCase().includes(n)));
  // One-inch mosaic that may also lie outdoors is the same mosaic on a wall: core/suggest.ts keeps it for patios, where pavers are meant.
  const fine = (x: Cand) => x.out && CHIP(x) && x.wide < 1.3 && x.m.wetAreas === 'yes' && x.m.finish === 'matte' && x.m.surface !== 'grip' && !walls.some(s => s.outdoors);
  // Tile that fits the walls, once for all kinds.
  const able = all.filter(x => (suits(start, walls, x) || fine(x)) && !noTile(x) && (mine.has(itemKey(x.p, x.i)) || !noHue.has(hueOf(x.m.color)) && !/speckl/.test(x.kind)));
  
  const asked = said.want.filter(h => !noHue.has(h)), strong = asked.filter(h => STRONG.includes(h)), WARM: HueName[] = ['sand', 'white', 'clay', 'gold', 'rose', 'brown'], picked = [...new Set([...onWall, ...picks].map(x => hueOf(x.m.color)))], lead = picked.find(h => STRONG.includes(h)), first = strong[0], next = strong[1] ?? first, coin = chance(`${key}/hue`) < 0.5;
  /** The color each step begins with: mostly what was asked for, one pale and one that steps aside, so that six are not one. */
  const plan: HueName[] = first ? ['white', first, first, next, strong[2] ?? (coin || said.calm ? 'sand' : first), next]
    : lead ? ['white', coin ? 'white' : 'sand', lead, lead, coin ? 'sand' : 'white', lead]
    : asked.length && asked.every(h => WARM.includes(h)) && !asked.includes('white') ? ['sand', 'clay', tall ? 'sand' : 'clay', 'sand', 'white', 'clay']
    : said.calm ? ['white', 'green', 'teal', 'sand', 'sand', coin ? 'blue' : 'green']
    : (['white', 'clay', 'blue', 'green', 'sand', 'teal'] as HueName[]).map((_, i, l) => i === 0 || i === 4 ? l[i] : ((h: HueName) => i === 2 && h === 'clay' ? 'blue' : h)((['clay', 'blue', 'green', 'teal'] as HueName[])[(i + Math.floor(chance(`${key}/hue`) * 4)) % 4]));
  const spare = (['white', 'sand', 'green', 'blue', 'clay', 'gray'] as HueName[]).filter(h => !noHue.has(h)), hueAt = (step: number): HueName => noHue.has(plan[step]) ? spare[step % Math.max(1, spare.length)] ?? 'white' : plan[step];
  const aimOf = (step: number, tone: Tone, other?: HueName): string => { const h = HUES[other ?? hueAt(step)]; return tone === 'pale' ? PALE : said.light && tone === 'deep' && step !== 2 ? h.mid : h[tone]; };
  /** Quiet words want quiet colors first; the last step may stay strong. */
  const tonesOf = (name: string, k: Kind): Tone[] => said.calm && k.step < 5 && k.way !== 'gradient' ? k.tone.toSorted((a, b) => Number(a === 'deep') - Number(b === 'deep')) : k.step === 0 || k.step === 5 || k.way === 'gradient' || asked.length && !ask.seed ? [...k.tone] : k.tone.toSorted((a, b) => chance(`${key}/${name}/${a}`) - chance(`${key}/${name}/${b}`));

  const usedColor: string[] = [], usedItem = new Set<string>(), usedSeries = new Map<string, number>(), usedPick = new Set<string>(), drafts: Draft[] = [];
  /** The best tile of a kind near a color. `other`: what else the design needs from its series. */
  const best = (k: Kind, name: string, aim: string, pick: Cand | null, needs: Fits = () => true, more: (x: Cand) => number = () => 0): Cand | null => {
    let hit: Cand | null = null, least = Infinity;
    for (const x of pick ? [pick] : able) {
      if (!k.fits(x) || usedItem.has(x.m.id)) continue;
      const far = pick ? 0 : off(aim, x.m.color); if (far > 34 || !pick && !answers(aim, x.m.color)) continue;
      const near = Math.min(99, ...usedColor.map(u => colorGap(u, x.m.color))), score = far + (Math.abs(lab(aim)[0] - lab(x.m.color)[0]) > 18 ? 12 : 0) + trust(x) + (k.rather && !k.rather(x) ? 6 : 0) + (x.p.body === 'stone' ? 8 : 0) + (x.p.body === 'glass' ? 6 : 0) + (x.kind === 'handmade' ? -4 : 0) + Math.max(0, 15 - near) * 1.1 + (whitish(x.m.color) ? 11 * usedColor.filter(whitish).length : 0) + 9 * (usedSeries.get(x.series) ?? 0) + chance(`${key}/${name}/${x.m.id}`) * 9;
      if (score < least && needs(x) && score + more(x) < least) { least = score + more(x); hit = x; }
    }
    return hit;
  };
  const alike = (x: Cand, y: Cand) => y.p.maker === x.p.maker && Math.abs(y.long - x.long) < 0.06 && Math.abs(y.wide - x.wide) < 0.06 && y.m.shape === x.m.shape && !y.m.laidAs === !x.m.laidAs && y.m.finish === x.m.finish && y.series === x.series;
  /** From a color to a pale one in one series, each step lighter than the last and none of them out of the family. */
  const ladder = (x: Cand): Cand[] => {
    const same = able.filter(y => alike(x, y) && flat(y) && y.kind === x.kind && trust(y) !== 12), light = same.filter(y => lab(y.m.color)[0] > 86 && strength(y.m.color) < 17).sort((a, b) => colorGap(a.m.color, PALE) - colorGap(b.m.color, PALE))[0]; if (!light || light === x || lab(light.m.color)[0] - lab(x.m.color)[0] < 28) return [];
    const p = lab(x.m.color), q = lab(light.m.color), wheel = (v: readonly number[]) => Math.atan2(v[2], v[1]) * 180 / Math.PI, turn = (v: readonly number[]) => { const g = Math.abs(wheel(v) - wheel(p)) % 360; return Math.min(g, 360 - g); }, /* a step of another hue is a stripe, not a step: only near the pale end may it be cream or gray */ kin = (v: readonly number[], t: number) => { const c = Math.hypot(v[1], v[2]); if (p[2] > 2 && v[2] < 1.5) return false; /* no icy blue between green and cream */ return strength(x.m.color) < 7 ? c < 9 : turn(v) < 34 && c < strength(x.m.color) + 6 && c > strength(x.m.color) * 0.6 * (1 - t) || t > 0.6 && c < 11 && v[0] > 77; }, d = q.map((v, i) => v - p[i]), long = Math.hypot(...d), seen = new Set<number>(), out: { y: Cand; t: number; away: number }[] = [];
    for (const y of same) { if (y === x || y === light) continue; const v = lab(y.m.color).map((n, i) => n - p[i]), t = v.reduce((n, a, i) => n + a * d[i], 0) / long ** 2, away = Math.hypot(...v.map((n, i) => n - t * d[i])); if (t > 0.08 && t < 0.94 && away < 15 && kin(lab(y.m.color), t)) out.push({ y, t, away: away + (strength(x.m.color) > 7 && turn(lab(y.m.color)) > 45 ? 7 : 0) /* its own hue before cream */ }); }
    out.sort((a, b) => a.away - b.away); const kept: typeof out = []; for (const o of out) if (kept.every(k => Math.abs(k.t - o.t) > 0.1) && !seen.has(o.t)) { kept.push(o); seen.add(o.t); }
    return [x, ...kept.sort((a, b) => a.t - b.t).map(o => o.y), light];
  };
  const evenly = (l: Cand[]) => Math.max(0, ...l.slice(1).map((y, i) => colorGap(y.m.color, l[i].m.color)));
  const partner = (k: Kind, x: Cand): Cand | null => k.way === 'below' ? able.filter(y => alike(x, y) && flat(y) && lab(y.m.color)[0] - lab(x.m.color)[0] > 22 && lab(y.m.color)[0] > 80 && strength(y.m.color) < 20).sort((a, b) => colorGap(a.m.color, PALE) - colorGap(b.m.color, PALE))[0] ?? null
    : k.way === 'mingled' ? able.filter(y => alike(x, y) && y !== x && y.kind === x.kind && flat(y)).map(y => ({ y, g: colorGap(x.m.color, y.m.color) })).filter(({ y, g }) => g > 5 && g < 16 && Math.abs(strength(y.m.color) - strength(x.m.color)) < 9 && (Math.abs(Math.atan2(lab(x.m.color)[2], lab(x.m.color)[1]) - Math.atan2(lab(y.m.color)[2], lab(y.m.color)[1])) < 0.4)).sort((a, b) => a.g - b.g)[0]?.y ?? null
    : k.way === 'ribbed-wall' ? able.filter(y => y.p.maker === x.p.maker && y.series === x.series && y.called === x.called && flat(y) && y.m.shape === 'rectangle' && !y.small && Math.abs(y.long - x.long) < 0.3 && Math.abs(y.wide - x.wide) < 0.3).sort((a, b) => Number(b.m.finish === x.m.finish) - Number(a.m.finish === x.m.finish))[0] ?? null : null;

  const draft = (name: KindName | 'as-sold', k: Kind, x: Cand): Draft | null => {
    let job = start; const take = (y: Cand): Material => { const made = useProduct(job, c, y.p, y.i); job = made.job; return job.materials.find(m => m.id === made.id)!; };
    const steps = k.way === 'gradient' ? ladder(x) : [], mate = partner(k, x); if (k.way === 'gradient' ? steps.length < 4 : k.way && !mate) return null;
    const tile = take(x), added = tile.shape === 'star' ? job.materials.find(m => m.shape === 'cross' && !start.materials.includes(m)) : undefined, sister = added && able.find(y => y.p.id === added.product && y.called === x.called);
    if (sister) job = useProduct(job, c, sister.p, sister.i, { replace: added!.id }).job; // one color, drawn by the grout; the app would add a cross that stands out
    const cross = added && job.materials.find(m => m.id === added.id), other = mate && take(mate), tones = steps.map(take), joint = tile.sheet?.joint ?? Math.max(makersJoint(x.p, false) ?? 0, inches(1 / 8)), mean = steps.length ? steps[Math.floor(steps.length * 0.6)].m.color : tile.color;
    const line = groutLineFor(job, c, joint, job.materials.find(m => m.type === 'grout' && m.product && job.layers.some(l => l.grout === m.id))?.product), noGray = refusesGray(job), tinted = line?.items.filter(i => i.color) ?? [], warm = noGray ? tinted.filter(i => !isGray(i)) : tinted, items = warm.length ? warm : tinted;
    /* What disappears is as light as the tile and has a breath of its color; what shows softly is a step lighter beside dark tile and a step darker beside pale. */
    const [l, ma, mb] = lab(mean), calmly = hexOf([k.grout === 'blend' ? l + 3 : l < 55 ? l + 16 : l - 12, ma * 0.35, mb * 0.35]), seen = l < 74 ? '#e7ddc9' : !noGray && [...asked, ...picked].some(h => ['green', 'teal', 'blue', 'gray'].includes(h)) ? '#8d8f88' : '#b07850';
    const hit = line && items.length ? items.toSorted((a, b) => colorGap(a.color!, k.grout === 'seen' ? seen : calmly) - colorGap(b.color!, k.grout === 'seen' ? seen : calmly))[0] : null, grout = hit ? (() => { const made = useProduct(job, c, line!, hit); job = made.job; return made.id; })() : job.materials.find(m => m.type === 'grout')?.id; if (!grout) return null;
    let layers: string[] = [];
    const wide = (s: Surface) => { const v = s.outline.map(p => p[0]); return Math.max(...v) - Math.min(...v); }, main = walls.toSorted((a, b) => wide(b) - wide(a))[0];
    for (const s of walls) {
      const m = other && k.way === 'ribbed-wall' && s !== main ? other : tile, was = job, how: Cover = { grout, joint, ...tile.laidAs ? {} : k.lay };
      let made; try { made = cover({ ...job, layers: job.layers.filter(l => l.surface !== s.id || l.type !== 'field') }, s, m, how); } catch { return null; }
      if (made.added.some(a => !a.product)) return null; // a size nobody sells
      job = made.job; layers.push(made.id); if (was === job) return null;
    }
    job = joining(job, layers); layers = layers.filter(id => job.layers.some(l => l.id === id));
    // Wider cuts at the ends where that costs nothing elsewhere. Chips are cut wherever they end.
    const count = (j: Job, on: string[]) => { let narrow = 0, chips = 0; for (const s of j.surfaces) if (on.includes(s.id)) { const { layout } = tryLayout(j, s); for (const p of layout ? narrowPieces(j, layout) : []) if (Math.min(...p.material.size) > 70) narrow++; else chips++; } return { narrow, chips }; };
    if (!x.small && tile.shape === 'rectangle') { const even = largestCuts(job, layers)?.job; if (even && count(even, ids).narrow <= count(job, ids).narrow) job = even; }
    const unit = start.units === 'in' ? inches(1) : 1, at = 1 + Math.floor(chance(`${key}/${name}/w`) * 90), wave = start.units === 'in' ? 13 : 330;
    // The line between two colors goes over a niche or under it, never through it.
    const low = Math.min(...main.outline.map(p => p[1])), high = Math.max(...main.outline.map(p => p[1])) - low, holes = walls.flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => { const y = o.outline.map(p => p[1]), foot = Math.min(...s.outline.map(p => p[1])); return [Math.min(...y) - foot, Math.max(...y) - foot]; }));
    let line2 = high * 0.66; const cut = holes.find(([a, b]) => line2 > a - tile.size[0] / 2 && line2 < b + tile.size[0] / 2); if (cut) line2 = cut[1] + tile.size[0] / 2 + 10 < high * 0.84 ? cut[1] + tile.size[0] / 2 + 10 : cut[0] - tile.size[0] / 2 - 10;
    try {
      if (steps.length) { const names = Object.fromEntries(tones.map((m, i) => [`t${i}`, m.id])); job = compose(job, { surfaces: ids, tiles: names, paint: [{ tiles: Object.keys(names), tone: `clamp(${tall ? '1.12 * y / h - 0.06' : 'y / h'} + ${tall ? 0.16 : 0.24} * (noise(x / ${wave}, y / ${wave * 2}, ${at}) - 0.5), 0, 1)`, spread: 1 }], unit, keepNumbers: true }).job; }
      else if (other && k.way === 'below') job = compose(job, { surfaces: ids, tiles: { low: tile.id, high: other.id }, paint: [{ tiles: ['low'] }, { tiles: ['high'], where: `y > ${(line2 / unit).toFixed(2)}` }], unit, keepNumbers: true }).job;
      else if (other && k.way === 'mingled') job = compose(job, { surfaces: ids, tiles: { most: tile.id, some: other.id }, paint: [{ tiles: ['most'] }, { tiles: ['some'], where: '0.36', seed: at }], unit, keepNumbers: true }).job;
    } catch { return null; }
    // The rest of the room, by the rules of carry_idea.
    const lead = leadOf(job, ids), rest = restOf(job, ids); let metal: Carried['metal'] = { ...metalOf(job, lead), said: [] }; const places: Placed[] = [], extra: string[] = [], isMine = (m: Material) => picks.some(p => p.p.id === m.product && (p.i.sku ?? '') === (m.sku ?? '')), field = (j: Job, id: string) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region)!;
    const wallTiles = steps.length ? tones : other ? [tile, other] : cross ? [tile, cross] : [tile], how = `${patternWords(field(job, ids[0]).pattern)}${Math.abs(field(job, ids[0]).rotationDeg) === 90 ? ', on end' : ''}`;
    places.push({ where: 'Walls', tile: wallTiles, grout: job.materials.find(m => m.id === grout)!.name, how, picked: wallTiles.some(isMine) });
    if (rest.length) try {
      const made = carry(job, c, k.carry, lead); job = made.job; metal = made.metal; extra.push(...made.notes);
      // A floor tile that was picked takes the place of the one found, in every second design.
      for (const p of made.places) {
        const on = p.surfaces.map(id => job.surfaces.find(s => s.id === id)!), own = (p.place === 'pan' || p.place === 'floor') && drafts.length % 2 === 0 ? picks.find(y => !onWall.some(w => w.m.id === y.m.id && wallTiles.some(isMine)) && suits(start, on, y) && (p.place === 'floor' ? !y.small : y.small)) : undefined;
        let m = p.tile, g = p.grout; if (own) { m = take(own); const j = m.sheet?.joint ?? inches(1 / 8); g = job.materials.find(z => z.id === grout)!; for (const s of on) job = cover(job, s, m, { grout, joint: j }).job; }
        places.push({ where: { pan: 'Shower floor', floor: 'Floor', niche: 'Niche', curb: 'Curb and bench', walls: 'Other walls' }[p.place], tile: m ? [m] : [], grout: g?.name ?? '', how: m ? '' : 'the wall runs on into it', picked: !!m && isMine(m) });
      }
      // Water stands in a relief that lies flat: sills and the top of a curb get the smooth tile of the series, or that of the shower floor.
      const wetLying = tile.bumps ? rest.filter(s => s.type !== 'floor' && Math.abs(s.place.tiltDeg) < 45 && job.materials.find(m => m.id === field(job, s.id)?.material)?.bumps) : [], smooth = wetLying.length ? partner(KINDS.wall, x) : null, pan = job.surfaces.find(s => s.type === 'floor' && s.wet), under = pan && field(job, pan.id);
      if (wetLying.length) { const m = smooth ? take(smooth) : under && job.materials.find(z => z.id === under.material); if (m) { for (const s of wetLying) job = cover(job, s, m, { grout, joint: m.sheet?.joint ?? joint, ...smooth ? { pattern: 'grid', turned: 90 } : {} }).job; places.push({ where: 'What lies flat (sill, curb)', tile: [m], grout: '', how: 'smooth, so that no water stands in it', picked: isMine(m) }); } }
    } catch (e) { extra.push(`The rest of the room is not laid yet: ${(e as Error).message}`); }
    job = sealantToMatch(job, c, job.layers.map(l => l.id)).job;
    const tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)), { narrow, chips } = count(job, tiled.map(s => s.id)), warnings = [...new Set(tiled.flatMap(s => materialWarnings(job, s.id).filter(w => w.unsuitable).map(w => w.text)))];
    const word = colorWord(x.m.color), second = mate ? colorWord(mate.m.color) : steps.length ? colorWord(steps.at(-1)!.m.color) : '', close = second === word && k.way === 'mingled' ? `two shades of ${word}` : null;
    return { kind: name, name: cap(close ? `${close}, mingled` : k.name(word, second)), why: k.why, job, places, metal, picked: places.some(p => p.picked), narrow, chips, warnings, notes: extra };
  };
  const keep = (d: Draft, x: Cand) => { drafts.push(d); usedColor.push(x.m.color); usedItem.add(x.m.id); usedSeries.set(x.series, (usedSeries.get(x.series) ?? 0) + 1); };
  /** The same tile in the same pattern is there already: a second shade strewn in makes no other design. */
  const twin = (d: Draft) => { const first = (x: Draft) => x.places[0], [a] = first(d).tile; return ['squares', 'mingled'].includes(d.kind) && drafts.some(e => ['squares', 'mingled'].includes(e.kind) && first(e).how === first(d).how && first(e).tile[0]?.product === a.product && first(e).tile[0]?.sku === a.sku); };
  const room = (k: Kind) => !k.on || k.on === (tall ? 'wall' : 'strip');

  // Picked tile first: in about half of them, each color in the kind that suits it, and the first of them soon.
  const half = Math.ceil(count / 2), order = [5, 0, 1, 3, 2, 4], taken = new Set<number>();
  if (onWall.length) {
    const pickColors = [...new Map(onWall.map(x => [`${x.series}/${x.called}`, x])).keys()];
    for (let round = 0; round < half * 2 && usedPick.size < half; round++) {
      const color = pickColors[round % pickColors.length], tiles = onWall.filter(x => `${x.series}/${x.called}` === color), tries = kinds.filter(([n, k]) => !noKind(n) && room(k) && !taken.has(k.step)).sort((a, b) => Number(b[1].asked.test(words)) - Number(a[1].asked.test(words)) || order.indexOf(a[1].step) - order.indexOf(b[1].step));
      let done = false;
      for (const [n, k] of tries) { const x = tiles.find(y => k.fits(y)); if (!x) continue; usedItem.delete(x.m.id); const d = draft(n, k, x); if (!d || twin(d)) continue; keep(d, x); taken.add(k.step); usedPick.add(n); done = true; break; }
      // Large stone and the like: laid as it is sold, once.
      if (!done && !usedPick.has(color) && !drafts.some(d => d.places[0].tile.some(m => m.product === tiles[0].p.id))) { const x = tiles.toSorted((a, b) => b.long - a.long).find(y => y.long < 50) ?? tiles[0], k: Kind = { step: 0, fits: () => true, tone: ['pale'], grout: 'blend', carry: 'calm', asked: /x/, lay: x.m.laidAs || x.m.shape !== 'rectangle' ? undefined : x.long / x.wide > 1.4 ? { pattern: 'running-bond', offset: 1 / 3 } : GRID, name: w => `Your tile in ${w}, laid plainly`, why: 'The tile that was picked, laid without any trick so that it can be seen as it is, with the room chosen to go with it.' }, d = draft('as-sold', k, x); if (d) { keep(d, x); taken.add(taken.has(0) ? [1, 3, 4].find(s => !taken.has(s)) ?? 2 : 0); usedPick.add(color); } }
    }
  }
  for (const step of [0, 1, 2, 3, 4, 5]) {
    if (drafts.length >= count) break; if (taken.has(step)) continue;
    const list = kinds.filter(([n, k]) => k.step === step && !noKind(n) && room(k)).map(([n, k]) => ({ n, k, at: chance(`${key}/${n}`) - (k.asked.test(words.toLowerCase()) ? 0.6 : 0) })).sort((a, b) => a.at - b.at); fill(list);
  }
  // Where a step has nothing near these colors, another kind comes instead, in any color that is left.
  if (drafts.length < count) for (const loose of [false, true]) for (const [n, k] of kinds) if (drafts.length < count && !noKind(n) && room(k) && (loose || !drafts.some(d => d.kind === n))) fill([{ n, k }], loose);
  function fill(list: { n: KindName; k: Kind }[], loose = false): void {
    // First in the color of the step, then, where nobody makes it so, in a quiet one beside it.
    for (const hue of [undefined, ...(['white', 'sand'] as HueName[]).filter(h => !noHue.has(h))]) for (const { n, k } of list) for (const tone of loose ? (['soft', 'mid', 'deep', 'pale'] as Tone[]) : tonesOf(n, k)) {
      const aim = aimOf(k.step, tone, hue), needs: Fits = k.way === 'gradient' ? y => { const l = ladder(y); return l.length >= 4 && evenly(l) < 38; } : k.way ? y => !!partner(k, y) : () => true;
      const x = best(k, n, aim, null, needs, k.way === 'gradient' ? y => { const l = ladder(y); return evenly(l) * 0.5 - l.length * 1.5 + (y.wide > 1.5 && y.small ? 7 : 0); } : undefined), d = x && draft(n, k, x); if (x && d) { keep(d, x); return; }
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
const laidOf = ({ surfaces, layers, materials, composed, parts, build }: Job): Partial<Job> => ({ surfaces, layers, materials, composed, parts, build });
/** Puts the designs into the job as designs to choose from, with the first one open. A design that is there already stays, before them. */
export function withRound(job: Job, drafts: Draft[]): { job: Job; ids: string[] } {
  const ids: string[] = []; let now = job;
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
