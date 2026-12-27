// What the view for watching the AI (Watch.tsx) makes of the steps: when a design counts as finished, which steps tell its story in two minutes, and the idea in one sentence.
// Without a browser and without the server, which shares the first two with it (server/steps.ts).
import type { Step } from '../../server/steps.ts';
import type { Material } from '../core/job.ts';

/** Series and color of a real product, as one hears them in a shop. Its catalog name says series, finish, shape, color and size, mostly in this order; a color begins with a capital letter, and is no size, sheet or finish. */
export function shopName(m: Material): { series: string; color: string | null } {
  const [series, ...rest] = m.name.split(', '); return { series, color: m.product && rest.length > 1 ? rest.findLast(p => /^\p{Lu}/u.test(p) && !/\d|mosaic|^(Glossy|Matte|Polished|Honed|Satin)$/.test(p)) ?? null : null };
}

/** What the AI is told to be busy with while it writes the papers: the last thing before it hands a design over. */
export const FINISHING = 'Putting the design on paper';

const ASKED = 'You asked for: ';
/** What somebody asked for goes in front of the reason, on a line of its own, so that one sentence carries both. */
export const saidWhy = (words: string, asked?: string) => asked ? `${ASKED}${asked}\n${words}` : words;
/** The wish and the reason apart. Only what was handed over as a wish is one: nothing is guessed from the sentence. */
export function heardWhy(said: string): { why: string; asked?: string } {
  const cut = said.indexOf('\n'); return said.startsWith(ASKED) && cut > ASKED.length ? { asked: said.slice(ASKED.length, cut).trim(), why: said.slice(cut + 1).trim() } : { why: said };
}

/** So long after its last sign (ms) a design is shown as finished: when the AI has handed it over, and when it has just gone quiet. An AI that thinks can be silent for a minute or two. */
export const HANDED = 8_000, SILENT = 150_000;
/** `done`: the AI showed the job to the user, or wrote its papers, and nothing came after. `quiet`: nothing was heard for long, which is all one can say. `approved`: the client has just said yes to the design as it stands. */
export type End = 'done' | 'quiet' | 'film' | 'approved';
export function endOf({ handed, busy, since, laid }: { handed: boolean; /** A tool is at work now. */ busy: boolean; /** Milliseconds since the last sign of the AI. */ since: number; /** There is tile to look at. */ laid: boolean }): End | null {
  return !laid || busy ? null : handed && since >= HANDED ? 'done' : since >= SILENT ? 'quiet' : null;
}

/** So many steps are a film of about two minutes. A design with no more is shown step by step. */
export const FEW = 6, MOST = 8;
const last = (of: Step[], is: (s: Step) => boolean) => of.findLast(is);
/** The steps in which something was decided, in their order, FEW to MOST of them; `steps` are those that can still be shown. What matters most comes first in the list below; one step can be several of these. */
export function decisions(steps: Step[]): Step[] {
  if (steps.length <= MOST) return steps;
  const laid = steps.filter(s => /^Laid /.test(s.words)), first = laid.find(s => /wall/.test(s.words)) ?? laid[0], composed = steps.filter(s => /^(Composed|Reworked) /.test(s.words)), widest = Math.max(0, ...composed.map(s => s.surfaces.length));
  const wanted: (Step | undefined)[] = [
    /* how it ended */ steps.at(-1),
    /* the wish that changed it last */ last(steps, s => !!s.asked),
    /* the idea */ steps.find(s => !!s.why),
    /* the tile */ first,
    /* the wall composed, as it was at last */ last(composed, s => s.surfaces.length === widest),
    /* a design set aside, or tile taken off again */ steps.find(s => /^Set this design aside/.test(s.words)) ?? steps.find(s => /^(Took the tile off|Brought back the tile)/.test(s.words)),
    /* the design turned to at last */ last(steps, s => s.tool === 'choices' && /^(Turned to|Chose) /.test(s.words)),
    /* the floor */ last(laid, s => s !== first && /floor/.test(s.words)),
    /* the metal */ last(steps, s => /^(Chose the fittings|Changed the metal)/.test(s.words)),
    /* a picture or border */ steps.find(s => /^Laid a (picture|mosaic picture|border)/.test(s.words)),
    /* the empty room */ steps.find(s => /^(Drew the space|Started with)/.test(s.words)),
  ];
  const picked = new Set<Step>(); for (const s of wanted) if (s && picked.size < MOST) picked.add(s);
  // Too few: those with a reason, then those that changed most, the newest first. Going back and forth between designs is told already, and no sentence twice, as long as there are others.
  const rest = [...steps.filter(s => s.why), ...steps.filter(s => s.surfaces.length).reverse().sort((a, b) => b.surfaces.length - a.surfaces.length)], said = () => new Set([...picked].map(s => s.words));
  for (const s of rest) if (picked.size < FEW && s.tool !== 'choices' && !said().has(s.words)) picked.add(s);
  for (const s of rest) if (picked.size < FEW) picked.add(s);
  return steps.filter(s => picked.has(s));
}
/** How long a decision stays before the eyes once its tile has landed (ms): long enough to read it aloud. */
export const holdOf = (s: Pick<Step, 'words' | 'why' | 'asked'>) => Math.min(13_000, 5000 + 55 * (s.words.length + (s.why?.length ?? 0) + (s.asked?.length ?? 0)));

/** The idea of the design that is open, in a sentence the AI said itself; null when none surely belongs to it. */
export function ideaOf(steps: Step[], { note, first }: { /** What the contractor lets the client read about this design. */ note: string; /** It is the design the job began with. */ first: boolean }): string | null {
  if (note.trim()) return note.trim();
  // Reasons after the last change of design are about the open one, those before the first change about the one it began with.
  const turns = steps.flatMap((s, i) => s.tool === 'choices' ? [i] : []), why = (of: Step[]) => of.find(s => s.why && !s.asked)?.why ?? null;
  return !turns.length ? why(steps) : (first ? why(steps.slice(0, turns[0])) : null) ?? why(steps.slice(turns.at(-1)!));
}
/** What was asked for on the way, each once. */
export const asksOf = (steps: Step[]) => [...new Set(steps.flatMap(s => s.asked ? [s.asked] : []))];
