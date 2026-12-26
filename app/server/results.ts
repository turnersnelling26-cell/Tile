// What job_result says over all jobs: what each brought in, which kind pays best, and the speeds, rates and waste that hold for more than one of them.
import { readJob, type Job } from '../src/core/job.ts';
import { moneyCsv, receiptsCsv } from '../src/core/billsList.ts';
import { speedOf, unitOf } from '../src/core/days.ts';
import { noUsual, readUsual, writeUsual } from '../src/core/price.ts';
import { dayHoursOf, ENOUGH, hasResult, JOB_KINDS, jobResult, keepAll, keepWastes, kindsWords, onJobs, resultsOf, wasteOfWays, worthKeeping, type Over } from '../src/core/resultsAll.ts';
import { readWays, writeWays } from '../src/core/ways.ts';
import { money } from '../src/core/words.ts';
import type { Client } from './client.ts';

/** One after the other, so that a folder of hundreds of jobs is not asked for at once. `wants` looks at the text first, because reading a job takes far longer. */
async function jobsWith(client: Pick<Client, 'list' | 'read'>, wants: (text: string) => boolean): Promise<{ jobs: { id: string; job: Job }[]; failed: string[] }> {
  const jobs: { id: string; job: Job }[] = [], failed: string[] = [];
  for (const j of await client.list()) try { const { text } = await client.read(j.id); if (wants(text)) jobs.push({ id: j.id, job: readJob(text) }); } catch { failed.push(j.name || j.id); }
  return { jobs, failed };
}
const missed = (failed: string[]) => failed.length ? [`Could not be read, and left out: ${failed.join(', ')}.`] : [];

