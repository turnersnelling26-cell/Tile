// What the tool start_session does beside building the space: reads what the customer picked against the catalog, keeps it in the job, and says what is sure, what is open and what was assumed.
import { z } from 'zod';
import { type Job, type Picked, type Surface } from '../src/core/job.ts';
import { itemKey, pickWords, readPick, wishLine, type Wishes } from '../src/core/picks.ts';
import type { Catalog } from '../src/core/products.ts';
import { SPOTS, type SaidSizes, type Spot } from '../src/core/saidSizes.ts';
import { candidates, placesOf, PLACES, speaksAgainst, type Idea, type Place } from '../src/core/suggest.ts';
import { lab } from '../src/core/wear.ts';

export const sessionShape = {
  place: z.enum(Object.keys(SPOTS) as [Spot, ...Spot[]]).optional().describe('What is tiled. Needed for a new job. floor: of any room. A whole bathroom: start with its shower or tub, then add_space for the room'),
  sizes: z.string().max(1000).optional().describe('In plain words, as they were said: "about 5 by 3, eight foot ceiling", "a normal tub", "ten feet of counter". Left out or vague: the usual size, named as ours'),
  words: z.string().max(4000).optional().describe('What the customer said they want, in their own words, not yours. Leave out names, addresses and phone numbers'),
  likes: z.array(z.string().min(1).max(200)).max(20).optional().describe('What they like or do not want, one each: "warm brass", "no gray", "handmade look"'),
  picks: z.array(z.string().min(1).max(200)).max(20).optional().describe('Tile they picked, one each, as they said it or as the tag has it: "the bee hive one in ash gray", "Marazzi zellige neo", "P011 8 1/2 x 10". Do not put it right yourself. None at all is just as well'),
  name: z.string().min(1).optional().describe('Of the job; by its place when left out. Not the name of the customer'), units: z.enum(['in', 'mm']).optional().describe('Left out: by how the sizes were said, else inches'),
  job: z.string().optional().describe('Id of a job that is there: writes down more of the same for it, without “place” and “sizes”. “words” then takes the place of the old words; picks and likes come on top'),
  settle: z.array(z.strictObject({ pick: z.string().describe('Its id or the words it was said with'), is: z.string().min(1).nullable().describe('What the customer answered: an item number or a name with its color. null: they do not want it any more') })).min(1).max(20).optional().describe('With “job”: settles picks that were open. Only what the customer said, never your guess'),
};
export type SessionAsk = { [K in keyof typeof sessionShape]?: z.infer<(typeof sessionShape)[K]> };
export const SESSION_SAYS = 'The best first call when somebody describes what they want: rough sizes, their own words and, if there are any, tile they picked become a job in one step, with the space drawn. Each pick is answered with the exact tile, the few it could be, or “not in the catalog”; nothing is ever put in its place silently. A wish without picks is enough. What nobody said gets a usual size and is named as assumed. The picks and words stay with the job, and suggest_designs, compose, carry_idea and read_job bring them back. Do not ask the customer for name, address, contact, budget or prices. Then make six designs: suggest_designs for a start, your own with lay_tile and compose. With “job” it writes down what they say later.';

