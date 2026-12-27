// The round after the first through the MCP tool first_round (`after_answers`): laid from what the customer said of the last one, and seen side by side. The rules are in src/core/nextRound.ts.
import { designs } from '../src/core/choices.ts';
import type { Job } from '../src/core/job.ts';
import { nextRound, withNext, type Next } from '../src/core/nextRound.ts';
import type { Catalog } from '../src/core/products.ts';
import { plural } from '../src/core/words.ts';
import { together } from './carryTool.ts';
import type { Eyes } from './eyes.ts';
import { checked } from './say.ts';

export type Following = { made: Next[]; ids: string[]; notes: string[] };
/** Only from answers a person gave: without any there is nothing to go on from. */
export function takeNext(was: Job, c: Catalog, count = 4): { job: Job; more: Following } {
  const all = was.choices ?? []; if (!all.some(d => d.said || d.asked)) throw new Error('Nobody has answered yet, so there is nothing to go on from. The customer answers in the app (Show the customer: Love it, Maybe, Not for us). What they told you in words: change the designs by it yourself (choices with “add” and “from”).');
  const { made, notes } = nextRound(was, c, count); if (!made.length) throw new Error(`Nothing could be laid from their answers. ${notes.join(' ')} Make the designs yourself: choices with “add” and “from”.`.replace(/\s+/g, ' '));
  const job = withNext(was, made, new Date().toLocaleDateString('sv')); return { job, more: { made, ids: job.choices!.slice(-made.length).map(d => d.id), notes } };
}
export async function nextAnswer(job: Job, eyes: Eyes, picture: boolean, { made, ids, notes }: Following): Promise<{ jpeg?: Buffer; text: string }> {
  const of = new Map(designs(job).map(d => [d.id, d])), titled = made.map((m, i) => ({ m, d: of.get(ids[i])! })), toDo = (j: Job) => { const all = [...new Set(checked(j).split('\n').filter(l => /^\s*PROBLEM:/.test(l)).map(l => l.trim().replace(/^PROBLEM: /, '')))]; return all.length ? `check_job finds ${plural(all.length, 'thing')} to put right: ${all[0].slice(0, 200)}${all.length > 1 ? ` | and ${all.length - 1} more` : ''}` : 'check_job finds nothing wrong in the drawing.'; };
  const text = [`Laid: ${plural(made.length, 'design')} for the next round, from what the customer said. The designs they have seen stay as they are, and what was open stays open.`,
    ...titled.map(({ m, d }) => `${d.letter}. ${m.name} (${d.id}${m.from ? `, from ${of.get(m.from)?.letter ?? m.from}` : ', new'})\n  ${m.note}\n  ${toDo(d.job)}`), ...notes,
    'One thing is different in each, by rules that read only the plainest of their words (darker, warmer, calmer, smaller). Read their words again beside the pictures: what these do not answer, make yourself (choices with “add” and “from”). Give each a name and a sentence of your own, and look at each large before you show the round.'].join('\n\n');
  if (!picture || made.length < 2) return { text };
  try { return { jpeg: await together(eyes, titled.map(({ d }) => ({ title: d.name, letter: d.letter, job: d.job }))), text }; } catch (e) { return { text: `${text}\n\nThe designs are saved, but the picture could not be made: ${(e as Error).message}` }; }
}