/** `hour`: what an hour has to bring in, kept for all jobs. `keep`: the averages become the usual speeds, rates and waste; no job is changed. */
export async function allResults(client: Pick<Client, 'list' | 'read' | 'shared' | 'setShared'>, { keep = false, hour }: { keep?: boolean; hour?: number } = {}): Promise<string> {
  const { jobs, failed } = await jobsWith(client, t => t.includes('"spent"')), { text, rev } = await client.shared('usual'), was = text === null ? noUsual() : readUsual(text), usual = hour === undefined ? was : { ...was, hour };
  const r = resultsOf(jobs.filter(j => hasResult(j.job)).map(j => jobResult(j.job, j.id)), usual.hour ?? null), w = await client.shared('ways'), ways = w.text === null ? [] : readWays(w.text), said: string[] = [];
  const next = keep ? keepAll(usual, r) : usual; if (next !== was && writeUsual(next) !== text) await client.setShared('usual', writeUsual(next), rev);
  if (!r.jobs.length) return [...missed(failed), 'No job has hours, receipts or leftovers written down yet. Write down what the user tells you with job_result and the id of the job.'].join('\n');
  if (keep) {
    const after = keepWastes(r, ways), n = worthKeeping(r, ways); if (after.some((x, i) => x !== ways[i])) await client.setShared('ways', writeWays(after), w.rev);
    said.push(n ? `Kept for the next work plan, estimate and way of building: ${n} average${n === 1 ? '' : 's'}, each resting on ${ENOUGH} finished jobs or more. No job was changed.` : `Nothing was kept: no average rests on ${ENOUGH} finished jobs yet. What one job says is kept with keep_speeds, keep_rates or keep_waste_in for that job.`, '');
  }
  const cashIn = (c: string) => (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n), c)}`, cash = cashIn(r.currency), units = r.jobs[0].job.units, day = dayHoursOf(next), speed = (v: number) => +speedOf(v * day, units).toFixed(1), h = (n: number) => `${+n.toFixed(2)} h`, pc = (n: number) => `${n.toFixed(1)}%`, rests = (x: Over, say: (n: number) => string | number) => x.jobs === 1 ? 'one job ONLY' : `${onJobs(x)}, ${say(x.low)} to ${say(x.high)}`;
  return [...said, ...missed(failed), r.all ? `AN HOUR OF WORK brought in ${cash(r.all.perHour)} (${rests(r.all, cash)})${r.goal === null ? '. Nobody has said yet what it has to bring in (hour_should_bring).' : `; it should be ${cash(r.goal)}.`}` : 'What an hour brought in cannot be averaged yet: that takes finished jobs with a price and hours.', ...r.notes.map(n => `- NOTE: ${n}`),
    ...r.kinds.length ? ['KINDS OF JOB, best paid first, finished jobs only', ...r.kinds.map(k => `- ${JOB_KINDS[k.kind]}: ${cash(k.perHour)} an hour, ${h(k.hours)} (${rests(k, cash)})`)] : [],
    'JOBS', ...r.jobs.map(j => { const x = j.result, c = cashIn(j.job.currency); return `- ${j.job.name} (${j.id}), ${kindsWords(j.kinds)}, ${x.finished ? `finished ${j.on}` : 'NOT finished, in no average'}: ${x.perHour === null ? 'an hour cannot be told' : `${c(x.perHour)} an hour`}; income ${x.income === null ? 'not priced' : `${c(x.income)}${x.agreed ? '' : ' by the estimate'}`}, materials ${x.materials.paid !== null ? c(j.materials) : j.job.offer.materials ? `${c(j.materials)} by the buying list` : 'not in the estimate'}, other costs ${c(x.other)}, ${h(x.hours)}`; }),
    ...r.speeds.length ? [`SPEEDS, ${unitOf(r.speeds[0].task, units)} of ${day} hours`, ...r.speeds.map(s => { const had = next.pace?.times.find(t => t.task === s.task)?.value; return `- ${s.task} (${s.name}): ${speed(s.perHour)} (${rests(s, speed)})${had === undefined ? '' : `, kept: ${speed(had / day)}`}`; })] : [],
    ...r.rates.length ? [`RATES that would bring in ${cash(r.goal!)} an hour`, ...r.rates.map(x => { const had = next.labor.find(l => l.of === x.labor.of && l.per === x.labor.per)?.rate ?? null; return `- ${x.labor.of} (${x.labor.text}): ${cash(x.needed)} a ${x.per}, charged ${cash(x.charged)} (${rests(x, cash)})${had === null ? '' : `, kept: ${cash(had)}`}`; })] : [],
    ...r.waste ? [`WASTE OF TILE beyond a whole tile for every cut: ${pc(r.waste.waste)} (${rests(r.waste, pc)})`, ...wasteOfWays(r, keep ? keepWastes(r, ways) : ways).map(({ way, waste: x }) => `- way of building “${way.name}”: ${pc(x.waste)}, so ${x.allow}% (${rests(x, pc)})${way.waste ? `, kept: ${way.waste[0]}%` : ''}`)] : []].join('\n');
}
/** Every receipt and credit of every job, as the table the user can save in the app. */
export async function allReceipts(client: Pick<Client, 'list' | 'read'>): Promise<string> {
  const { jobs, failed } = await jobsWith(client, t => t.includes('"receipts"') || t.includes('"credit"')), have = jobs.map(j => j.job).filter(j => j.spent?.receipts.length || j.supply?.some(o => o.back?.some(b => b.credit)));
  return [...missed(failed), have.length ? `All receipts and credits of all jobs, oldest first, as a table for a spreadsheet. The user gets the same file in the app under All my jobs.\n\n${receiptsCsv(have).slice(1)}` : 'No job has a receipt yet.'].join('\n');
}
/** What clients paid and what was paid out, by its day. */
export async function allMoney(client: Pick<Client, 'list' | 'read'>): Promise<string> {
  const { jobs, failed } = await jobsWith(client, t => t.includes('"paid"') || t.includes('"receipts"') || t.includes('"credit"')), text = moneyCsv(jobs.map(j => j.job)).slice(1);
  return [...missed(failed), text.trim().split('\n').length > 1 ? `Money in and out of all jobs by its day: payments of clients, receipts, credits of suppliers. Invoices that are not paid are not in it (invoices lists them). The user gets the same file in the app under Was it worth it.\n\n${text}` : 'No job has a payment or a receipt yet.'].join('\n');
}
