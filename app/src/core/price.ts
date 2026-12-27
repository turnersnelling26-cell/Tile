// What a job costs the client: materials from the buying list, labor by what is counted in the drawing at the contractor's own rates, other lines, and tax.
// The app knows no rates. A rate that was not entered is said to be missing, never guessed.
import { inGroups, keptDry, workGroups } from './amounts.ts';
import { ownLines } from './choices.ts';
import { area } from './geometry.ts';
import { glassUnpriced } from './glassOrder.ts';
import { heatPlans } from './heat.ts';
import { makingStale } from './making.ts';
import { poured } from './prep.ts';
import { doubled, tearoutOf } from './tearout.ts';
import { newId, newOffer, WORK_UNITS, type Job, type Labor, type Offer, type Surface, type Task, TASKS, type WorkOf, type WorkPlan } from './job.ts';
import { layoutSurface } from './layout.ts';
import { sidesOf, edgeAt, endRuns, freeEnds, lengthOf } from './sides.ts';
import type { RoughCosts } from './rough.ts';
import { crossed, isCeiling, tileable } from './surface.ts';
import { handWork, jobTakeoff } from './takeoff.ts';
import { SQFT_MM2 } from './units.ts';
import { bool, FormatError, list, nullable, num, obj, oneOf, pair, str } from './schema.ts';

/** What the drawing can count, in the words of the trade. */
export const WORK_WORDS: Record<WorkOf, string> = { floors: 'Floor tile', 'wet-floors': 'Shower and wet floor tile', walls: 'Wall tile', ceilings: 'Ceiling tile', tops: 'Benches, curbs, counters and sills', boards: 'Backer board', waterproofing: 'Waterproofed area', mats: 'Mat under floor tile', heat: 'Warmed floor', leveling: 'Floor leveled', 'old-walls': 'Old walls taken out', 'old-floors': 'Old floors taken out', 'old-things': 'Old fixtures taken out', debris: 'Bags of debris', trim: 'Trim along edges', niches: 'Niches', holes: 'Holes for pipes and outlets', typed: 'A number you type' };
export const PER_WORDS: Record<Labor['per'], string> = { sqft: 'sq ft', m2: 'm²', ft: 'ft', m: 'm', piece: 'piece', hour: 'hour', day: 'day', job: 'job' };
/** The unit that work is first counted in. */
export const usualUnit = (of: WorkOf, units: Job['units']): Labor['per'] => WORK_UNITS[of].length === 1 ? WORK_UNITS[of][0] : of === 'typed' ? 'hour' : WORK_UNITS[of][units === 'in' ? 0 : 1];

/** Which work the tile on a surface is. In the work plan a ceiling goes with the walls; the price charges it by itself. */
export const tileWork = (s: Surface): 'floors' | 'wet-floors' | 'walls' | 'tops' => Math.abs(s.place.tiltDeg) < 45 ? s.type !== 'floor' ? 'tops' : s.wet ? 'wet-floors' : 'floors' : 'walls';
/** How much of each kind of work the drawing holds, in mm², mm or pieces. `walls` holds the ceilings too, for the work plan; `amountOfWork` takes them off. Surfaces that cannot be laid out are left out; the buying list names them. */
export function workIn(job: Job): Record<Exclude<WorkOf, 'typed'>, number> {
  const old = tearoutOf(job), sum = { floors: 0, 'wet-floors': 0, walls: 0, ceilings: 0, tops: 0, boards: 0, waterproofing: 0, mats: 0, heat: heatPlans(job).reduce((t, p) => t + p.warm, 0), leveling: poured(job), 'old-walls': old?.walls ?? 0, 'old-floors': old?.floors ?? 0, 'old-things': old ? [...old.out, ...old.kept].reduce((n, x) => n + x.count, 0) : 0, debris: old?.bags ?? 0, trim: 0, niches: 0, holes: 0 };
  const ready = keptDry(job), boards = job.parts.filter(p => p.counts?.by === 'boards'), work = boards.length ? workGroups(job) : null;
  for (const s of new Set(boards.flatMap(p => inGroups(work!, p.counts!.on)))) sum.boards += area(tileable(s));
  for (const s of job.surfaces) {
    if (crossed(job, s)) continue;
    if (s.waterproofing || ready.has(s)) sum[!s.wet && tileWork(s) === 'floors' ? 'mats' : 'waterproofing'] += area(tileable(s)); // under a dry floor it is an uncoupling mat, laid far quicker than a shower is made tight
    if (!job.layers.some(l => l.surface === s.id)) continue;
    let tiled = 0;
    // Tile over a whole surface is charged by that surface, not a joint's width less all round.
    try { const { layers, net } = layoutSurface(job, s.id); tiled = layers.some(({ layer: l }) => l.type === 'field' && !l.region) ? net : layers.reduce((t, l) => t + area(l.grouted), 0); } catch { continue; }
    sum[tileWork(s)] += tiled; if (isCeiling(s)) sum.ceilings += tiled;
    sum.niches += s.openings.filter(o => o.type === 'niche').length;
    sum.holes += s.openings.filter(o => o.type === 'pipe' || o.type === 'outlet').length;
    // Trim is on edges that show; a band in an inside corner is not trim.
    for (const side of sidesOf(s)) { const e = edgeAt(side); if (e.strips.length && (e.free || typeof e.laps === 'number' || side.opening)) sum.trim += lengthOf(side); for (const d of e.doors ?? []) if (d.profile) sum.trim += d.width; }
    for (const l of job.layers) if (l.surface === s.id && l.type === 'field' && l.trim) sum.trim += endRuns(freeEnds(job, l)).reduce((a, b) => a + b, 0);
  }
  return sum;
}
const SIZE: Partial<Record<Labor['per'], number>> = { sqft: SQFT_MM2, m2: 1e6, ft: 304.8, m: 1000 };
/** How much work a line is for, in its own unit: to one decimal, so that the sum on paper can be done again by hand. */
export const amountOfWork = (l: Labor, work: ReturnType<typeof workIn>): number => l.of === 'typed' ? l.count : Math.round((l.of === 'walls' ? work.walls - work.ceilings : work[l.of]) / (SIZE[l.per] ?? 1) * 10) / 10;

