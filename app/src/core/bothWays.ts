// Cut from stone or printed on tile, side by side: what each takes, costs and stands. Only what the job knows; the rest is said to be not known.
import { choicesFor, placeOfAll, placeWords } from './decorPlace.ts';
import { newPlan, planDays } from './days.ts';
import { makingOf } from './making.ts';
import type { Job, Print } from './job.ts';
import { layoutSurface } from './layout.ts';
import { cutAgain, printInstead, type PrintAsk } from './printed.ts';
import { decorated, layersOf } from './prints.ts';
import { sumOf, jobTakeoff } from './takeoff.ts';
import { plural } from './words.ts';

export type BothWays = { rows: { what: string; cut: string; printed: string }[] };
const money = (job: Job): string => { const all = jobTakeoff(job), s = sumOf(all); return s.amount === null ? 'No prices yet' : `${job.currency}${s.amount.toFixed(2)}${all.unpriced ? `, without ${plural(all.unpriced, 'item')} that ${all.unpriced === 1 ? 'has' : 'have'} no price` : ''}`; };
const time = (job: Job): string => { const p = planDays(job, job.plan ?? newPlan()), open = p.steps.filter(s => s.hours === null).length; return open ? 'Not known: your hours are not in the work plan' : plural(p.days.length, 'day'); };

/** `id` is a cut design, or a print that stands for one. */
export function bothWays(job: Job, id: string, ask?: PrintAsk): BothWays {
  const there = job.prints?.find(p => p.id === id), cut = there ? cutAgain(job, id) : job, made = there ? { job, print: id } : printInstead(job, id, ask), print = made.job.prints!.find(p => p.id === made.print)! as Print, from = made.job.artworks!.find(a => a.id === print.art)!.from!;
  const own = layoutSurface(cut, from.layer.surface).layers.find(l => l.layer.id === from.layer.id)?.pieces ?? [], weak = own.filter(p => p.weak).length, tiles = layersOf(made.job, print).flatMap(l => decorated(made.job, print, l)), sawn = tiles.filter(t => t.piece.cut).length;
  const ways = choicesFor(made.job, print), named = (ok: string) => ways.filter(w => w.verdict.ok === ok).map(w => w.method.name.charAt(0).toLowerCase() + w.method.name.slice(1).replace(/^v print/, 'V print')), yes = named('yes'), care = named('care').length;
  const m = makingOf(made.job, print), cash = m.cost === null ? 'The painting, printing or firing is not in it' : `Making the tiles comes to ${job.currency}${m.cost.toFixed(2)} more${m.kiln ? ', without the firings' : ''}`, w = planDays(made.job, made.job.plan ?? newPlan()).workshop.find(w => w.making.p.id === print.id), before = !w || w.begin === null ? 'The time to make the tiles is not in it' : `The tiles are begun ${plural(w.ready - w.begin, 'day')} before their wall is tiled`;
  return { rows: [
    { what: 'To set', cut: `${plural(own.length, 'piece')} of stone${weak ? `, ${weak} of them weak` : ''}`, printed: `${plural(tiles.length, 'tile')}${sawn ? `, ${sawn} of them cut` : ''}` },
    { what: 'Look', cut: 'Real stone, every joint a real one', printed: 'A picture of the stone, its joints printed, under the grid of the tile' },
    { what: 'Material for the whole job', cut: money(cut), printed: `${money(made.job)}. ${cash}` },
    { what: 'Time for the whole job', cut: time(cut), printed: `${time(made.job)}. ${before}` },
    { what: `Here (${placeWords(placeOfAll(made.job, print))})`, cut: 'As far as its stones are suited: see the checks', printed: yes.length ? `Suits it: ${yes.join('; ')}${care ? `. With care: ${care} more` : ''}` : care ? `Only with care: ${named('care').join('; ')}` : 'No way of making it is known to suit this place' },
  ] };
}