const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?\d{1,2}[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g;
/** An address or a number to reach somebody by does not belong in what a customer wished. */
export const withoutContact = (s: string): string => s.replace(CONTACT, '[contact left out]').trim();

const sure = (p: Picked) => p.state === 'sure';
/** Wishes with these picks, likes and words added. Throws in words. */
export function withWishes(c: Catalog, was: Wishes | undefined, a: SessionAsk): { wishes: Wishes; fresh: Picked[]; dropped: Picked[] } {
  let picks = [...was?.picks ?? []]; const fresh: Picked[] = [], dropped: Picked[] = [];
  for (const { pick, is } of a.settle ?? []) {
    const at = picks.findIndex(p => p.id === pick || p.said.toLowerCase() === pick.trim().toLowerCase()); if (at < 0) throw new Error(`settle: there is no pick “${pick}”. ${picks.length ? `There is: ${picks.map(p => `${p.id} “${p.said}”`).join(', ')}.` : 'Nothing was picked yet.'}`);
    if (is === null) { dropped.push(picks[at]); picks = picks.filter((_, i) => i !== at); continue; }
    const next = { ...readPick(c, is), id: picks[at].id, said: picks[at].said }; next.note = [`The customer then said “${is}”.`, next.note].filter(Boolean).join(' '); picks[at] = next; fresh.push(next);
  }
  for (const said of a.picks ?? []) { if (!said.trim() || picks.some(p => p.said.toLowerCase() === said.trim().toLowerCase())) continue; let n = 1; while (picks.some(p => p.id === `pick-${n}`)) n++; const p = { id: `pick-${n}`, ...readPick(c, said) }; picks.push(p); fresh.push(p); }
  const likes = [...new Set([...was?.likes ?? [], ...(a.likes ?? []).map(withoutContact).filter(Boolean)])];
  return { wishes: { ...was, words: a.words === undefined ? was?.words ?? '' : withoutContact(a.words), likes, picks }, fresh, dropped };
}

/** Where in this job a sure pick may go, by what its maker says. */
function placeWords(job: Job, c: Catalog, p: Picked): string {
  const { places } = placesOf(job), all = candidates(c).filter(x => p.tiles.some(t => t.product === x.p.id && `${t.product}/${t.item}` === itemKey(x.p, x.i))); if (!Object.keys(places).length) return '';
  if (!all.length) return 'It is not among the tile suggest_designs lays, because its pattern or color is not drawn as its maker has it: lay it with lay_tile and say so.';
  const good: string[] = [], bad: string[] = []; for (const [k, on] of Object.entries(places) as [Place, Surface[]][]) { const why = all.map(x => speaksAgainst(job, on, x)); if (why.includes(null)) good.push(PLACES[k].toLowerCase()); else bad.push(`${PLACES[k].toLowerCase()} (${why[0]})`); }
  return [good.length ? `Goes on: ${good.join(', ')}.` : '', bad.length ? `Not on: ${bad.join(', ')}.` : ''].filter(Boolean).join(' ');
}
/** Sure picks that pull against each other. Our own judgment, by hue and by busy faces. */
export function clashes(c: Catalog, picks: Picked[]): string[] {
  const all = picks.filter(sure).flatMap(p => { const p0 = c.products.find(x => x.id === p.tiles[0].product), i = p0?.items.find(i => (i.sku ?? i.name) === p.tiles[0].item), cand = candidates(c).find(x => x.p === p0 && x.i === i), color = cand?.m.color ?? i?.color; if (!color) return []; const [l, a, b] = lab(color); return [{ p, l, strong: Math.hypot(a, b), hue: Math.atan2(b, a) * 180 / Math.PI, busy: !!cand && (!!cand.m.motif || cand.kind === 'marble' || cand.kind === 'terrazzo' || cand.kind === 'wood') && cand.p.kind === 'tile', kind: cand?.kind }]; }), out: string[] = [];
  for (const [n, x] of all.entries()) for (const y of all.slice(n + 1)) {
    const d = Math.abs(x.hue - y.hue) % 360, turn = Math.min(d, 360 - d), pair = `${pickWords(x.p)} and ${pickWords(y.p)}`;
    if (Math.min(x.strong, y.strong) > 8 && Math.max(x.strong, y.strong) > 20 && turn > 60) out.push(`${pair} are two clear colors far apart. Let each lead a design of its own, or give one of them only a small place, and say so.`);
    else if (x.busy && y.busy && x.kind !== y.kind) out.push(`${pair} both have a lively face. Side by side they compete: let each lead a design of its own, and say so.`);
  }
  return out;
}

export function sessionText(job: Job, c: Catalog, w: { fresh: Picked[]; dropped: Picked[] }, sizes?: SaidSizes, spoken: string[] = []): string {
  const all = job.wishes!, line = (p: Picked) => p.state === 'sure' ? `- “${p.said}” is ${pickWords(p)}${p.tiles.length === 1 ? ` (${p.tiles[0].product}, item ${p.tiles[0].item})` : ` (${[...new Set(p.tiles.map(t => t.product))].slice(0, 3).join(', ')}: ${p.tiles.slice(0, 8).map(t => t.item).join(' | ')}${p.tiles.length > 8 ? ` and ${p.tiles.length - 8} more` : ''})`}. ${[p.note, placeWords(job, c, p)].filter(Boolean).join(' ')}`
    : p.state === 'missing' ? `- “${p.said}”: NOT IN THE CATALOG. ${p.note} Say so to the customer; take nothing else for it without telling them.` : `- “${p.said}” (${p.id}) IS OPEN. ${p.tiles.length ? `It could be ${p.tiles.map(t => `${t.name} (${t.product}, item ${t.item})`).join(', or ')}. ` : ''}${p.note}`;
  const open = all.picks.filter(p => p.state === 'open' && p.tiles.length), ask = [...sizes?.ask ?? [], ...open.map(p => `which tile is meant by “${p.said}”`)], clash = clashes(c, all.picks);
  return [
    w.fresh.length ? `PICKED:\n${w.fresh.map(line).join('\n')}` : sizes && !all.picks.length ? 'No tile was picked: the wish is enough, choose from the whole catalog.' : '', w.dropped.length ? `Taken off the list: ${w.dropped.map(p => `“${p.said}”`).join(', ')}.` : '', clash.length ? `DO NOT GO TOGETHER EASILY:\n${clash.map(x => `- ${x}`).join('\n')}` : '',
    sizes?.read.length ? `SIZES AS READ: ${sizes.read.join(' ')}` : '', sizes?.assumed.length ? `ASSUMED, ours and not the customer’s: ${sizes.assumed.join('; ')}. resize_space changes a size later.` : '', sizes?.unused.length ? `SAID BUT NOT USED for the size: ${sizes.unused.join('; ')}.` : '', spoken.length ? `SPOKEN OF, NOT DRAWN YET: ${spoken.join('; ')}.` : '',
    ask.length ? `If the customer is there, ask only: ${ask.join('; ')}. Go on without an answer; an open pick is settled with “settle”.` : 'Nothing has to be asked before the first designs.',
  ].filter(Boolean).join('\n\n');
}

/** Marks tile the customer picked, in the list of suggested designs. */
export const isPicked = (job: Job, t: { product?: string; sku?: string; name: string }): boolean => job.wishes?.picks.some(p => sure(p) && p.tiles.some(x => x.product === t.product && (x.item === t.sku || !t.sku && t.name.endsWith(x.item)))) ?? false;
/** What these designs make of the picks: the line of the wish, and why a sure pick is in none of them. */
export function picksIn(job: Job, c: Catalog, ideas: Idea[]): string[] {
  const line = wishLine(job); if (!line) return [];
  const left = job.wishes!.picks.filter(p => sure(p) && !ideas.some(i => i.chosen.some(x => [x.tile, x.second].some(t => t && p.tiles.some(y => y.product === t.product && y.item === (t.sku || y.item))))));
  return [line, ...left.map(p => `In none of these: ${pickWords(p)}. ${placeWords(job, c, p)} The app has no ready design for it here, so lay it yourself with lay_tile or compose.`)];
}
