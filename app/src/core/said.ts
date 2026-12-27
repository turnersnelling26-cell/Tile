// What the customer said of the designs they were shown: which they love, which may be, which not, what it is about, and whether they want another round.
// A person puts it in; the AI reads it and makes the next round from it.
import { designs, letters, tilesByCover, traits, type Design } from './choices.ts';
import type { Choice, Job } from './job.ts';
import { kindOf, TASTE_KINDS } from './taste.ts';
import { FAMILIES, familyOf, lab } from './wear.ts';

export type Said = NonNullable<Choice['said']>;
export type Asked = NonNullable<Choice['asked']>;
export const ANSWERS: Record<Said['answer'], string> = { love: 'Love it', maybe: 'Maybe', no: 'Not for us' };
export const ABOUT: Record<Said['about'][number], string> = { color: 'Color', pattern: 'Pattern', tile: 'Tile', grout: 'Grout', niche: 'Niche', floor: 'Floor', metal: 'Metal' };

/** The job with an answer to one design; the same answer once more takes it back. */
export function withAnswer(job: Job, id: string, answer: Said['answer'], on: string): Job {
  return heardAnew({ ...job, choices: job.choices?.map(c => { if (c.id !== id) return c; const { said, ...rest } = c; return said?.answer === answer ? rest : { ...rest, said: { answer, about: said?.about ?? [], note: said?.note ?? '', on } }; }) });
}
/** What an answer is about, or its words. Without an answer there is nothing to add to. */
export const withSaid = (job: Job, id: string, patch: Partial<Pick<Said, 'about' | 'note'>>): Job => heardAnew({ ...job, choices: job.choices?.map(c => c.id === id && c.said ? { ...c, said: { ...c.said, ...patch } } : c) });

// ---- Another round ----
/** What the customer asked for and nobody has made yet. */
export const openAsk = (job: Job): Asked | null => job.choices?.at(-1)?.asked ?? null;
const onLast = (job: Job, asked: Asked | undefined): Job => ({ ...job, choices: job.choices?.map((c, i, all) => { if (i < all.length - 1) return c; const { asked: _, ...rest } = c; return asked ? { ...rest, asked } : rest; }) });
/** The job with the wish for another round, and what should be different in it. Asked again before it is made, the new words count. */
export const withAsk = (job: Job, words: string, on: string): Job => onLast(job, { on, words: words.trim(), heard: heard(job) });
export const withoutAsk = (job: Job): Job => onLast(job, undefined);
/** Whoever changes an answer while the next round is still to be made means that round. */
const heardAnew = (job: Job): Job => { const asked = openAsk(job); return asked ? onLast(job, { ...asked, heard: heard(job) }) : job; };

/** A color in the word a customer has for it. The borders are our own. */
export function colorWords(hex: string): string {
  const family = familyOf(hex); if (family !== 'color') return FAMILIES.find(f => f[0] === family)![1].toLowerCase();
  const [l, a, b] = lab(hex), turn = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, hue = ([[32, 'red or pink'], [70, 'orange or clay'], [105, 'yellow'], [190, 'green'], [235, 'blue-green'], [295, 'blue'], [345, 'purple']] as const).find(([to]) => turn < to)?.[1] ?? 'red or pink';
  return `${l < 40 ? 'dark ' : l > 75 ? 'pale ' : ''}${hue}`;
}
const MAIN = 0.15; // a tile that covers less than this part of a design does not give it its color
function styleOf(job: Job) {
  const all = tilesByCover(job), sum = all.reduce((n, x) => n + x.covers, 0), main = all.filter(x => x.covers >= sum * MAIN).slice(0, 4);
  // What a composition is painted with lies in the layer of its first tile, so its colors come from the recipe.
  const painted = (job.composed ?? []).flatMap(r => r.paint.flatMap(p => p.tiles.flatMap(t => job.materials.find(m => m.id === (r.tiles?.[t] ?? t)) ?? []))), hexes = [...new Set([...painted, ...main.map(x => x.tile)].map(m => m.color))].slice(0, 8);
  return { colors: [...new Set(hexes.map(colorWords))].join(', ').replace(/^dark(?=,|$)|(?<=, )dark(?=,|$)/, 'near black'), hexes: hexes.join(', '), tile: main[0]?.tile.name ?? '', kind: TASTE_KINDS[kindOf(job)] };
}
const ORDER: Said['answer'][] = ['love', 'maybe', 'no'];
const called = (d: Design) => `${d.letter}. ${d.name} (${d.id})`;
const spoken = (s: Said) => `${s.about.length ? `, about its ${s.about.map(x => ABOUT[x].toLowerCase()).join(', ')}` : ''}${s.note.trim() ? `: “${s.note.trim()}”` : ''}`;
/** Everything that was said, with the traits of each design it was said of: kept with the wish for a round, so that it still stands when a design is changed or taken away. */
function heard(job: Job): string {
  const said = designs(job).flatMap(d => { const s = job.choices?.find(c => c.id === d.id)?.said; return s ? [{ d, s, style: styleOf(d.job) }] : []; }).sort((a, b) => ORDER.indexOf(a.s.answer) - ORDER.indexOf(b.s.answer)), loved = said.filter(x => x.s.answer === 'love');
  const shared = loved.length > 1 ? (['colors', 'tile', 'kind'] as const).filter(k => loved[0].style[k] && loved.every(x => x.style[k] === loved[0].style[k])).map(k => loved[0].style[k]) : [];
  return [...said.flatMap(({ d, s, style }) => [`- ${ANSWERS[s.answer].toUpperCase()}: ${called(d)}${spoken(s)}`, `    Its colors: ${style.colors || 'none yet'}${style.hexes ? ` (${style.hexes})` : ''}. How it works: ${style.kind}.`, ...s.answer === 'no' ? [] : [`    ${traits(d.job).filter(t => t.what !== 'Behind the tile').map(t => `${t.what}: ${t.is}`).join('. ')}.`]]),
    ...shared.length ? [`What all they love have in common: ${shared.join('; ')}.`] : []].join('\n');
}

