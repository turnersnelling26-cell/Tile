// The first round for a floor, an entry, a patio, steps or a fireplace: up to six finished designs by what the customer said. Walls that get wet and backsplashes have rules of their own (firstRound.ts).
// The designs are those of suggest.ts; here is chosen which of them answer the wish: the color that was asked for leads, others stand beside it, nothing comes in a color that was refused, and no tile leads twice.
import { addChoice, changeChoice, spokenName } from './choices.ts';
import { hueOf, huesIn, type HueName } from './firstRound.ts';
import { cutFrom, type Job } from './job.ts';
import { pickedItems } from './picks.ts';
import type { Catalog } from './products.ts';
import { placesOf, suggest, type Feel, type Idea, type Setting, type Wish } from './suggest.ts';
import { lab } from './wear.ts';

const LOUD: HueName[] = ['green', 'teal', 'blue', 'clay', 'gold', 'rose', 'brown'], COOL: HueName[] = ['green', 'teal', 'blue', 'gray', 'dark'];
/** A color that was asked for: what to look for, the best first, as it is sold for floors and as glaze; and what answers it. Our own values. */
type Asked = { hue: HueName; shades: string[]; is: (hex: string) => boolean };
const SHADES: Record<HueName, string[]> = { green: ['#5f7a62', '#6c8b82', '#395547', '#95a79b', '#2d5743'], teal: ['#3f6f78', '#38666c', '#71948e', '#255d62'], blue: ['#46678a', '#4c6978', '#385979', '#65849d', '#2c436c'], clay: ['#a5755e', '#b0673f', '#b48669', '#c18770', '#a26f45'], rose: ['#c08f84', '#b18f86', '#a1766c'], gold: ['#c39a55', '#cea669', '#ad8b5d'], sand: ['#d8cbb3', '#c7b69c', '#e6dcc8', '#b5a38f'], white: ['#f0ede6', '#e6e1d6', '#f4f2ee'], gray: ['#a9a8a4', '#c4c3bf', '#8a8a88'], dark: ['#2f3033', '#46474a', '#26272a'], brown: ['#7d5d45', '#635147', '#94714f'] };
const DEEP: Partial<Record<HueName, string[]>> = { green: ['#37543b', '#395547', '#465b4e', '#2c4336'], teal: ['#18404a', '#255d62', '#335759'], blue: ['#26364f', '#2c436c', '#13415c', '#374654', '#083d5c'], clay: ['#94674c', '#a4633d', '#9b5c44'] };
const PALE: Partial<Record<HueName, string[]>> = { green: ['#95a79b', '#a6a98a', '#a8bdb5', '#828f81', '#b5bba7'], teal: ['#acc0bb', '#8ca4ab', '#a5bdba'], blue: ['#8fafbd', '#a6adb8', '#75a6bc', '#7e8f97'], clay: ['#c18770', '#d3ae90', '#c29170'], rose: ['#d3a497', '#b18f86'] };
/** Deep blue as one says navy: neither petrol nor violet. */
const navy = (hex: string) => { const [, a, b] = lab(hex), turn = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; return turn > 240 && turn < 281; };
const light = (hex: string) => lab(hex)[0], strong = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
/** Words for a color that are none of a plain hue: the gray-blue of quarried stone, and stone named after its kind. */
const BLUE_GRAY = /\b(?:blue(?:ish)?[ -]*(?:and |\/ ?)?gr[ae]y|gr[ae]y(?:ish)?[ -]*blue|bluestone|slate[ -](?:blue|gr[ae]y)|blue slate)\b(?: stone)?/gi, SANDY = /\b(?:limestone|travertine|sandstone|jerusalem stone)\b/gi;
/** Where the house stands is no color, once a color is named: “white, a cottage by the sea”, “terracotta, near the garden”. */
const SCENE = /\b(?:by|near|beside|at|to|in|along|on|facing|overlooking)\s+(?:the |a |our |their )?(?:sea|ocean|beach|coast|water|lake|garden|plants|woods?)\b/gi;
function colorsIn(given: string): { asked: Asked[]; no: HueName[]; slate: boolean } {
  const inside = given.replace(SCENE, ' '), words = huesIn(inside).want.length ? inside : given, slate = words.search(BLUE_GRAY) >= 0;
  const said = huesIn(words.replace(BLUE_GRAY, ' ').replace(SANDY, ' sand ')), deep = /\b(deep|dark|navy|moody|rich|forest|emerald|petrol)\b/i.test(words), pale = !deep && /\b(pale|soft|light|sage|dusty|pastel|powder)\b/i.test(words), wanted = said.want.filter(h => !(h === 'sand' && said.want.length > 1 && !/\b(cream|sand\w*|limestone|travertine|beige|tan|taupe|linen)\b/i.test(words)) /* “warm terracotta” asks for clay, not for clay and sand */ && !(h === 'gray' && slate)).slice(0, 3);
  return { slate, no: said.no, asked: [...slate && !said.no.includes('blue') ? [{ hue: 'blue' as const, shades: ['#8a959d', '#969ba0', '#77858a', '#66727b', '#b5b9bc'], is: (hex: string) => lab(hex)[2] < 0.5 && lab(hex)[1] > -9 /* no sea green */ && strong(hex) > 1.5 && strong(hex) < 19 && light(hex) > 38 && light(hex) < 78 }] : [],
    ...wanted.map((hue): Asked => { const own = LOUD.includes(hue), from = own && deep && DEEP[hue] || own && pale && PALE[hue] || SHADES[hue]; return { hue, shades: from, is: hex => kin(hueOf(hex), hue) && (hue !== 'sand' || lab(hex)[2] > 6) && (hue !== 'dark' || strong(hex) < 7) && (!own || strong(hex) > (pale ? 5 : 8)) && (!own || !deep || light(hex) < 48) && (hue !== 'green' || strong(hex) < 31 || /\b(emerald|bright|vivid)\b/i.test(words)) /* a deep green, no billiard cloth */ && (!own || !pale || light(hex) > 58) && (hue !== 'blue' || !deep || navy(hex)) }; })] };
}
const KIN: Partial<Record<HueName, HueName[]>> = { teal: ['blue', 'green'], blue: ['teal'], sand: ['white'], rose: ['clay'], brown: ['clay'] };
const kin = (is: HueName, want: HueName) => is === want || !!KIN[want]?.includes(is);
const FELT: [RegExp, Feel][] = [[/\b(calm|quiet|spa|serene|simple|soft|peaceful)\b/, 'calm'], [/\b(modern|contemporary|sleek|clean|minimal\w*)\b/, 'modern'], [/\b(classic|traditional|old|historic|vintage|victorian|craftsman|timeless)\b/, 'classic'], [/\b(natural|rustic|earthy|warm|stone|wood\w*|garden|cozy)\b/, 'natural']];
/** How it should feel, by the first word that says so. */
export const feelIn = (words: string): Feel | undefined => FELT.map(([r, feel]) => ({ feel, at: words.toLowerCase().search(r) })).filter(x => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.feel;

/** Whether the job is one for these rules: a floor, patio, steps or fireplace, and no wall of a shower, tub or backsplash. */
export function forOthers(job: Job): Setting | null {
  const { places, setting } = placesOf(job); if (setting !== 'room') return setting;
  return !places.wet?.length && !places.walls?.length && places.floor?.length ? 'room' : null;
}
/** Where only a floor is tiled, a design that is named after its walls as well is called by its floor. */
const ALONE: Record<string, { name: string; why: string }> = { terrazzo: { name: 'Terrazzo underfoot', why: 'Chips of stone in a calm ground: lively from near, one color from far, and it hides what is carried in.' },
  'wood-underfoot': { name: 'Wood underfoot', why: 'Porcelain planks give the warmth of a wood floor and stand up to water, boots and dogs.' }, checkered: { name: 'A checkered floor', why: 'Two colors of one series, tile about tile. The floor is the picture, and walls and furniture can stay plain.' } };
export type OtherAsk = { count?: number; /** Another number, other designs. */ seed?: number; /** Colors, series, item numbers or names of designs that are not wanted. */ not?: string[] };
export type OtherRound = { ideas: Idea[]; notes: string[] };

/** Ways of laying that look alike: of these one is enough. */
const ALIKE = [['checks-turned', 'small-checks'], ['fire-woven', 'fire-herringbone'], ['fire-glaze', 'fire-pickets']];
/** The look of wood, and what is quiet to the point of dull: right for who asks for it or says nothing of a color, and no answer to a color. */
const WOOD_LOOK = ['wood-underfoot', 'parquet', 'patio-deck', 'steps-wood'], PLAIN = ['terrazzo', 'laid-stone', 'fire-cast', 'fire-slab', 'fire-ribs', 'fire-dark'];
const BORDER = /\b(border(?:s|ed)?|fram(?:e|ed|ing)|edging|band (?:a)?round|rug)\b/i;

export function otherRound(job: Job, c: Catalog, ask: OtherAsk = {}): OtherRound {
  const count = ask.count ?? 6, words = [job.wishes?.words ?? '', ...job.wishes?.likes ?? []].join('. '), not = (ask.not ?? []).map(n => n.trim().toLowerCase()).filter(Boolean), said = colorsIn(words), noHue = new Set<HueName>([...said.no, ...not.flatMap(n => huesIn(n).want)]), feel = feelIn(words), turn = ask.seed ?? 0;
  const all = said.asked.filter(a => !noHue.has(a.hue)), /* “navy and white” is navy with white beside it: a floor all in white is no answer */ paired = all.some(a => LOUD.includes(a.hue)) ? all.find(a => a.hue === 'white' || a.hue === 'sand') : undefined, asked = all.filter(a => a !== paired), setting = forOthers(job), floorOnly = setting === 'room', floors = floorOnly || setting === 'patio', ideas: Idea[] = [], ledBy = new Set<string>(), ways = new Set<string>();
  const wantsWood = /\b(wood\w*|planks?|oak|parquet|timber|deck\w*)\b/i.test(words), border = floors && BORDER.test(words) && !/\b(no|without)( a)? (border|frame)/i.test(words);
  /** Black and white is one wish and not two: every design shows both. */
  const duo = asked.some(a => a.hue === 'white') && asked.some(a => a.hue === 'dark'), warm = asked[0] && !COOL.includes(asked[0].hue);
  const tilesOf = (i: Idea) => [...new Set(i.job.layers.filter(l => !job.layers.includes(l)).flatMap(cutFrom))].map(id => i.job.materials.find(m => m.id === id)!), has = (i: Idea, a: Asked) => said.slate && a.hue === 'blue' ? a.is(i.chosen[0].tile.color) : i.chosen.some(x => a.is(x.tile.color) || !!x.second && a.is(x.second.color)), both = (i: Idea) => { const l = tilesOf(i).map(m => light(m.color)); return Math.max(...l) > 78 && Math.min(...l) < 36; };
  const wayOf = (i: Idea) => i.id.replace(/-\d+$/, ''), lead = (i: Idea) => i.chosen[0].pick;
  /** A strong color that nobody asked for spoils a wish for another one. */
  const stray = (i: Idea) => asked.length > 0 && tilesOf(i).some(t => strong(t.color) > 12 && LOUD.includes(hueOf(t.color)) && !asked.some(a => kin(hueOf(t.color), a.hue) || kin(a.hue, hueOf(t.color))) && !(wantsWood && WOOD_LOOK.includes(wayOf(i))));
  const picks = pickedItems(job), picked = (i: Idea) => picks.size > 0 && i.chosen.some(x => [x.tile, x.second].some(t => t && picks.has(`${t.product}/${t.sku}`)));
  const refused = (i: Idea) => tilesOf(i).some(t => noHue.has(hueOf(t.color)) || not.some(n => t.sku?.toLowerCase() === n || !huesIn(n).want.length && t.name.toLowerCase().includes(n))) || not.some(n => n === i.name.toLowerCase() || n.startsWith(`${i.name.toLowerCase()}, `) /* named by its color, where it came twice */) || not.includes(wayOf(i));
  /** Beside a cool gray-blue a gray that leans to yellow looks dirty. */
  const muddy = (i: Idea) => said.slate && tilesOf(i).some(t => lab(t.color)[2] > 1.6 && light(t.color) < 90);
  const left = [...asked.length && !wantsWood ? WOOD_LOOK : [], ...asked.length && !said.slate && !asked.some(a => ['blue', 'gray', 'dark'].includes(a.hue)) ? ['patio-slate'] : []], dull = asked.length && !/\b(terrazzo|marble|concrete)\b/i.test(words) && (duo || asked.some(a => LOUD.includes(a.hue))) ? PLAIN : [];
  /** Up to `most` designs led by a color, or of any. `again`: a way of laying may come a second time. */
  const take = (most: number, o: { by?: Asked; second?: string; ok?: (i: Idea) => boolean; again?: boolean; /** Also a tile that leads already, laid another way. */ twice?: boolean; /** Also what looks like one that is there. */ alike?: boolean; loose?: boolean; mine?: boolean } = {}) => {
    let n = 0; const shades = o.by ? [...o.by.shades.slice(turn % o.by.shades.length), ...o.by.shades.slice(0, turn % o.by.shades.length)] : [undefined, undefined, undefined];
    for (const [k, color] of shades.entries()) {
      if (n >= most || ideas.length >= count) return;
      const used = o.again ? [] : [...ways, ...o.alike ? [] : ALIKE.filter(g => g.some(w => ways.has(w))).flat()], second = o.second ?? (said.slate ? '#536771' : o.by ? paired?.shades[0] ?? asked.find(a => a !== o.by)?.shades[0] ?? (o.by.hue === 'white' ? '#a9aaa7' : o.by.hue === 'dark' ? '#efece4' : o.by.hue === 'sand' ? '#8d7f6c' : warm ? '#ece3d2' : '#e9e8e3') : undefined);
      const wish: Wish = { ...color ? { like: { [floors ? 'floor' : 'wall']: { color } } } : {}, feel, turn: o.by ? 0 : turn + k, floorOnly, first: { second, down: setting !== 'steps' ? undefined : o.by && !LOUD.includes(o.by.hue) || said.slate ? asked[0].shades[1] : warm ? '#d8c8ae' : asked.length ? '#b5b9bc' : undefined, border, cool: said.slate, taken: o.mine || o.twice ? undefined : ledBy, leads: o.by && !o.mine ? hex => o.by!.is(hex) || setting === 'steps' && !said.slate /* there the treads may show it */ : undefined, without: [...used, ...duo && !o.alike && !o.again ? ['framed-squares', 'thin-brick', 'basket'] /* one color and a line round it: only where nothing better is left */ : [], ...o.loose || o.mine ? [] : [...left, ...dull]] } };
      for (const i of suggest(job, c, wish, 6)) {
        if (o.mine ? !picked(i) : refused(i) || !o.loose && (stray(i) || muddy(i)) || !!o.ok && !o.ok(i) || !!o.by && !has(i, o.by)) continue;
        if (!o.twice && ledBy.has(lead(i)) || !o.again && (ways.has(wayOf(i)) || !o.alike && ALIKE.some(g => g.includes(wayOf(i)) && g.some(w => ways.has(w))))) continue;
        if (!asked.length && WOOD_LOOK.includes(wayOf(i)) && WOOD_LOOK.some(w => ways.has(w)) && !wantsWood && !o.again) continue; // one wood is enough
        ledBy.add(lead(i)); ways.add(wayOf(i)); const { like: _, ...own } = i; ideas.push({ ...own, ...floorOnly ? ALONE[wayOf(i)] : {} }); if (++n >= most || ideas.length >= count) return;
      }
    }
  };
  // Tile they picked comes first, in up to three of the six.
  if (picks.size) take(Math.ceil(count / 2), { mine: true });
  if (duo) { const pale = asked.find(a => a.hue === 'white')!, dark = asked.find(a => a.hue === 'dark')!; take(count - 1, { by: pale, second: '#26272a', ok: both }); take(count, { by: dark, second: '#f0ede6', ok: both }); take(count, { by: pale, second: '#26272a', ok: both, alike: true }); }
  // The color that was asked for leads as many as there are good ways to lay it; of two colors, each leads some. On a floor one of the six turns it round: white leads, and the color is drawn into it.
  const one = asked.length === 1 && floorOnly && LOUD.includes(asked[0].hue) && !noHue.has('white') ? asked[0] : null, turned = () => { if (one) take(1, { by: { hue: 'white', shades: SHADES.white, is: hex => light(hex) > 82 }, second: one.shades[0], ok: i => tilesOf(i).some(t => one.is(t.color)) }); };
  for (const [n, by] of asked.entries()) if (!duo || ideas.length < 4) take(one ? count - 1 - ideas.length : asked.length > 1 && !n ? Math.ceil(count * 0.67) : count, { by });
  turned();
  if (asked.length && ideas.length < count) take(count, { by: asked[0], alike: true });
  // Outdoors few tiles are sold in a strong color: the same one laid another way is a better answer than a gray one.
  if (asked.length && setting === 'patio' && ideas.length < count) take(count, { by: asked[0], alike: true, twice: true });
  if (asked.length && ideas.length < count) take(count, { by: asked[0], again: true });
  const led = ideas.length; for (const more of [{}, { again: true }, { again: true, loose: true }]) if (ideas.length < count) take(count, more);
  // The same way of laying twice is told apart by its color.
  const twice = new Set(ideas.map(i => i.name).filter((n, k, all) => all.indexOf(n) !== k)); for (const i of ideas) if (twice.has(i.name)) i.name = `${i.name}, ${spokenName(i.chosen[0].tile).split(', ').at(-1)}`;
  const notes = [...asked.length && ideas.length > led && led ? [`The first ${led === 1 ? 'one answers' : `${led} answer`} the color that was asked for; the others show another way.`] : [], ...asked.length && !led ? ['Nothing fit for this place is sold in the color that was asked for, or not in these ways of laying. Tell the customer.'] : [], ...ideas.length < count ? [`Only ${ideas.length} of ${count}: no more fit both this place and the wish.`] : []];
  return { ideas, notes };
}
/** The designs laid into the job as designs to choose from; the first is open. */
export function withOthers(job: Job, ideas: readonly Idea[]): { job: Job; ids: string[] } {
  const laid = (i: Idea) => ({ surfaces: i.job.surfaces, layers: i.job.layers, materials: i.job.materials }), ids: string[] = []; let now = job;
  for (const [n, i] of ideas.entries()) {
    if (!n && !job.layers.length && !job.choices) { now = { ...now, ...laid(i) }; continue; }
    now = addChoice(now, i.name); if (n === 1 && !ids.length) { const first = now.choices![0].id; now = changeChoice(now, first, { name: ideas[0].name, note: ideas[0].why }); ids.push(first); }
    now = changeChoice({ ...now, ...laid(i) }, now.openChoice!, { note: i.why }); ids.push(now.openChoice!);
  }
  return { job: now, ids };
}