export type PriceLine = { text: string; amount: number; /** How much of it there is. */ detail?: string };
export type Price = { lines: PriceLine[]; /** What the client can add, not in the total. */ options: PriceLine[]; /** The lines together. */ subtotal: number; tax: number; total: number; /** To pay when the work is agreed. */ deposit: number; /** What the materials cost, before anything is added. */ cost: number;
  /** Materials and labor that have no cost yet, so the total leaves them out. */ missing: string[]; /** Other reasons why materials are not all counted. */ gaps: string[] };

const cents = (n: number) => Math.round(n * 100) / 100, many = (n: number, per: Labor['per']) => `${n} ${PER_WORDS[per]}${n !== 1 && ['piece', 'hour', 'day', 'job'].includes(per) ? 's' : ''}`;
/** The price for the client. */
export function priceOf(job: Job, work = job.offer.labor.some(l => l.of !== 'typed') ? workIn(job) : null): Price {
  const { offer } = job, lines: PriceLine[] = [], options: PriceLine[] = [];
  let missing: string[] = [], gaps: string[] = [], cost = 0, taxed = 0;
  if (offer.materials) {
    const t = jobTakeoff(job), amount = cents(t.total * (1 + offer.markupPercent / 100));
    cost = t.total; taxed = amount;
    lines.push({ text: 'Materials', amount });
    missing = [...t.items.filter(i => i.cost === null).map(i => i.material.name), ...t.parts.filter(p => p.cost === null).map(p => p.part.name)];
    gaps = [...t.failed.map(f => `${f} could not be counted.`), ...t.gaps];
  }
  const twice = doubled(job); if (twice) gaps = [...gaps, `“${twice}” stands beside the counted lines for taking out the old. Leave one of them out, or the client pays twice.`];
  if (work && work.ceilings > 0 && offer.labor.some(l => l.of === 'walls') && !offer.labor.some(l => l.of === 'ceilings')) gaps = [...gaps, 'The tile of the ceiling has no line of its own, and the line for wall tile leaves it out.'];
  const hand = work && offer.labor.some(l => l.of !== 'typed') && !offer.labor.some(l => l.text === BY_HAND) ? handWork(job) : null; if (hand) gaps = [...gaps, `${hand.chips} chips of mosaic are set by hand, because its sheets come in one color. That work has no line of its own yet: “${BY_HAND}”.`];
  if (job.prints?.some(p => p.work)) gaps = [...gaps, ...makingStale(job)];
  if (glassUnpriced(job, [...offer.lines, ...ownLines(job)])) gaps = [...gaps, 'The glass made to measure is not in this price yet. Put in what the glass shop asks, or write under what is not included that the client orders the glass.'];
  for (const l of offer.labor) {
    const n = l.of === 'typed' ? l.count : amountOfWork(l, work!);
    if (l.rate === null) { missing.push(`${l.text} (no rate)`); continue; }
    (l.optional ? options : lines).push({ text: l.text, amount: cents(n * l.rate), detail: l.per === 'job' && n === 1 ? undefined : many(n, l.per) });
  }
  for (const l of [...offer.lines, ...ownLines(job)]) (l.optional ? options : lines).push({ text: l.text, amount: cents(l.amount) });
  const subtotal = cents(lines.reduce((s, l) => s + l.amount, 0)), all = offer.taxOn === 'everything', tax = cents((all ? subtotal : taxed) * offer.taxPercent / 100), total = cents(subtotal + tax);
  // An option is told with its tax, so that the client can add it to the total as it stands.
  return { lines, options: all && offer.taxPercent ? options.map(o => ({ ...o, amount: cents(o.amount * (1 + offer.taxPercent / 100)) })) : options, subtotal, tax, total, deposit: cents(total * offer.depositPercent / 100), cost, missing, gaps };
}

