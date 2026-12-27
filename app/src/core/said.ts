// What the customer said of the designs they were shown: which they love, which may be, which not, and what it is about. A person puts it in; the AI reads it and makes the next round from it.
import { designs } from './choices.ts';
import type { Choice, Job } from './job.ts';

export type Said = NonNullable<Choice['said']>;
export const ANSWERS: Record<Said['answer'], string> = { love: 'Love it', maybe: 'Maybe', no: 'Not for us' };
export const ABOUT: Record<Said['about'][number], string> = { color: 'Color', pattern: 'Pattern', tile: 'Tile', grout: 'Grout', niche: 'Niche', floor: 'Floor', metal: 'Metal' };

/** The job with an answer to one design; the same answer once more takes it back. */
export function withAnswer(job: Job, id: string, answer: Said['answer'], on: string): Job {
  return { ...job, choices: job.choices?.map(c => { if (c.id !== id) return c; const { said, ...rest } = c; return said?.answer === answer ? rest : { ...rest, said: { answer, about: said?.about ?? [], note: said?.note ?? '', on } }; }) };
}
/** What an answer is about, or its words. Without an answer there is nothing to add to. */
export const withSaid = (job: Job, id: string, patch: Partial<Pick<Said, 'about' | 'note'>>): Job => ({ ...job, choices: job.choices?.map(c => c.id === id && c.said ? { ...c, said: { ...c.said, ...patch } } : c) });

/** For the AI: what was said, and what to do with it. Null while nobody said anything. */
export function saidWords(job: Job): string | null {
  const names = new Map(designs(job).map(d => [d.id, `${d.letter}. ${d.name}`])), all = job.choices ?? [], said = all.filter(c => c.said); if (!said.length) return null;
  const line = (c: Choice) => `- ${ANSWERS[c.said!.answer].toUpperCase()}: ${names.get(c.id)} (${c.id})${c.said!.about.length ? `, about its ${c.said!.about.map(x => ABOUT[x].toLowerCase()).join(', ')}` : ''}${c.said!.note.trim() ? `: “${c.said!.note.trim()}”` : ''}`, order = ['love', 'maybe', 'no'], open = all.length - said.length;
  return ['WHAT THE CUSTOMER SAID of the designs they were shown:', ...said.toSorted((a, b) => order.indexOf(a.said!.answer) - order.indexOf(b.said!.answer)).map(line), ...open ? [`Nothing was said of ${open === 1 ? 'one design' : `${open} designs`}: that is not a no.`] : [],
    said.some(c => c.said!.answer === 'love') ? 'For the next round copy what they love (add with “from”), keep what they named as good, change one or two things in each, and leave out what they named under NOT FOR US. Say in the note what came from which design.' : 'Nothing is loved yet: ask what is missing, or show designs that differ from these in color first.'].join('\n');
}