const nth = (n: number) => ['', 'FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH'][n] ?? `${n}TH`;
const ENOUGH = 3; // designs that make a round worth showing
/** For the AI, before anything else: the round the customer asked for, while it is not made yet. Null when there is none to make. */
export function askWords(job: Job): string | null {
  const all = job.choices ?? (job.left ? [job.left] : []), i = all.findLastIndex(c => c.asked); if (i < 0) return null;
  const made = all.slice(i + 1), asked = all[i].asked!, n = all.slice(0, i + 1).filter(c => c.asked).length + 1; if (made.length >= ENOUGH || made.some(c => c.said)) return null;
  const names = designs(job), loved = all.slice(0, i + 1).filter(c => c.said?.answer === 'love' || c.said?.answer === 'maybe'), from = loved.find(c => c.said!.answer === 'love') ?? loved[0];
  return [`THE CUSTOMER ASKED FOR A ${nth(n)} ROUND (${asked.on}). ${made.length ? `So far it has ${made.map(c => called(names.find(d => d.id === c.id)!)).join(', ')}; make it three or four.` : 'Make it first, before anything else in this job.'}`,
    asked.words ? `What should be different, in their words: “${asked.words}”` : 'They did not say what should be different.', asked.heard || 'They had said nothing of single designs.',
    'HOW TO MAKE IT: “first_round” with after_answers: true lays four at once, by rules that know only the plainest words; refine those, or make them by hand:',
    `- Three or four new designs, each with “choices”, add: {${from ? ` from: "${from.id}",` : ''} name, note }. “from” is the design it comes from, and the customer reads that on its card; the note says in a sentence what stayed and what is new.`,
    '- Their words above come first. Keep what they named as good; change one or two things in each design, a different thing in each, and let one go a step further than they asked.',
    '- A no is about what they named there. Where they named nothing, leave out its color and the way it works together, not every tile in it.',
    '- Leave the designs they have seen as they are, also the refused ones: what was said stands beside them. New ones show above them by themselves, as a round of their own.',
    '- Look at each before you go on, then show the round: “choices” with a picture.'].join('\n');
}
/** What a tool says of a job, after the round that has to be made first. */
export const askFirst = (job: Job, words: string): string => [askWords(job), words].filter(Boolean).join('\n\n');

/** For the AI: what was said, and what to do with it. Null while nobody said anything. */
export function saidWords(job: Job): string | null {
  const all = job.choices ?? [], said = all.filter(c => c.said), asks = all.filter(c => c.asked), taken = (job.gone ?? []).filter(g => g.said), last = job.left?.said ? job.left : null; if (!said.length && !asks.length && !taken.length && !last) return null;
  const list = designs(job), names = new Map(list.map(d => [d.id, d])), open = all.length - said.length, there = new Set(all.map(c => c.id));
  const rounds = asks.flatMap((c, i) => { const made = list.filter(d => d.round === i + 2); return made.length ? [`Round ${i + 2} was asked for on ${c.asked!.on}${c.asked!.words ? `: “${c.asked!.words}”` : ''}. It is ${made.map(called).join(', ')}.`] : []; });
  // Of a design that was taken away since, what was said is still in the wish for a round that came after it.
  const gone = new Map(asks.flatMap(c => c.asked!.heard.split(/\n(?=- |What )/).flatMap(part => { const id = /^- .*?\((choice-[\w-]+)\)/.exec(part)?.[1]; return id && !there.has(id) ? [[id, part] as const] : []; })));
  const letter = letters([...all, ...job.gone ?? [], ...job.left ? [job.left] : []]), plain = (g: { id: string; name: string; said?: Said }) => `- ${ANSWERS[g.said!.answer].toUpperCase()}: ${letter.get(g.id)}. ${g.name || designs(job).find(d => d.open)!.name} (${g.id})${spoken(g.said!)}`;
  for (const g of taken) if (!gone.has(g.id)) gone.set(g.id, `${plain(g)}\n    ${g.look}`);
  if (last) rounds.unshift('WHAT THE CUSTOMER SAID of the design that is left:', plain(last));
  if (gone.size) rounds.push('Said of designs that are gone since:', ...gone.values());
  return [...said.length ? ['WHAT THE CUSTOMER SAID of the designs they were shown:', ...said.toSorted((a, b) => ORDER.indexOf(a.said!.answer) - ORDER.indexOf(b.said!.answer)).map(c => `- ${ANSWERS[c.said!.answer].toUpperCase()}: ${called(names.get(c.id)!)}${spoken(c.said!)}`)] : [], ...said.length && open ? [`Nothing was said of ${open === 1 ? 'one design' : `${open} designs`}: that is not a no.`] : [], ...rounds,
    askWords(job) ? 'They want another round: how to make it stands at “THE CUSTOMER ASKED FOR”.' : [...said, last].some(c => c?.said!.answer === 'love') ? 'For the next round copy what they love (add with “from”), keep what they named as good, change one or two things in each, and leave out what they named under NOT FOR US. Say in the note what came from which design.' : 'Nothing is loved yet: ask what is missing, or show designs that differ from these in color first.'].join('\n');
}
