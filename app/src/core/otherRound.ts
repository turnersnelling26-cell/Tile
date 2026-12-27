// The first round for a floor, an entry, a patio, steps or a fireplace: up to six finished designs by what the customer said. Walls that get wet and backsplashes have rules of their own (firstRound.ts).
// The designs are those of suggest.ts; here is chosen which of them answer the wish: the color that was asked for leads, others stand beside it, nothing comes in a color that was refused, and no tile leads twice.
import { addChoice, changeChoice, spokenName } from './choices.ts';
import { hueOf, huesIn, type HueName } from './firstRound.ts';
import type { Job } from './job.ts';
import { pickedItems } from './picks.ts';
import type { Catalog } from './products.ts';
import { placesOf, suggest, type Feel, type Idea, type Setting, type Tone } from './suggest.ts';

const TONE_OF: Partial<Record<HueName, Tone>> = { green: 'green', teal: 'blue', blue: 'blue', clay: 'clay', rose: 'clay', gold: 'clay', sand: 'cream', white: 'white', gray: 'gray', dark: 'dark', brown: 'brown' };
const LOUD: HueName[] = ['green', 'teal', 'blue', 'clay', 'gold', 'rose', 'brown'];
/** What to look for in a color that was asked for: as it is sold for floors, a little duller than on a glazed wall. Our own values. */
const AIM: Partial<Record<HueName, string>> = { green: '#5f7a62', teal: '#3f6f78', blue: '#46678a', clay: '#b06a4b', rose: '#c08f84', gold: '#c39a55', sand: '#d3c1a0', white: '#f0ede6', gray: '#a9a8a4', dark: '#3c3d40', brown: '#7d5d45' };
const deeper = (hex: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.65).toString(16).padStart(2, '0')).join('')}`;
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

export function otherRound(job: Job, c: Catalog, ask: OtherAsk = {}): OtherRound {
  const count = ask.count ?? 6, words = [job.wishes?.words ?? '', ...job.wishes?.likes ?? []].join('. '), said = huesIn(words), not = (ask.not ?? []).map(n => n.trim().toLowerCase()).filter(Boolean), noHue = new Set<HueName>([...said.no, ...not.flatMap(n => huesIn(n).want)]), feel = feelIn(words), turn = ask.seed ?? 0;
  const all = said.want.filter(h => !noHue.has(h) && AIM[h]), /* “warm terracotta” asks for clay, not for clay and sand */ wanted = (all.length > 1 && !/\b(cream|sand\w*|beige|tan|taupe|linen)\b/i.test(words) ? all.filter(h => h !== 'sand') : all).slice(0, 3);
  const dark = /\b(deep|dark|navy|moody|rich)\b/i.test(words), ideas: Idea[] = [], ledBy = new Set<string>(), ways = new Set<string>(), floorOnly = forOthers(job) === 'room';
  const near = (a: HueName, b: HueName) => a === b || TONE_OF[a] === TONE_OF[b], shows = (i: Idea, h: HueName) => i.chosen.some(x => near(hueOf(x.tile.color), h) || !!x.second && near(hueOf(x.second.color), h));
  /** A strong color that nobody asked for spoils a wish for another one; wood keeps its own. */
  const stray = (i: Idea) => wanted.length > 0 && i.chosen.some(x => [x.tile, x.second].some(t => t && LOUD.includes(hueOf(t.color)) && !wanted.some(h => near(hueOf(t.color), h)) && !/\b(wood|timber|plank|oak|parquet)/i.test(`${t.name} ${wayOf(i)}`)));
  const picks = pickedItems(job), picked = (i: Idea) => picks.size > 0 && i.chosen.some(x => [x.tile, x.second].some(t => t && picks.has(`${t.product}/${t.sku}`)));
  const wayOf = (i: Idea) => i.id.replace(/-\d+$/, ''), lead = (i: Idea) => i.chosen[0].tile.id;
  const refused = (i: Idea) => i.chosen.some(x => [x.tile, x.second].some(t => t && (noHue.has(hueOf(t.color)) || not.some(n => t.sku?.toLowerCase() === n || !huesIn(n).want.length && t.name.toLowerCase().includes(n))))) || not.some(n => n === i.name.toLowerCase() || n.startsWith(`${i.name.toLowerCase()}, `) /* named by its color, where it came twice */) || not.includes(wayOf(i));
  /** Takes up to `most` more from one wish; a way of laying comes a second time only when nothing new is left. */
  const take = (hue: HueName | undefined, most: number, again = false, any = false, only = (_: Idea): boolean => true) => {
    let n = 0; const color = hue && (dark ? deeper(AIM[hue]!) : AIM[hue]!), turns = again ? 6 : 3;
    // First by the color itself, then by its family, which also finds what is only near; what does not show the color is no answer to it.
    for (const wish of hue ? [{ like: { wall: { color: color! }, floor: { color: color! } } }, { tone: TONE_OF[hue] }] : [{}]) for (let t = turn; t < turn + turns && n < most && ideas.length < count; t++) for (const i of suggest(job, c, { ...wish, feel, turn: t, floorOnly }, 6)) {
      if (!only(i) || !picked(i) && (hue && !shows(i, hue) || !any && stray(i) || refused(i)) || ledBy.has(lead(i)) || !again && ways.has(wayOf(i))) continue;
      ledBy.add(lead(i)); ways.add(wayOf(i)); const { like: _, ...own } = i; ideas.push({ ...own, ...floorOnly ? ALONE[wayOf(i)] : {} }); if (++n >= most || ideas.length >= count) break;
    }
  };
  // Tile they picked comes first, in up to three of the six.
  if (picks.size) take(undefined, Math.ceil(count / 2), false, true, picked);
  for (const [n, h] of wanted.entries()) take(h, n ? Math.max(1, Math.floor(count / 3)) : wanted.length > 1 ? Math.ceil(count / 2) : count - 2);
  const asked = ideas.filter(i => wanted.some(h => shows(i, h))).length; if (asked < 3 && wanted.length) take(wanted[0], 3 - asked, true); const led = ideas.length; take(undefined, count); if (ideas.length < count) take(undefined, count, true); if (ideas.length < count) take(undefined, count, true, true);
  // The same way of laying twice is told apart by its color.
  const twice = new Set(ideas.map(i => i.name).filter((n, k, all) => all.indexOf(n) !== k)); for (const i of ideas) if (twice.has(i.name)) i.name = `${i.name}, ${spokenName(i.chosen[0].tile).split(', ').at(-1)}`;
  const notes = [...wanted.length && ideas.length > led && led ? [`The first ${led === 1 ? 'one answers' : `${led} answer`} the color that was asked for; the others show another way.`] : [], ...wanted.length && !led ? ['Nothing fit for this place is sold in the color that was asked for, or not in these ways of laying. Tell the customer.'] : [], ...ideas.length < count ? [`Only ${ideas.length} of ${count}: no more fit both this place and the wish.`] : []];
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
