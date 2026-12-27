// What the tool start_session does beside building the space: says what of the customer's picks is sure, what is open and what was assumed. Reading and keeping them is in src/core/session.ts, which the form on the start page uses too.
import { z } from 'zod';
import type { Job, Picked } from '../src/core/job.ts';
import { pickWords, wishLine } from '../src/core/picks.ts';
import type { Catalog } from '../src/core/products.ts';
import { SPOTS, type SaidSizes, type Spot } from '../src/core/saidSizes.ts';
import { beginSession, clashes, placeWords, ROUND_SPOTS, sure, withWishes, type Begun } from '../src/core/session.ts';
import type { Idea } from '../src/core/suggest.ts';

export { beginSession, clashes, withWishes };

const len = z.union([z.string(), z.number()]), wall = z.enum(['back', 'left', 'right']), side = z.enum(['left', 'right']), at = z.enum(['left', 'middle', 'right']);
/** A part of which there is one or none. */
const part = <T extends z.ZodRawShape>(shape: T, such: string) => z.union([z.boolean(), z.strictObject(shape)], { error: `Give false for none, true when no more was said of it, or what was said, such as ${such}. It takes: ${Object.keys(shape).join(', ')}` }).optional();
/** What the AI itself understood (core/saidGiven.ts). Left and right are seen from the entrance, or from in front of the counter. */
const understood = z.strictObject({
  width: len.optional().describe('Along the back wall, the tub or the counter'), depth: len.optional(), height: len.optional().describe('Of the tile: from the floor, or over the counter of a backsplash'), count: z.number().int().min(1).max(100).optional().describe('Steps'), curb: z.boolean().optional(),
  niches: z.array(z.strictObject({ wall: wall.optional(), width: len.optional(), height: len.optional(), depth: len.optional(), up: len.optional().describe('Its lower edge over the floor') })).optional().describe('All of them; [] for none'),
  windows: z.array(z.strictObject({ wall: wall.optional(), at: at.optional().describe('Of a backsplash, instead of wall'), width: len.optional(), height: len.optional(), up: len.optional().describe('Its sill over the floor, or over the counter') })).optional().describe('All of them; [] for none'),
  bench: part({ along: z.enum(['back', 'left', 'right', 'both']).optional(), depth: len.optional(), up: len.optional() }, '{"along": "left", "depth": "14 in"}'), corner_seat: part({ corner: side.optional(), side: len.optional(), up: len.optional() }, '{"corner": "right"}'),
  half_wall: part({ side: side.optional(), height: len.optional(), glass: z.boolean().optional().describe('Glass over it') }, '{"side": "left", "height": "42 in"}'), glass_side: z.union([z.literal(false), side]).optional().describe('The side that is glass or open and has no tiled wall; false: both have one'),
  wet_wall: z.union([z.literal(false), wall]).optional().describe('With the shower head and valve'), drain: z.enum(['back', 'left', 'right', 'middle']).optional().describe('middle: a point drain; else a linear one along that wall'), ceiling: z.boolean().optional().describe('Tiled'),
  range: part({ at: at.optional(), width: len.optional() }, '{"at": "middle", "width": "36 in"}'), hood: z.boolean().optional(), sink: part({ at: at.optional(), under_window: z.boolean().optional() }, '{"at": "left", "under_window": true}'), uppers: z.boolean().optional().describe('Wall cabinets'),
});

export const sessionShape = {
  place: z.enum(Object.keys(SPOTS) as [Spot, ...Spot[]]).optional().describe('What is tiled. Needed for a new job. floor: of any room. A whole bathroom: start with its shower or tub, then add_space for the room'),
  sizes: z.string().max(1000).optional().describe('In plain words, as they were said: "about 5 by 3, eight foot ceiling", "a normal tub", "ten feet of counter". Left out or vague: the usual size, named as ours. Left out here, they are read from “words” too. Niches, windows, a bench or seat, the wall with the shower head, and round a backsplash the range, sink, hood, cabinets and counter are drawn as well, from here or from “words”: "a 12 x 28 niche in the back wall", "a bench on the left", "white oak cabinets and a 36 inch range"'),
  words: z.string().max(4000).optional().describe('What the customer said they want, in their own words, not yours. Leave out names, addresses and phone numbers'),
  understood: understood.optional().describe('What you understood of the space from all they said. Give it whenever they speak of its size or of anything in it: “sizes” and “words” are read by simple rules that often miss or misread a part, and what you give here wins over them. The rules fill in only what is not here. A part is taken whole: put in all that was said of it, what you leave out in it gets our usual value. false or [] says there is none, as when they only tell of a bench their sister has. Lengths like "14 in", "5 ft" or "350 mm". Only what they said, never your own idea of it'),
  likes: z.array(z.string().min(1).max(200)).max(20).optional().describe('What they like or do not want, one each: "warm brass", "no gray", "handmade look"'),
  picks: z.array(z.string().min(1).max(200)).max(20).optional().describe('Tile they picked, one each, as they said it or as the tag has it: "the bee hive one in ash gray", "Marazzi zellige neo", "P011 8 1/2 x 10". Do not put it right yourself. None at all is just as well'),
  name: z.string().min(1).optional().describe('Of the job; by its place when left out. Not the name of the customer'), units: z.enum(['in', 'mm']).optional().describe('Left out: by how the sizes were said, else inches'),
  job: z.string().optional().describe('Id of a job that is there: writes down more of the same for it, without “place”, “sizes” and “understood”. “words” then takes the place of the old words; picks and likes come on top'),
  settle: z.array(z.strictObject({ pick: z.string().describe('Its id or the words it was said with'), is: z.string().min(1).nullable().describe('What the customer answered: an item number or a name with its color. null: they do not want it any more') })).min(1).max(20).optional().describe('With “job”: settles picks that were open. Only what the customer said, never your guess'),
};
export const SESSION_SAYS = 'The best first call when somebody describes what they want: rough sizes, their own words and, if there are any, tile they picked become a job in one step, with the space drawn, and with the niches, the window, the bench or the kitchen they speak of; what is spoken of and not drawn is named. Each pick is answered with the exact tile, the few it could be, or “not in the catalog”; nothing is ever put in its place silently. A wish without picks is enough. Say in “understood” what you yourself read of the space: it wins over the rules that read the words. What nobody said gets a usual size and is named as assumed. The picks and words stay with the job, and suggest_designs, compose, carry_idea and read_job bring them back. Do not ask the customer for name, address, contact, budget or prices. Then make six designs: suggest_designs for a start, your own with lay_tile and compose. With “job” it writes down what they say later.';

