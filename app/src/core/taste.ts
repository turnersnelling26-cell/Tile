// What people said of designs before, so that the next ones begin there: the grades the owner gave in December 2026, and what customers of this folder loved, refused and approved.
// It is read by the AI before it designs (design_guide). It holds no names of clients, and nothing here is guessed: a design that nobody spoke about is not in it.
// What customers said is read from the jobs each time and kept nowhere else, so a job that is taken away takes its answers along. The user can switch it off, or have single jobs left out.
import { designs, traits, type Design } from './choices.ts';
import type { Job } from './job.ts';
import { FormatError } from './schema.ts';
import { patternWords, plural } from './words.ts';

/** How a design works. The four a person can tell apart at a glance; found from the recipe of a job by `kindOf`. */
export const TASTE_KINDS = { gradient: 'one color that changes over the wall', 'one-tile': 'the tile itself: its shape, laying, grout and color', figure: 'a figure or picture drawn in tile', check: 'a check or plaid' } as const;
export type TasteKind = keyof typeof TASTE_KINDS;
/** `grade`: 1 to 10, where somebody gave one. An approved job has none: the client took it, which says yes and not how much. */
export type Taste = { id: string; who: 'owner' | 'client'; place: string; kind: TasteKind; look: string; grade: number | null; note: string; /** What a client said of it; null in one that was graded. */ answer: Answer | null; /** Where it was made from an earlier design that was answered too: what was said of that one, and what is different. */ step?: { was: Answer; changed: string } };
type Answer = 'approved' | 'love' | 'maybe' | 'no';

