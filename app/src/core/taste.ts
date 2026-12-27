// What people said of designs before, so that the next ones begin there: the grades the owner gave in December 2026, and the jobs of this folder that a client approved.
// It is read by the AI before it designs (design_guide). It holds no names of clients, and nothing here is guessed: a design that nobody spoke about is not in it.
import type { Job } from './job.ts';
import { patternWords, plural } from './words.ts';

/** How a design works. The four a person can tell apart at a glance; found from the recipe of a job by `kindOf`. */
export const TASTE_KINDS = { gradient: 'one color that changes over the wall', 'one-tile': 'the tile itself: its shape, laying, grout and color', figure: 'a figure or picture drawn in tile', check: 'a check or plaid' } as const;
export type TasteKind = keyof typeof TASTE_KINDS;
/** `grade`: 1 to 10, where somebody gave one. An approved job has none: the client took it, which says yes and not how much. */
export type Taste = { id: string; who: 'owner' | 'client'; place: string; kind: TasteKind; look: string; grade: number | null; note: string };

const owner = (id: string, place: string, kind: TasteKind, look: string, grade: number, note: string): Taste => ({ id, who: 'owner', place, kind, look, grade, note });
/** The owner's grades of 2026-12-27, their notes shortened. The kinds were named after the grades were known. */
export const OWNER_TASTE: readonly Taste[] = [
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

/** How the design of a job works, from its recipes; one tile without a recipe is the tile itself. */
export function kindOf(job: Pick<Job, 'composed'>): TasteKind {
  const paint = (job.composed ?? []).flatMap(r => r.paint);
  return paint.some(p => p.tone && p.tiles.length > 2) ? 'gradient' : paint.some(p => p.where && !/^\s*lean\b/.test(p.where)) ? 'figure' : 'one-tile';
}
const PLACES: [RegExp, string][] = [[/tub/, 'tub'], [/shower/, 'shower'], [/powder/, 'powder room'], [/kitchen|backsplash|splash/, 'kitchen'], [/fire|hearth|mantel/, 'fireplace'], [/entry|entrance|foyer|hall/, 'entry'], [/patio|pool|terrace|outdoor/, 'patio'], [/bar\b/, 'bar'], [/shop|store|cafe|restaurant/, 'shop floor'], [/bath/, 'tub']];
/** The kind of place in what somebody says of it; empty when none is named. */
export const placeIn = (words: string): string => PLACES.find(([r]) => r.test(words.toLowerCase()))?.[1] ?? '';
/** A job that a client approved, as one that was liked. Null when no client did. The name of the client stays out. */
export function tasteOf(job: Job): Taste | null {
  if (!job.approvals.some(a => a.role === 'client')) return null;
  const areas = new Map<string, number>(); let pattern = '';
  for (const l of job.layers) if (l.type === 'field') { const s = job.surfaces.find(x => x.id === l.surface); areas.set(l.material, (areas.get(l.material) ?? 0) + (s ? 1 : 0)); pattern ||= patternWords(l.pattern); }
  const names = [...areas].sort((a, b) => b[1] - a[1]).slice(0, 3).flatMap(([id]) => job.materials.find(m => m.id === id)?.name ?? []); if (!names.length) return null;
  return { id: job.id, who: 'client', place: placeIn(`${job.name} ${job.surfaces.map(s => s.name).join(' ')}`), kind: kindOf(job), look: `${names.join(', ')}${pattern ? `, ${pattern}` : ''}`, grade: null, note: '' };
}

const SAME = [['petrol', 'teal', 'blue-green', 'turquoise'], ['white', 'cream', 'ivory', 'pale'], ['clay', 'terracotta', 'caramel', 'ochre', 'orange', 'rust', 'honey'], ['blue', 'navy'], ['gold', 'brass', 'bronze'], ['green', 'sage', 'olive', 'emerald'], ['black', 'dark']];
const words = (s: string) => { const own = new Set(s.toLowerCase().match(/[a-z][a-z-]+/g) ?? []); for (const group of SAME) if (group.some(w => own.has(w))) own.add(`~${group[0]}`); return own; };
const DULL = new Set(['tile', 'the', 'and', 'with', 'one', 'for', 'that', 'on', 'in', 'to', 'by', 'of', 'shower', 'tub', 'kitchen', 'wall', 'floor', 'want', 'like', 'something', 'room', 'we', 'our', 'it', 'is', 'not', 'very']);
/** The cases nearest to a place and a wish in words, nearest first; of equals the one that was liked better, then the client's own. */
export function nearestTaste(all: readonly Taste[], place: string, wish: string, most = 5): Taste[] {
  const at = placeIn(place) || placeIn(wish), asked = words(wish);
  return all.map(t => ({ t, n: (at && t.place === at ? 2 : 0) + [...words(`${t.look} ${t.note}`)].filter(w => asked.has(w) && !DULL.has(w)).length * 1.5 })).filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || (b.t.grade ?? 8) - (a.t.grade ?? 8)).slice(0, most).map(x => x.t);
}
/** What a new design of this kind would get, by the cases that have a grade: the mean of its kind, drawn a little to the mean of all while there are few. */
export function likelyGrade(all: readonly Taste[], kind: TasteKind): number | null {
  const graded = all.filter(t => t.grade !== null), own = graded.filter(t => t.kind === kind), sum = (l: Taste[]) => l.reduce((n, t) => n + t.grade!, 0);
  return graded.length ? (sum(own) + 2 * sum(graded) / graded.length) / (own.length + 2) : null;
}
/** For the AI, before it designs. It says how little stands behind it. */
export function tasteWords(all: readonly Taste[], place: string, wish: string): string {
  const near = nearestTaste(all, place, wish), graded = all.filter(t => t.grade !== null), yes = all.length - graded.length;
  const kinds = (Object.keys(TASTE_KINDS) as TasteKind[]).map(k => ({ k, own: graded.filter(t => t.kind === k) })).filter(x => x.own.length).map(({ k, own }) => `${TASTE_KINDS[k]} ${(own.reduce((n, t) => n + t.grade!, 0) / own.length).toFixed(1)} (${own.length})`);
  return [`WHAT PEOPLE SAID BEFORE: ${plural(graded.length, 'design')} graded 1 to 10 by one tile seller${yes ? `, ${plural(yes, 'job')} of this folder approved by clients` : ''}. Hints, no laws: few cases, and the client’s own words come first.`,
    `Mean grade by kind: ${kinds.join('; ')}.`,
    ...near.length ? ['Nearest to this wish:', ...near.map(t => `- ${t.who === 'client' ? 'approved by a client' : `${t.grade} of 10`}, ${t.place || 'another place'}: ${t.look}.${t.note ? ` “${t.note}”` : ''}`)] : ['Nothing before is near this wish.']].join('\n');
}