/** What a contractor charges and says on every job, kept for the next one. */
export type Usual = Pick<Offer, 'markupPercent' | 'taxPercent' | 'taxOn' | 'depositPercent' | 'validDays' | 'from' | 'excludes' | 'terms'> & { labor: Omit<Labor, 'id'>[]; /** How fast they work, for the work plan (days.ts); missing until it is kept. */ pace?: Pick<WorkPlan, 'weekends' | 'hours' | 'times'>; /** What an hour of one person has to bring in, for the look back at a job (result.ts). */ hour?: number; /** Days on which nobody works, and how many jobs can be worked on at once (calendar.ts). */ calendar?: { off: string[]; crews: number }; /** Where and how clients pay, for the first invoice of a job (bills.ts). */ payTo?: string; /** What tile and the rest cost by area, for a rough price on the phone (rough.ts). */ rough?: RoughCosts };
const usualShape = obj({ kind: oneOf('tile-usual'), markupPercent: num(-100, 1000), taxPercent: num(0, 100), taxOn: oneOf('materials', 'everything'), depositPercent: num(0, 100), validDays: num(0, 1000), from: str(), excludes: str(), terms: str(),
  labor: list(obj({ text: str(), of: oneOf(...Object.keys(WORK_UNITS) as WorkOf[]), count: num(0, 1e6), per: oneOf(...Object.keys(PER_WORDS) as Labor['per'][]), rate: nullable(num(0, 1e7)) })) },
  { pace: obj({ weekends: bool, hours: num(1, 16), times: list(obj({ task: oneOf(...TASKS as readonly Task[]), value: num(0, 1e10) })) }), hour: num(0, 1e5), calendar: obj({ off: list(str(/^\d{4}-\d\d-\d\d$/)), crews: num(1, 50) }), payTo: str(), rough: obj({ per: oneOf('sqft', 'm2'), tile: nullable(pair(num(0, 1e5))), wet: nullable(num(0, 1e5)), dry: nullable(num(0, 1e5)), least: nullable(num(0, 1e7)), room: num(0, 100) }) });
export const noUsual = (): Usual => { const { markupPercent, taxPercent, taxOn, depositPercent, validDays, from, excludes, terms } = newOffer(); return { markupPercent, taxPercent, taxOn, depositPercent, validDays, from, excludes, terms, labor: [] }; };
export function readUsual(text: string): Usual {
  let d: unknown;
  try { d = JSON.parse(text); } catch { throw new FormatError('Your usual rates cannot be read: this is not valid JSON.'); }
  const { kind: _, labor, ...rest } = usualShape(d, '');
  return { ...rest, labor: labor.map(l => ({ ...l, optional: false })) };
}
export const writeUsual = ({ labor, ...rest }: Usual): string => JSON.stringify({ kind: 'tile-usual', ...rest, labor: labor.map(({ optional: _, ...l }) => l) }, null, 2) + '\n';
const alike = (a: Omit<Labor, 'id'>, b: Omit<Labor, 'id'>) => a.of === b.of && a.text.trim().toLowerCase() === b.text.trim().toLowerCase();
/** The terms of a job as the usual ones, and its rates in the place of older ones for the same work. */
export const learn = (was: Usual, o: Offer): Usual => { const now = o.labor.filter(l => l.rate !== null).map(({ id: _, ...l }) => ({ ...l, optional: false })); return { ...noUsual(), ...Object.fromEntries((['markupPercent', 'taxPercent', 'taxOn', 'depositPercent', 'validDays', 'from', 'excludes', 'terms'] as const).map(k => [k, o[k]])), labor: [...was.labor.filter(l => !now.some(n => alike(l, n))), ...now], ...was.pace ? { pace: was.pace } : {}, ...was.hour ? { hour: was.hour } : {}, ...was.calendar ? { calendar: was.calendar } : {}, ...was.payTo ? { payTo: was.payTo } : {}, ...was.rough ? { rough: was.rough } : {} } as Usual; };