const owner = (id: string, place: string, kind: TasteKind, look: string, grade: number, note: string): Taste => ({ id, who: 'owner', place, kind, look, grade, note, answer: null });
/** The owner's grades of 2026-12-27, their notes shortened. The kinds were named after the grades were known. */
export const FIRST_ROUND: readonly Taste[] = [
  owner('d07', 'tub', 'one-tile', 'white star and cross drawn by clay grout, brass, clay floor', 8, 'Colors very nice, cream and bronze, great pattern. Only the dark niche against the light wall throws one off.'),
  owner('d08', 'shower', 'gradient', 'deep blue-green to white, hand-made 4 in tile', 7, 'Nice colors. Smaller tile would blend the gradient better.'),
  owner('d11', 'shower', 'gradient', 'caramel tile on the slant with one pale beam', 7, 'Cool and creative, colors go together. Matte would be better than gloss for tile like this.'),
  owner('d17', 'shower', 'gradient', 'green to white in upright offset tile, stone bench', 7, 'Very nice colors, the bench is a nice addition. The honey niche does not follow the rest.'),
  owner('d21', 'shower', 'one-tile', 'petrol herringbone, brass', 7, 'Nice colors, herringbone is a nice choice with the gold accents.'),
  owner('d05', 'bar', 'figure', 'gold lines on black penny rounds', 6, 'Shape and colors kind of work, not my style.'),
  owner('d10', 'kitchen', 'one-tile', 'green pickets', 6, 'The green is nice, a lot of people like it. It clashed a bit with the cabinets.'),
  owner('d24', 'tub', 'one-tile', 'white relief tile in turned blocks', 6, ''),
  owner('d02', 'tub', 'one-tile', 'green fluted tile, white above, one gold line', 5, 'Green and gold are nice. The green stops short; its proportion to the white is off.'),
  owner('d04', 'fireplace', 'one-tile', 'clay herringbone in two tones', 5, ''),
  owner('d14', 'kitchen', 'figure', 'hills in fish scale tile', 5, 'I do like fish scale tile. The green is out of place and the pattern off putting.'),
  owner('d15', 'fireplace', 'one-tile', 'navy, matte and glossy', 5, 'Some people might like the dark blue, not my style.'),
  owner('d18', 'kitchen', 'gradient', 'blue cubes that turn white', 5, 'Nice colors but an odd choice for a gradient.'),
  owner('d19', 'powder room', 'figure', 'brass rays on orange', 5, 'Cool colors, but the pattern is very odd.'),
  owner('d22', 'tub', 'check', 'green and white gingham', 5, ''),
  owner('d23', 'fireplace', 'one-tile', 'oxblood flutes', 5, ''),
  owner('d01', 'kitchen', 'figure', 'dark blue and cream ikat', 4, 'Colors good, an odd pattern.'),
  owner('d03', 'shower', 'figure', 'contour lines in blue hexagons', 4, 'Dark blue and white go well, the light blue is out of place. Too much.'),
  owner('d13', 'entry', 'figure', 'clay star and cross with an ochre frame', 4, 'A style that would make this work is rare.'),
  owner('d16', 'shower', 'figure', 'half moons that rise, blue and white', 4, 'Blue and white is nice. Plain tile into half circles is off putting.'),
  owner('d12', 'tub', 'figure', 'rings of a tree in hexagons', 3, 'Creative, but rare that someone would like the circles.'),
  owner('d06', 'powder room', 'figure', 'green, black and white chevrons', 2, 'Too busy, colors clash, gimmicky.'),
  owner('d09', 'patio', 'figure', 'light of a window in mosaic', 2, 'Not sure what the idea was.'),
  owner('d20', 'shop floor', 'figure', 'blue twill with red letters', 2, ''),
];
/** The owner's grades of the sixteen that were made after the first round was read, all by what it had shown. Given within two minutes and without notes: they say that this way is liked, not which is better. */
export const SECOND_ROUND: readonly Taste[] = [
  owner('r01', 'tub', 'one-tile', 'clay star and cross, cream grout', 8, ''),
  owner('r02', 'shower', 'one-tile', 'rose glaze in herringbone, brass', 8, ''),
  owner('r03', 'fireplace', 'one-tile', 'caramel star and cross, cream grout', 8, ''),
  owner('r04', 'tub', 'one-tile', 'white star and cross, clay grout, white niche', 8, ''),
  owner('r05', 'powder room', 'one-tile', 'navy fish scale, brass', 8, ''),
  owner('r06', 'shower', 'gradient', 'navy to cream in 1 in mosaic', 8, ''),
  owner('r07', 'entry', 'one-tile', 'terracotta herringbone in a frame', 8, ''),
  owner('r08', 'shower', 'one-tile', 'teal herringbone, brass', 8, ''),
  owner('r09', 'shower', 'gradient', 'dusk blue to white in small mosaic', 8, ''),
  owner('r10', 'shower', 'one-tile', 'dark petrol herringbone, brass', 8, ''),
  owner('r11', 'tub', 'one-tile', 'green fish scale, one glaze', 8, ''),
  owner('r12', 'shower', 'gradient', 'matte caramel tile with one pale beam', 8, ''),
  owner('r13', 'kitchen', 'one-tile', 'dusty blue square handmade look, oak hood', 8, ''),
  owner('r14', 'shower', 'gradient', 'green to white, a bench, the niche in the tile of the wall', 8, ''),
  owner('r15', 'tub', 'one-tile', 'green flutes with one gold line', 7, ''),
  owner('r16', 'kitchen', 'one-tile', 'small green pickets, white oak', 8, ''),
];
/** The owner's grades of thirty quick first designs, laid by rules in one step for five wishes, six for each. Without notes to a single one; of all together: "more or less basic design that use one type of tile on the walls". */
export const QUICK_ROUND: readonly Taste[] = [
  owner('q01', 'shower', 'one-tile', 'small squares in deep green', 7, ''),
  owner('q02', 'shower', 'one-tile', 'fish scale in green', 7, ''),
  owner('q03', 'shower', 'gradient', 'deep green growing up into warm white', 8, ''),
  owner('q04', 'shower', 'one-tile', 'deep green below, warm white above', 6, ''),
  owner('q05', 'shower', 'one-tile', 'ribs in deep green', 6, ''),
  owner('q06', 'shower', 'one-tile', 'deep green herringbone', 7, ''),
  owner('q07', 'tub', 'one-tile', 'small squares in warm white', 7, ''),
  owner('q08', 'tub', 'one-tile', 'white star and cross', 8, ''),
  owner('q09', 'tub', 'one-tile', 'sand on the back wall, warm white beside it', 7, ''),
  owner('q10', 'tub', 'one-tile', 'handmade glaze in sand', 7, ''),
  owner('q11', 'tub', 'one-tile', 'one ribbed wall in sand', 6, ''),
  owner('q12', 'tub', 'one-tile', 'cream herringbone', 8, ''),
  owner('q13', 'shower', 'one-tile', 'small squares in warm white', 7, ''),
  owner('q14', 'shower', 'one-tile', 'pickets in deep blue', 8, ''),
  owner('q15', 'shower', 'one-tile', 'deep blue on the back wall, warm white beside it', 8, ''),
  owner('q16', 'shower', 'one-tile', 'blue below, warm white above', 6, ''),
  owner('q17', 'shower', 'one-tile', 'ribs in deep blue', 6, ''),
  owner('q18', 'shower', 'one-tile', 'deep blue herringbone', 7, ''),
  owner('q19', 'kitchen', 'one-tile', 'small squares in pale green', 5, ''),
  owner('q20', 'kitchen', 'one-tile', 'fish scale in green', 6, ''),
  owner('q21', 'kitchen', 'one-tile', 'slim bricks in green', 6, ''),
  owner('q22', 'kitchen', 'one-tile', 'handmade glaze in green', 6, ''),
  owner('q23', 'kitchen', 'one-tile', 'ribs in deep green', 6, ''),
  owner('q24', 'kitchen', 'one-tile', 'deep green herringbone', 6, ''),
  owner('q25', 'entry', 'one-tile', 'star and cross', 5, ''),
  owner('q26', 'entry', 'one-tile', 'hexagons with a flower', 6, ''),
  owner('q27', 'entry', 'one-tile', 'small checks, on the diagonal', 6, ''),
  owner('q28', 'entry', 'one-tile', 'a checkered floor', 5, ''),
  owner('q29', 'entry', 'one-tile', 'small hexagons, as in old houses', 7, ''),
  owner('q30', 'entry', 'one-tile', 'large hexagons', 6, ''),
];
export const OWNER_TASTE: readonly Taste[] = [...FIRST_ROUND, ...SECOND_ROUND, ...QUICK_ROUND];

