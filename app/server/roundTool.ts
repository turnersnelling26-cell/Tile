// What the tool first_round does: six finished designs of one space, laid into the job as designs to choose from, and seen side by side. The rules are in src/core/firstRound.ts.
import { z } from 'zod';
import { designs } from '../src/core/choices.ts';
import { draftLines, firstRound, KINDS, RoundError, wallsFor, withRound, type Draft } from '../src/core/firstRound.ts';
import type { Job } from '../src/core/job.ts';
import { wishLine } from '../src/core/picks.ts';
import type { Catalog } from '../src/core/products.ts';
import { plural } from '../src/core/words.ts';
import { together } from './carryTool.ts';
import type { Eyes } from './eyes.ts';
import { nextAnswer, takeNext, type Following } from './nextTool.ts';
import { checked } from './say.ts';

const NAMES = Object.keys(KINDS).join(', ');
export const roundShape = {
  not: z.array(z.string().min(1).max(100)).max(40).optional().describe(`What should not come (again): kinds (${NAMES}), colors, series or item numbers. For new ones after a first round, name what the customer did not like`),
  seed: z.number().int().min(0).max(9999).optional().describe('Another number gives other designs for the same wish; the same number the same ones'),
  count: z.number().int().min(1).max(6).optional().describe('How many. 6 when left out'),
  beside: z.boolean().optional().describe('true: adds them beside the designs that are in the job already. Without it, a job in which tile is laid is left as it is'),
  after_answers: z.boolean().optional().describe('true, once the customer has answered in the app: lays the next round (four designs, or “count”) from what they loved, one thing changed in each, by what they named and asked for. Without “not”, “seed” and “beside”'),
  picture: z.boolean().optional().describe('false leaves out the picture of all of them side by side'),
};
export type RoundAskIn = { [K in keyof typeof roundShape]?: z.infer<(typeof roundShape)[K]> };
export const ROUND_SAYS = 'Six complete designs in one call, right after start_session. For a floor, entry, patio, steps or fireplace: six of real tile that lead with the color asked for. For a shower, tub or backsplash: from quiet to bold, each of another kind (one tile laid well, a familiar shape drawn by its grout, a gradient of small mosaic, two tiles that go together, relief in one color, one deep color in herringbone), in real tile with item numbers, chosen by the customer’s words, colors and picks and by what each maker allows there. Shower floor, niche, curb, floor, grout and metal are chosen with it; fittings and edge trim are in it in that metal, and a backsplash gets cabinets, in the wood that was named. They are kept as designs to choose from (choices), and come back as one picture. These are strong starts, not the end: look at every one large with look, be hard on it, give it a name of your own, refine what is nearly right, and replace what is weak with your own lay_tile and compose. With picked tile about half use it, and each says whether its tile was picked or found. Never writes over work: a job with tile in it needs “beside”. Once the customer has answered, “after_answers” lays the round after it.';

const problemsOf = (job: Job): string => {
  const lines = checked(job).split('\n').filter(l => /^\s*PROBLEM:|^WHAT TO DO:/.test(l)).map(l => l.trim().replace(/^PROBLEM: /, '')), all = [...new Set(lines)];
  return all.length ? `check_job finds ${plural(all.length, 'thing')} to put right: ${all.slice(0, 3).map(t => t.length > 210 ? `${t.slice(0, 208).trimEnd()}…` : t).join(' | ')}${all.length > 3 ? ` | and ${all.length - 3} more` : ''}` : 'check_job finds nothing wrong in the drawing; what goes behind the tile is still open (build_up).';
};
const cuts = (d: Draft) => `${d.narrow ? `${plural(d.narrow, 'narrow cut')} to look at in the drawing (move_tile with “fewest”).` : 'No narrow cuts.'}`;
export function takeRound(was: Job, c: Catalog, a: RoundAskIn): { job: Job; more: { drafts: Draft[]; ids: string[]; notes: string[] } } {
  wallsFor(was);
  if (!a.beside && (was.layers.length || was.choices)) throw new RoundError(`This job has work in it already (${was.choices ? plural(was.choices.length, 'design') : `tile on ${plural(new Set(was.layers.map(l => l.surface)).size, 'surface')}`}). “beside”: true adds the new ones to it and leaves the rest as it is; choices with “remove” takes away what is not wanted.`);
  // Beside older designs, their tile is not chosen again.
  const old = a.beside ? designs(was).flatMap(d => d.job.layers.flatMap(l => l.type === 'field' ? [d.job.materials.find(m => m.id === l.material)?.sku ?? ''] : [])).filter(Boolean) : [];
  const { drafts, notes } = firstRound(was, c, { ...a, not: [...a.not ?? [], ...new Set(old)] });
  if (!drafts.length) throw new RoundError('Nothing in the catalog is left for this. Take something out of “not”, or start with lay_tile.');
  const { job, ids } = withRound(was, drafts); return { job, more: { drafts, ids, notes } };
}
/** The first round, or with `after_answers` the one after it. */
export function takeEither(was: Job, c: Catalog, a: RoundAskIn): { job: Job; more: ReturnType<typeof takeRound>['more'] | Following } {
  if (!a.after_answers) return takeRound(was, c, a);
  if (a.not || a.seed !== undefined || a.beside) throw new RoundError('“after_answers” goes by what the customer said, so “not”, “seed” and “beside” do not go with it.');
  return takeNext(was, c, a.count);
}
export async function roundAnswer(job: Job, eyes: Eyes, a: RoundAskIn, more: { drafts: Draft[]; ids: string[]; notes: string[] } | Following): Promise<{ jpeg?: Buffer; text: string }> {
  if ('made' in more) return nextAnswer(job, eyes, a.picture !== false, more);
  const { drafts, ids, notes } = more, letterOf = new Map(designs(job).map(d => [d.id, d.letter]));
  const text = [
    wishLine(job), `Laid: ${plural(drafts.length, 'design')}, kept as designs to choose from${ids.length ? `; the first is open` : ''}.`,
    ...drafts.map((d, i) => [`${ids[i] ? `${ids[i]}: ` : ''}${draftLines(d).join('\n')}`, ((found: string) => `  ${/narrower than/.test(found) ? '' : `${cuts(d)} `}${found}`)(problemsOf(d.job)) /* two counts of narrow cuts beside each other would contradict one another */, ...d.notes.map(n => `  ${n}`)].join('\n')), ...notes,
    `Now look at each one large (choices with “open”, then look), and judge it as the customer would: would they want to live with it? Give it a name and a sentence of your own (choices with “change”), refine or replace the weak ones, then show them. Fittings and edge trim are in already, chosen by the metal alone: for the one that is chosen, go through them with choose_fixtures, then build_up. Other ones: first_round with “beside”: true and “not” or “seed”.`,
  ].filter(Boolean).join('\n\n');
  if (a.picture === false || drafts.length < 2) return { text };
  // The frame and handles of a sliding door stand across the middle of every shower, and it is the tile that is to be judged.
  const GLASS = ['glass', 'glass-door', 'glass-slider'], bare = (j: Job): Job => ({ ...j, things: j.things.filter(t => !GLASS.includes(t.kind)) }), door = drafts.some(d => d.job.things.some(t => GLASS.includes(t.kind)));
  try { return { jpeg: await together(eyes, drafts.map((d, i) => ({ title: d.name, letter: letterOf.get(ids[i]), job: bare(d.job) }))), text: door ? `${text}\n\nThe glass door is in the designs, but left out of this picture so that the tile can be seen.` : text }; } catch (e) { return { text: `${text}\n\nThe designs are saved, but the picture could not be made: ${(e as Error).message}` }; }
}