const TEAR_OUT = 'Tear out and haul away', DUMPSTER = 'Dumpster and dump fees', PUT_BACK = 'Put back what was set aside';
const WATER_TEST = 'Water test of the shower floor', ELECTRICIAN = 'Electrician for the floor warming';
/** Mosaic comes on sheets of one color. Changing its chips by hand takes far longer than hanging sheets, and nothing in the drawing tells how long. */
export const BY_HAND = 'Take mosaic off its sheets and set chips by hand';
/** Lines to start from: the work that is easily forgotten, then all that the drawing counts. */
const START: [WorkOf, string, Labor['per']?][] = [['typed', TEAR_OUT, 'job'], ['old-things', 'Take out old fixtures'], ['old-walls', 'Take out old walls'], ['old-floors', 'Take out old floors'], ['debris', 'Carry out and haul away debris'], ['typed', DUMPSTER, 'job'], ['typed', PUT_BACK, 'job'], ['typed', 'Prep walls and floor', 'hour'], ['leveling', 'Prime and pour self-leveler'], ['boards', 'Hang backer board'], ['waterproofing', 'Waterproofing'], ['mats', 'Lay mat under floor tile'], ['typed', WATER_TEST, 'job'], ['heat', 'Lay heating cable and test it'], ['typed', ELECTRICIAN, 'job'], ['wet-floors', 'Set shower floor tile'], ['floors', 'Set floor tile'], ['ceilings', 'Set ceiling tile'], ['walls', 'Set wall tile'], ['typed', BY_HAND, 'job'], ['tops', 'Tile benches, curbs and sills'], ['niches', 'Build and tile niches'], ['trim', 'Set trim'], ['holes', 'Holes for pipes and outlets'], ['typed', 'Protect and clean up', 'job']];
/** Labor for a job that has none yet, at the usual rates where there are any. Work that is on it already stays as it is. */
export function startLabor(job: Job, usual: Usual, work = workIn(job)): Labor[] {
  const out = [...job.offer.labor], add = (l: Omit<Labor, 'id'>) => out.push({ ...l, id: newId(l.text, out.map(x => x.id)) });
  const pan = workGroups(job).groups.has('pan'), old = tearoutOf(job), hand = handWork(job);
  for (const [of, text, per] of START) {
    if (text === WATER_TEST && !pan || text === ELECTRICIAN && !(work.heat > 0) || text === BY_HAND && !hand || text === TEAR_OUT && old || text === DUMPSTER && job.tearout?.haul !== 'dumpster' || text === PUT_BACK && !old?.kept.length) continue;
    if (of !== 'typed' && !(work[of] - (of === 'walls' ? work.ceilings : 0) > 0) || out.some(l => of === 'typed' ? l.text === text : l.of === of)) continue;
    const known = usual.labor.find(l => of === 'typed' ? alike(l, { of, text } as Labor) : l.of === of && (l.per === 'piece' || l.per === usualUnit(of, job.units)));
    add(known ? { ...known } : { text, of, count: 1, per: per ?? usualUnit(of, job.units), rate: null, optional: false });
  }
  for (const l of usual.labor) if (l.of === 'typed' && !out.some(x => alike(x, l)) && !([TEAR_OUT, DUMPSTER, PUT_BACK].includes(l.text) && old) && (l.text !== BY_HAND || hand)) add({ ...l });
  return out;
}
/** An offer that was never touched takes over what is usual. What was entered stays. */
export function startOffer(job: Job, usual: Usual): Offer {
  const fresh = newOffer(), o = job.offer, own = Object.fromEntries((['markupPercent', 'taxPercent', 'taxOn', 'depositPercent', 'validDays', 'from', 'excludes', 'terms'] as const).map(k => [k, o[k] === fresh[k] ? usual[k] : o[k]]));
  return { ...o, ...own, showPrice: true, labor: startLabor(job, usual) };
}