/** How the design of a job works, from its recipes; one tile without a recipe is the tile itself. */
export function kindOf(job: Pick<Job, 'composed'>): TasteKind {
  const paint = (job.composed ?? []).flatMap(r => r.paint);
  return paint.some(p => p.tone && p.tiles.length > 2) ? 'gradient' : paint.some(p => p.where && !/^\s*lean\b/.test(p.where)) ? 'figure' : 'one-tile';
}
const PLACES: [RegExp, string][] = [[/tub/, 'tub'], [/shower/, 'shower'], [/powder/, 'powder room'], [/kitchen|backsplash|splash/, 'kitchen'], [/fire|hearth|mantel/, 'fireplace'], [/entry|entrance|foyer|hall/, 'entry'], [/patio|pool|terrace|outdoor/, 'patio'], [/bar\b/, 'bar'], [/shop|store|cafe|restaurant/, 'shop floor'], [/bath/, 'tub']];
type Said = NonNullable<NonNullable<Job['choices']>[number]['said']>;
/** The kind of place in what somebody says of it; empty when none is named. */
export const placeIn = (words: string): string => PLACES.find(([r]) => r.test(words.toLowerCase()))?.[1] ?? '';
/** What a design is made of, in a line; empty when nothing is laid. */
export function lookOf(job: Job): string {
  const areas = new Map<string, number>(); let pattern = '';
  for (const l of job.layers) if (l.type === 'field') { areas.set(l.material, (areas.get(l.material) ?? 0) + (job.surfaces.some(x => x.id === l.surface) ? 1 : 0)); pattern ||= patternWords(l.pattern); }
  const names = [...areas].sort((a, b) => b[1] - a[1]).slice(0, 3).flatMap(([id]) => job.materials.find(m => m.id === id)?.name ?? []); return names.length ? `${names.join(', ')}${pattern ? `, ${pattern}` : ''}` : '';
}
/** What is different in a design from the one it was made from, in a line a person can read; empty when nothing one sees is. */
function changedIn(from: Job, to: Job): string {
  const seen = (j: Job) => new Map(traits(j).filter(t => t.what !== 'Behind the tile').map(t => [t.what, t.is])), [a, b] = [seen(from), seen(to)];
  return [...new Set([...a.keys(), ...b.keys()])].filter(k => a.get(k) !== b.get(k)).map(k => `${k.toLowerCase()} from ${a.get(k) ?? 'none'} to ${b.get(k) ?? 'none'}`).slice(0, 4).join('; ');
}
/** What the client of a job said of its designs: the one they approved, and each they loved, may take or refused. Empty when nothing was said. The name of the client stays out, and a design without an answer is left out: that is not a no. */
export function tastesOf(job: Job): Taste[] {
  const approved = job.approvals.some(a => a.role === 'client'), place = placeIn(`${job.name} ${job.surfaces.map(s => s.name).join(' ')}`); if (!approved && ![...job.choices ?? [], ...job.gone ?? [], job.left].some(c => c?.said)) return [];
  const all = designs(job), noted = (s: Said | undefined) => [s?.about.length ? `about its ${s.about.join(', ')}` : '', withoutContact(s?.note ?? '').replace(/\s+/g, ' ').slice(0, 200)].filter(Boolean).join(': ');
  const before = (d: Design): Taste['step'] => { const c = job.choices?.find(c => c.id === d.id), from = all.find(x => x.id === c?.from), was = job.choices?.find(x => x.id === c?.from)?.said?.answer, changed = from && was ? changedIn(from.job, d.job) : ''; return was && changed ? { was, changed } : undefined; };
  return [...all.flatMap((d): Taste[] => {
    const said = (job.choices?.find(c => c.id === d.id) ?? job.left)?.said, answer = approved && d.open ? 'approved' : said?.answer, look = lookOf(d.job); if (!answer || !look) return [];
    const step = before(d); return [{ id: d.id ? `${job.id}/${d.id}` : job.id, who: 'client', place, kind: kindOf(d.job), look, grade: null, note: noted(said), answer, ...step ? { step } : {} }];
  }),
  // A design that was taken away was answered all the same.
  ...(job.gone ?? []).flatMap((g): Taste[] => g.said && g.look ? [{ id: `${job.id}/${g.id}`, who: 'client', place, kind: g.kind in TASTE_KINDS ? g.kind as TasteKind : 'one-tile', look: g.look, grade: null, note: noted(g.said), answer: g.said.answer }] : [])];
}
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?\d{1,2}[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g;
/** An address or a number to reach somebody by does not belong in what a customer wished. */
export const withoutContact = (s: string): string => s.replace(CONTACT, '[contact left out]').trim();

// ---- What the user lets it learn from ----
/** `forgotten`: ids of jobs that are left out. */
export type Learning = { on: boolean; forgotten: string[] };
export const ALL_LEARNING: Learning = { on: true, forgotten: [] };
export function readLearning(text: string): Learning {
  let d: Partial<Learning> & { kind?: unknown }; try { d = JSON.parse(text); } catch { throw new FormatError('This file does not say what is learned from: it is not valid JSON.'); }
  if (d?.kind !== 'tile-learning' || typeof d.on !== 'boolean' || !Array.isArray(d.forgotten)) throw new FormatError('This file does not say what is learned from.');
  return { on: d.on, forgotten: [...new Set(d.forgotten.filter(x => typeof x === 'string'))] };
}
export const writeLearning = ({ on, forgotten }: Learning): string => JSON.stringify({ kind: 'tile-learning', on, forgotten }, null, 2) + '\n';
/** Whether the text of a job can hold an answer at all: most do not, and need not be read. */
export const mayTell = (text: string): boolean => /"approvals":\s*\[\s*\{|"said":\s*\{/.test(text);

const SAME = [['petrol', 'teal', 'blue-green', 'turquoise'], ['white', 'cream', 'ivory', 'pale'], ['clay', 'terracotta', 'caramel', 'ochre', 'orange', 'rust', 'honey'], ['blue', 'navy'], ['gold', 'brass', 'bronze'], ['green', 'sage', 'olive', 'emerald'], ['black', 'dark']];
const words = (s: string) => { const own = new Set(s.toLowerCase().match(/[a-z][a-z-]+/g) ?? []); for (const group of SAME) if (group.some(w => own.has(w))) own.add(`~${group[0]}`); return own; };
const DULL = new Set(['tile', 'the', 'and', 'with', 'one', 'for', 'that', 'on', 'in', 'to', 'by', 'of', 'shower', 'tub', 'kitchen', 'wall', 'floor', 'want', 'like', 'something', 'room', 'we', 'our', 'it', 'is', 'not', 'very']);
/** Only for the order of cases that are equally near: an answer is not a grade. */
const liked = (t: Taste) => t.grade ?? { approved: 9, love: 8.5, maybe: 5.5, no: 2 }[t.answer!];
/** The cases nearest to a place and a wish in words, nearest first; of equals the one that was liked better, then the client's own. */
export function nearestTaste(all: readonly Taste[], place: string, wish: string, most = 5): Taste[] {
  const at = placeIn(place) || placeIn(wish), asked = words(wish);
  return all.map(t => ({ t, n: (at && t.place === at ? 2 : 0) + [...words(`${t.look} ${t.note}`)].filter(w => asked.has(w) && !DULL.has(w)).length * 1.5 })).filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || liked(b.t) - liked(a.t)).slice(0, most).map(x => x.t);
}
/** What a new design of this kind would get, by the cases that have a grade: the mean of its kind, drawn a little to the mean of all while there are few. */
export function likelyGrade(all: readonly Taste[], kind: TasteKind): number | null {
  const graded = all.filter(t => t.grade !== null), own = graded.filter(t => t.kind === kind), sum = (l: Taste[]) => l.reduce((n, t) => n + t.grade!, 0);
  return graded.length ? (sum(own) + 2 * sum(graded) / graded.length) / (own.length + 2) : null;
}
const ORDER: Answer[] = ['no', 'maybe', 'love', 'approved'];
/** What was changed between two designs that were both answered, those that did better first. Said as it happened: that a change came before a better answer does not prove that it was the reason. */
function stepsIn(all: readonly Taste[], place: string, most = 4): string[] {
  const at = placeIn(place), by = (t: Taste) => ORDER.indexOf(t.answer!) - ORDER.indexOf(t.step!.was);
  return all.filter(t => t.step && t.answer).sort((a, b) => Number(b.place === at) - Number(a.place === at) || by(b) - by(a)).slice(0, most)
    .map(t => `- ${t.place || 'another place'}, ${t.step!.was === 'no' ? 'refused' : t.step!.was} before, ${{ approved: 'approved', love: 'love', maybe: 'maybe', no: 'refused' }[t.answer!]} after: ${t.step!.changed}.`);
}
const SAID = { approved: 'approved by a client', love: 'loved by a client', maybe: 'a client said maybe', no: 'refused by a client' } as const;
/** For the AI, before it designs. It says how little stands behind it. */
export function tasteWords(all: readonly Taste[], place: string, wish: string): string {
  const near = nearestTaste(all, place, wish, 6), graded = all.filter(t => t.grade !== null), told = all.filter(t => t.answer), customers = new Set(told.map(t => t.id.split('/')[0])).size, each = Object.keys(TASTE_KINDS) as TasteKind[];
  const kinds = each.map(k => ({ k, own: graded.filter(t => t.kind === k) })).filter(x => x.own.length).map(({ k, own }) => `${TASTE_KINDS[k]} ${(own.reduce((n, t) => n + t.grade!, 0) / own.length).toFixed(1)} (${own.length})`);
  const heard = each.flatMap(k => { const own = told.filter(t => t.kind === k), n = (a: Taste['answer']) => own.filter(t => t.answer === a).length, parts = [[n('approved'), 'approved'], [n('love'), 'loved'], [n('maybe'), 'maybe'], [n('no'), 'refused']].filter(([x]) => x).map(([x, w]) => `${x} ${w}`); return parts.length ? [`${TASTE_KINDS[k]}: ${parts.join(', ')}`] : []; });
  const steps = stepsIn(all, place || wish);
  return [`WHAT PEOPLE SAID BEFORE: ${plural(graded.length, 'design')} graded 1 to 10 by one tile seller${told.length ? `, ${plural(told.length, 'design')} answered by ${plural(customers, 'customer')} of this folder` : ''}. Hints, no laws: few cases, one person’s taste is not everybody’s, and the client’s own words come first.`,
    ...graded.length ? [`Mean grade by kind: ${kinds.join('; ')}.`] : [], ...heard.length ? [`Customers: ${heard.join('; ')}.`] : [],
    ...all.some(t => t.id === 'r01') ? ['Sixteen of them were made after the first 24 were graded, by what those had shown (familiar patterns, one family of color, gradients in many small steps, the niche in the tile of the wall): all got 8 but one 7. That is a safe start. It does not say what makes a 9, so do not lay the same few again for every client.'] : [],
    ...all.some(t => t.id === 'q01') ? ['Thirty more were quick first designs, laid by rules in one step: 5 to 8, mean 6.5, and in words “more or less basic design that use one type of tile on the walls”. 8 went to a fade in small tile, white star and cross round a tub, cream herringbone, blue pickets and one deep blue back wall; ribs and color below with white above got 6 each time, the kitchens and entry floors 5 to 7. They are a start to work from, not a finished design.'] : [],
    ...near.length ? ['Nearest to this wish:', ...near.map(t => `- ${t.answer ? SAID[t.answer] : `${t.grade} of 10`}, ${t.place || 'another place'}: ${t.look}.${t.note ? ` “${t.note}”` : ''}`)] : ['Nothing before is near this wish.'],
    ...steps.length ? ['What was changed from one round to the next, and what was said then (one case each, no proof that this was the reason):', ...steps] : []].join('\n');
}
