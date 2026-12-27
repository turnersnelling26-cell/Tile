// What first_round does for a floor, an entry, a patio, steps or a fireplace. The rules are in src/core/otherRound.ts; showers, tubs and backsplashes go by those of firstRound.ts.
import { designs } from '../src/core/choices.ts';
import type { Job } from '../src/core/job.ts';
import { RoundError } from '../src/core/firstRound.ts';
import { forOthers, otherRound, withOthers, type OtherAsk } from '../src/core/otherRound.ts';
import type { Catalog } from '../src/core/products.ts';
import { cutWords, ideaLines, type Idea } from '../src/core/suggest.ts';
import { plural } from '../src/core/words.ts';
import { together } from './carryTool.ts';
import type { Eyes } from './eyes.ts';
import { takeEither, type RoundAskIn } from './roundTool.ts';
import { isPicked, picksIn } from './sessionTool.ts';

export type Others = { ideas: Idea[]; ids: string[]; notes: string[] };
/** Null for a job that goes by the other rules, and for the round after the answers of a customer. */
export function takeOthers(was: Job, c: Catalog, a: OtherAsk & { beside?: boolean; after_answers?: boolean }): { job: Job; more: Others } | null {
  if (a.after_answers || !forOthers(was)) return null;
  if (!a.beside && (was.layers.length || was.choices)) throw new RoundError(`This job has work in it already (${was.choices ? plural(was.choices.length, 'design') : 'tile is laid'}). “beside”: true adds the new ones to it and leaves the rest as it is; choices with “remove” takes away what is not wanted.`);
  // Beside older designs, their tile is not chosen again.
  const old = a.beside ? designs(was).flatMap(d => d.job.layers.flatMap(l => l.type === 'field' ? [d.job.materials.find(m => m.id === l.material)?.sku ?? ''] : [])).filter(Boolean) : [];
  const { ideas, notes } = otherRound(was, c, { ...a, not: [...a.not ?? [], ...new Set(old)] });
  if (!ideas.length) throw new RoundError('Nothing in the catalog is left for this. Take something out of “not”, or start with lay_tile.');
  const { job, ids } = withOthers(was, ideas); return { job, more: { ideas, ids, notes } };
}
/** What first_round lays: by these rules, or by those for walls. */
export const takeAny = (was: Job, c: Catalog, a: RoundAskIn): { job: Job; more: Others | ReturnType<typeof takeEither>['more'] } => takeOthers(was, c, a) ?? takeEither(was, c, a);
export async function othersAnswer(job: Job, c: Catalog, eyes: Eyes, picture: boolean, { ideas, ids, notes }: Others): Promise<{ jpeg?: Buffer; text: string }> {
  const letterOf = new Map(designs(job).map(d => [d.id, d.letter]));
  const text = [...picksIn(job, c, ideas), `Laid: ${plural(ideas.length, 'design')}, kept as designs to choose from${ids.length ? '; the first is open' : ''}.`,
    ...ideas.map((i, n) => [`${ids[n] ? `${ids[n]}: ` : ''}${i.name}. ${i.why}`, ...ideaLines(i).map((l, k) => `  ${l.place}: ${l.tile}${isPicked(job, i.chosen[k].tile) ? ' (THE CUSTOMER’S PICK)' : ''}; ${l.how}; grout ${l.grout}`), `  ${[cutWords(i), ...i.notes].join(' ')}`].join('\n')), ...notes,
    'Which tile goes with which is the app’s own judgment. Look at each one large (choices with “open”, then look), judge it as the customer would, give it a name and a sentence of your own (choices with “change”), and refine or replace the weak ones: a familiar small pattern or a border round the floor is often what is missing. Then build_up for the one that is chosen. Other ones: first_round with “beside”: true and “not” or “seed”.'].filter(Boolean).join('\n\n');
  if (!picture || ideas.length < 2) return { text };
  try { return { jpeg: await together(eyes, ideas.map((i, n) => ({ title: i.name, letter: letterOf.get(ids[n]), job: i.job }))), text }; } catch (e) { return { text: `${text}\n\nThe designs are saved, but the picture could not be made: ${(e as Error).message}` }; }
}