export function sessionText(job: Job, c: Catalog, w: { fresh: Picked[]; dropped: Picked[] }, sizes?: SaidSizes, spoken: string[] = [], heard = '', given: string[] = []): string {
  const all = job.wishes!, line = (p: Picked) => p.state === 'sure' ? `- “${p.said}” is ${pickWords(p)}${p.tiles.length === 1 ? ` (${p.tiles[0].product}, item ${p.tiles[0].item})` : ` (${[...new Set(p.tiles.map(t => t.product))].slice(0, 3).join(', ')}: ${p.tiles.slice(0, 8).map(t => t.item).join(' | ')}${p.tiles.length > 8 ? ` and ${p.tiles.length - 8} more` : ''})`}. ${[p.note, placeWords(job, c, p)].filter(Boolean).join(' ')}`
    : p.state === 'missing' ? `- “${p.said}”: NOT IN THE CATALOG. ${p.note} Say so to the customer; take nothing else for it without telling them.` : `- “${p.said}” (${p.id}) IS OPEN. ${p.tiles.length ? `It could be ${p.tiles.map(t => `${t.name} (${t.product}, item ${t.item})`).join(', or ')}. ` : ''}${p.note}`;
  const open = all.picks.filter(p => p.state === 'open' && p.tiles.length), ask = [...sizes?.ask ?? [], ...open.map(p => `which tile is meant by “${p.said}”`)], clash = clashes(c, all.picks);
  return [
    w.fresh.length ? `PICKED:\n${w.fresh.map(line).join('\n')}` : sizes && !all.picks.length ? 'No tile was picked: the wish is enough, choose from the whole catalog.' : '', w.dropped.length ? `Taken off the list: ${w.dropped.map(p => `“${p.said}”`).join(', ')}.` : '', clash.length ? `DO NOT GO TOGETHER EASILY:\n${clash.map(x => `- ${x}`).join('\n')}` : '',
    heard ? `WISHES AS READ (their own words count where this is wrong): ${heard}` : '', given.length ? `FROM “understood”, as you gave it: ${given.join('; ')}.` : '', sizes?.read.length ? `${given.length ? 'THE REST AS READ FROM THEIR WORDS by our rules, which may be wrong' : 'SIZES AS READ'}: ${sizes.read.join(' ')}` : '', sizes?.assumed.length ? `ASSUMED, ours and not the customer’s: ${sizes.assumed.join('; ')}. resize_space changes a size later.` : '', sizes?.unused.length ? `SAID BUT NOT USED for the size: ${sizes.unused.join('; ')}.` : '', spoken.length ? `SPOKEN OF, NOT DRAWN YET: ${spoken.join('; ')}.` : '',
    ask.length ? `If the customer is there, ask only: ${ask.join('; ')}. Go on without an answer; an open pick is settled with “settle”.` : 'Nothing has to be asked before the first designs.',
  ].filter(Boolean).join('\n\n');
}

/** The answer to a new session. `job` is as it was saved. */
export function begunText(job: Job, c: Catalog, place: Spot, b: Begun): string {
  return [`Created and saved: “${job.name}” (id ${job.id}), units ${job.units}. ${SPOTS[place]}: ${job.surfaces.map(s => s.id).join(', ')}.`, sessionText(job, c, b, b.sizes, b.spoken, b.heard, b.given), ...b.notes.length ? [b.notes.join('\n')] : [],
    `Next: six designs. ${(ROUND_SPOTS as readonly string[]).includes(place) ? `first_round with "job": "${job.id}" lays six to start from, quiet to bold; then look at each and make it yours.` : `first_round with "job": "${job.id}" lays six for this ${place} too, picked tile first; then look at each and make it yours.`}`].join('\n\n');
}

/** Marks tile the customer picked, in the list of suggested designs. */
export const isPicked = (job: Job, t: { product?: string; sku?: string; name: string }): boolean => job.wishes?.picks.some(p => sure(p) && p.tiles.some(x => x.product === t.product && (x.item === t.sku || !t.sku && t.name.endsWith(x.item)))) ?? false;
/** What these designs make of the picks: the line of the wish, and why a sure pick is in none of them. */
export function picksIn(job: Job, c: Catalog, ideas: Idea[]): string[] {
  const line = wishLine(job); if (!line) return [];
  const left = job.wishes!.picks.filter(p => sure(p) && !ideas.some(i => i.chosen.some(x => [x.tile, x.second].some(t => t && p.tiles.some(y => y.product === t.product && y.item === (t.sku || y.item))))));
  return [line, ...left.map(p => `In none of these: ${pickWords(p)}. ${placeWords(job, c, p)} The app has no ready design for it here, so lay it yourself with lay_tile or compose.`)];
}
