// Was it worth it, over all jobs: what each one brought in, which kind of job pays best, and the speeds, rates and waste that hold for more than one of them.
//
// For the contractor alone, like result.ts. One job can mislead, so everything says on how many jobs it rests, with the lowest and the highest. Jobs that are not
// marked as finished are listed, but nothing is averaged over them: half the hours would make a crew look twice as fast.
import { workGroups } from './amounts.ts';
import { TASK_WORDS } from './days.ts';
import { signedArea } from './geometry.ts';
import { TASKS, type Job, type Labor, type Surface, type Task } from './job.ts';
import { PER_WORDS, type Usual } from './price.ts';
import { keepRate, rateFor, resultOf, type Rated, type Result } from './result.ts';
import { flightsOf } from './stairs.ts';
import { toRoom } from './surface.ts';
import { keepWay, wayFor, type Way } from './ways.ts';

const cents = (n: number) => Math.round(n * 100) / 100, sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

export const JOB_KINDS = { shower: 'Shower', tub: 'Tub surround, wet walls', backsplash: 'Backsplash', floor: 'Floor', steps: 'Steps', patio: 'Patio, outdoors', fireplace: 'Fireplace', panel: 'Panel, mural, bar front', walls: 'Dry walls' } as const;
export type JobKind = keyof typeof JOB_KINDS;
/** mm: a dry wall whose tile starts at least this high above the floor is a backsplash. */
const COUNTER = 600;
/** What the job is, the kind with the most tile first. It goes by the drawing, not by the name of the job. */
export function jobKinds(job: Job): JobKind[] {
  const { groups, all } = workGroups(job), pan = groups.has('pan'), steps = new Set(flightsOf(job, all).flatMap(f => f.steps.flatMap(s => s.tread ? [s.riser, s.tread.surface] : [s.riser]))), mantel = job.things.some(t => t.kind === 'mantel');
  const low = (s: Surface) => Math.min(...s.outline.map(p => toRoom(s, p)[2])), floor = Math.min(0, ...job.surfaces.map(low)), much = new Map<JobKind, number>();
  for (const [group, list] of groups) for (const s of list) {
    const kind: JobKind = group === 'floors' ? 'floor' : steps.has(s) ? 'steps' : group === 'outdoors' ? 'patio' : group !== 'dry-walls' ? pan ? 'shower' : 'tub' : s.type === 'panel' ? 'panel' : mantel ? 'fireplace' : low(s) - floor >= COUNTER ? 'backsplash' : 'walls';
    much.set(kind, (much.get(kind) ?? 0) + Math.abs(signedArea(s.outline)));
  }
  return [...much].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
/** "Shower, with floor". */
export const kindsWords = (kinds: JobKind[]): string => !kinds.length ? 'Nothing drawn' : `${JOB_KINDS[kinds[0]]}${kinds.length > 1 ? `, with ${kinds.slice(1).map(k => JOB_KINDS[k].split(',')[0].toLowerCase()).join(' and ')}` : ''}`;

export type JobResult = { id: string; job: Job; kinds: JobKind[]; /** When it was finished, or else last worked on; null without a day. */ on: string | null; /** Materials less credits that came. */ materials: number; result: Result };
/** Whether anything was written down of what it took. */
export const hasResult = (job: Job): boolean => !!job.spent;
/** One job, worked out once: this takes the time, the rest is adding up. */
export const jobResult = (job: Job, id = job.id): JobResult => { const result = resultOf(job, null); return { id, job, kinds: jobKinds(job), on: job.site.closing?.finished ?? job.spent?.hours.map(h => h.on).sort().at(-1) ?? null, materials: cents((result.materials.paid ?? result.materials.planned) - result.credits.got), result }; };

/** An average, and what it rests on. */
export type Over = { jobs: number; low: number; high: number };
export type Pays = Over & { hours: number; left: number; /** All that was left over all hours, so a long job counts for more than a short one. */ perHour: number };
export type Speed = Over & { task: Task; name: string; /** mm² the crew does in an hour: all the area over all the hours. */ perHour: number; /** Fewest and most people at once. */ of: [number, number] };
export type Rate = Over & { labor: Labor; per: string; /** What was charged, by amount. */ charged: number; /** To bring in what an hour should. */ needed: number };
export type Waste = Over & { /** Percent beyond a whole tile for every cut, by area. */ waste: number; allow: number };
export type Results = { /** Best paid first; what cannot be told last. */ jobs: JobResult[]; finished: number; /** Money is only added up in this one, that of most jobs. */ currency: string; other: string[]; goal: number | null; all: Pays | null; /** Best first. */ kinds: (Pays & { kind: JobKind })[]; speeds: Speed[]; rates: Rate[]; waste: Waste | null; notes: string[] };

const over = (n: number[]): Over => ({ jobs: n.length, low: Math.min(...n), high: Math.max(...n) });
const paysOf = (all: JobResult[]): Pays | null => { const known = all.filter(j => j.result.perHour !== null); if (!known.length) return null; const hours = sum(known.map(j => j.result.hours)), left = cents(sum(known.map(j => j.result.left!))); return { ...over(known.map(j => j.result.perHour!)), hours, left, perHour: cents(left / hours) }; };
const wasteOver = (all: JobResult[]): Waste | null => { const known = all.filter(j => j.result.waste !== null); if (!known.length) return null; const waste = sum(known.map(j => j.result.waste! * j.result.wasteArea)) / sum(known.map(j => j.result.wasteArea)); return { ...over(known.map(j => j.result.waste!)), waste, allow: Math.max(0, Math.ceil(waste - 1e-6)) }; };

/** `goal`: what an hour has to bring in, as the user said. */
export function resultsOf(jobs: JobResult[], goal: number | null): Results {
  const done = jobs.filter(j => j.result.finished), money = Map.groupBy(done.length ? done : jobs, j => j.job.currency), currency = [...money].sort((a, b) => b[1].length - a[1].length || sum(b[1].map(j => j.result.hours)) - sum(a[1].map(j => j.result.hours)))[0]?.[0] ?? '$', own = done.filter(j => j.job.currency === currency), other = [...new Set(jobs.map(j => j.job.currency))].filter(c => c !== currency), notes: string[] = [];
  const kinds = [...Map.groupBy(own.filter(j => j.kinds.length), j => j.kinds[0])].flatMap(([kind, all]) => { const p = paysOf(all); return p ? [{ kind, ...p }] : []; }).sort((a, b) => b.perHour - a.perHour);
  const speeds = TASKS.flatMap((task): Speed[] => { const did = done.flatMap(j => j.result.did.filter(d => d.task === task && d.speed !== null)); return did.length ? [{ ...over(did.map(d => d.amount! / d.crew)), task, name: TASK_WORDS[task].name, perHour: sum(did.map(d => d.amount!)) / sum(did.map(d => d.crew)), of: [Math.min(...did.map(d => d.of[0])), Math.max(...did.map(d => d.of[1]))] }] : []; });
  const rates = !goal ? [] : [...Map.groupBy(own.flatMap(j => j.result.rated), x => `${x.labor.of} ${x.labor.per}`).values()].map((on: Rated[]): Rate => ({ ...over(on.map(x => rateFor(goal, [x]))), labor: on[0].labor, per: PER_WORDS[on[0].labor.per], charged: cents(sum(on.map(x => x.labor.rate! * x.amount)) / sum(on.map(x => x.amount))), needed: rateFor(goal, on) }));
  const open = jobs.length - done.length, silent = own.filter(j => j.result.hours && j.result.income === null).length, guessed = own.filter(j => j.result.perHour !== null && j.result.materials.paid === null && j.job.offer.materials).length;
  if (open) notes.push(`${open === 1 ? 'One job is' : `${open} jobs are`} not marked as finished: listed, but in no average. A job is finished once its day is filled in: On site, Closing file for the client.`);
  if (other.length) notes.push(`Money is only averaged over jobs in ${currency}. Jobs in ${other.join(' and ')} are listed, and their speeds and waste count.`);
  if (silent) notes.push(`${silent === 1 ? 'One finished job has' : `${silent} finished jobs have`} hours but no price, so nobody can say what they brought in.`);
  if (guessed) notes.push(`${guessed === 1 ? 'One finished job has' : `${guessed} finished jobs have`} no receipt for materials: the buying list stands in for them.`);
  const worth = (j: JobResult) => j.job.currency === currency ? j.result.perHour ?? -Infinity : -Infinity;
  return { jobs: [...jobs].sort((a, b) => +b.result.finished - +a.result.finished || (worth(a) === worth(b) ? 0 : worth(b) - worth(a)) || (b.on ?? '').localeCompare(a.on ?? '') || a.job.name.localeCompare(b.job.name)), finished: done.length, currency, other, goal, all: paysOf(own), kinds, speeds, rates, waste: wasteOver(done), notes };
}

/** Averages are kept from so many jobs on. What one job says is kept in that job, where one looks at it. */
export const ENOUGH = 2;
const enough = (x: Over) => x.jobs >= ENOUGH;
/** A day of the kept work plan, which a speed is told for. */
export const dayHoursOf = (u: Usual): number => u.pace?.hours ?? 8;
/** The averaged speeds and rates in the place of those that are kept for the same work. Jobs stay as they are. */
export function keepAll(was: Usual, r: Results): Usual {
  const speeds = r.speeds.filter(enough), pace = was.pace ?? { weekends: false, hours: 8, times: [] };
  const next = !speeds.length ? was : { ...was, pace: { ...pace, times: TASKS.flatMap(t => { const s = speeds.find(s => s.task === t); return s ? [{ task: t, value: s.perHour * pace.hours }] : pace.times.filter(x => x.task === t); }) } };
  return r.rates.filter(enough).reduce((u, x) => keepRate(u, x.labor, x.needed), next);
}
export type WayWaste = { way: Way; waste: Waste };
/** The waste of each kept way of building, over the finished jobs that way is offered for. */
export const wasteOfWays = (r: Results, ways: Way[]): WayWaste[] => { const used = Map.groupBy(r.jobs.filter(j => j.result.finished && j.result.waste !== null), j => wayFor(j.job, ways)); return ways.flatMap(way => { const waste = wasteOver(used.get(way) ?? []); return waste ? [{ way, waste }] : []; }); };
/** What is changed by keeping: the ways with the waste that holds for them. */
export const keepWastes = (r: Results, ways: Way[]): Way[] => wasteOfWays(r, ways).filter(x => enough(x.waste)).reduce((all, { way, waste }) => way.waste?.[0] === waste.allow ? all : keepWay(all, { ...way, waste: [waste.allow, way.waste?.[1] ?? minPieceOf(r, ways, way)] }), ways);
/** A way that has no rule for the smallest piece yet takes over that of the newest job it was offered for. */
const minPieceOf = (r: Results, ways: Way[], way: Way) => r.jobs.filter(j => wayFor(j.job, ways) === way).sort((a, b) => (b.on ?? '').localeCompare(a.on ?? ''))[0].job.rules.minPiece;
/** How many things there are to keep. */
export const worthKeeping = (r: Results, ways: Way[]): number => r.speeds.filter(enough).length + r.rates.filter(enough).length + wasteOfWays(r, ways).filter(x => enough(x.waste)).length;
export const onJobs = (x: Over): string => x.jobs === 1 ? 'one job only' : `${x.jobs} jobs`;
