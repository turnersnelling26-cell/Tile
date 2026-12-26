// What the tool calendar does: all jobs by their days, days off for every open job, and the first day a job could begin without meeting another. The rules are in src/core/calendar.ts.
import { z } from 'zod';
import { begun, booked, calendarOf, calendarWords, dayIn, firstFree, freeStarts, isDay, jobWithOff, sorted, span, withOff, type Booked } from '../src/core/calendar.ts';
import { dateAt, newPlan } from '../src/core/days.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { noUsual, readUsual, writeUsual, type Usual } from '../src/core/price.ts';
import type { Client } from './client.ts';

const day = z.string().refine(isDay, 'There is no such day; give it as 2027-01-07');
export const calendarShape = {
  ask: z.strictObject({ job: z.string().describe('Id of the job'), from: day.optional().describe('Such as the day its tile is here; today when left out') }).optional().describe('When could this job begin? Up to three days on which the whole job meets no other. Changes nothing'),
  start: z.strictObject({ job: z.string().describe('Id of the job'), on: z.union([day, z.literal('first_free')]).describe('Its first day of work, or first_free: the first day from “from” on at which the whole job can be done without needing a crew that is elsewhere'), from: day.optional().describe('For first_free, such as the day its tile is here; today when left out') }).optional().describe('Sets or moves the first day of one job. Only when the user wants it'),
  days_off: z.array(z.union([day, z.strictObject({ from: day, to: day })])).optional().describe('Days on which nobody works, added to those there: holidays, a trip. Every job that is not finished goes by them, so its later days move'),
  work_on: z.array(day).optional().describe('Days that are no longer off'), crews: z.number().int().min(1).max(50).optional().describe('How many jobs can be worked on at once; kept for all jobs'),
};
export type CalendarAsk = { [K in keyof typeof calendarShape]?: z.infer<(typeof calendarShape)[K]> };
export const CALENDAR_SAYS = 'All jobs by their days: who is worked for when, where two jobs need the same crew, on which days one only dries so that another fits in, what suppliers must have brought, and jobs without days. The days come from each job’s own work plan (work_plan), so a job needs its first day and the crew’s speeds first. Use “ask” before you promise a client a day. Without anything to change it only reads.';

type Folder = Pick<Client, 'list' | 'read' | 'write' | 'shared' | 'setShared'>;
/** Fails in words. */
export async function calendar(client: Folder, a: CalendarAsk, today: string): Promise<string> {
  const say = (d: string) => `${dayIn(d, today)} (${d})`, { text, rev } = await client.shared('usual'), was: Usual = text === null ? noUsual() : readUsual(text), set = calendarOf(was), said: string[] = [], failed: string[] = [], jobs = new Map<string, { job: Job; rev: string }>();
  // One after the other, so that a folder of hundreds of jobs is not asked for at once.
  for (const j of await client.list()) try { const r = await client.read(j.id); jobs.set(j.id, { job: readJob(r.text), rev: r.rev }); } catch { failed.push(j.name || j.id); }
  const wanted = [a.start?.job, a.ask?.job].find(id => id !== undefined && !jobs.has(id)); if (wanted !== undefined) throw new Error(`There is no job “${wanted}”. There are: ${[...jobs].map(([id, { job }]) => `${id} (${job.name})`).join(', ') || 'none'}.`);
  const more = (a.days_off ?? []).flatMap(d => { if (typeof d === 'string') return [d]; if (d.to < d.from) throw new Error(`Days off from ${d.from} to ${d.to}: the last day is before the first.`); if (dateAt(d.from, 366) < d.to) throw new Error(`Days off from ${d.from} to ${d.to}: more than a year at once. Give it in parts.`); return span(d.from, d.to); });
  if (a.start && jobs.get(a.start.job)!.job.site.closing?.finished) throw new Error(`${jobs.get(a.start.job)!.job.name} is finished, so its days stay as they were.`);
  const next = { off: sorted([...set.off, ...more]).filter(d => !a.work_on?.includes(d)), crews: a.crews ?? set.crews }, usual: Usual = { ...was, calendar: next }, days = JSON.stringify(next.off) !== JSON.stringify(set.off);
  const seen = (id: string): Booked | null => booked(jobs.get(id)!.job, id, usual), slow = (b: Booked | null) => b?.missing.length ? ` It takes LONGER than this: no time is entered for ${b.missing.join(', ')}.` : '', noTimes = (job: Job) => job.plan?.times.length ? 'nothing is free for more than a year' : 'no work in it has a time yet. Enter what the crew does in a day with work_plan first, as the contractor says it', put = async (id: string, job: Job) => { const { rev } = await client.write(id, writeJob(job), jobs.get(id)!.rev); jobs.set(id, { job, rev }); };
  if (days || next.crews !== set.crews) await client.setShared('usual', writeUsual(usual), rev);
  if (days) {
    const moved: string[] = [];
    for (const [id, { job }] of jobs) { const old = seen(id); if (old?.last && old.last < today) continue; const to = jobWithOff(job, next.off); if (to === job) continue; await put(id, to); const now = seen(id); if (now?.last && now.last !== old?.last) moved.push(`${job.name} is done on ${say(now.last)} instead of ${say(old!.last!)}`); }
    said.push(`Days off changed for all open jobs.${moved.length ? ` ${moved.join('; ')}. Tell the user, and the clients who were given a day.` : ' No job ends on another day for it.'}`);
  }
  if (a.start) {
    const { job } = jobs.get(a.start.job)!, now0 = seen(a.start.job); if (a.start.on === 'first_free' && now0 && begun(now0, today)) throw new Error(`Work on ${job.name} began on ${say(now0.first!)}, so it is not moved as a whole. Move the other job, or give “on” as a day if its first day was written down wrongly.`);
    const others = [...jobs.keys()].filter(id => id !== a.start!.job).flatMap(id => seen(id) ?? []);
    const on = a.start.on === 'first_free' ? firstFree({ ...job, id: a.start.job }, others, a.start.from ?? today, next, usual) : a.start.on;
    if (on === null) throw new Error(`No first day can be found for ${job.name}: ${noTimes(job)}.`);
    const plan = { ...withOff(job.plan ?? newPlan(usual), next.off), start: on }, gone = job.plan?.start ?? null; if (JSON.stringify(plan) !== JSON.stringify(job.plan)) await put(a.start.job, { ...job, plan });
    const now = seen(a.start.job); said.push(`${job.name} begins on ${say(on)}${gone && gone !== on ? ` instead of ${say(gone)}` : ''}${now?.last ? ` and is done on ${say(now.last)}` : ''}.${now?.first && now.first !== on ? ` The first day of work is ${say(now.first)}, because nobody works before that.` : ''}${slow(now)}`);
  }
  if (a.ask) {
    const { job } = jobs.get(a.ask.job)!, others = [...jobs.keys()].filter(id => id !== a.ask!.job).flatMap(id => seen(id) ?? []), days = freeStarts({ ...job, id: a.ask.job }, others, a.ask.from ?? today, next, usual); if (!days.length) throw new Error(`No day can be found for ${job.name}: ${noTimes(job)}.`);
    said.push(`${job.name} could begin on ${days.map(d => { const b = booked({ ...job, plan: { ...withOff(job.plan ?? newPlan(usual), next.off), start: d } }, a.ask!.job, usual); return `${say(d)}, done ${say(b!.last!)}`; }).join('; or on ')}. Nothing was changed: set it with “start”.${slow(seen(a.ask.job))}`);
  }
  return [...said, ...failed.length ? [`Could not be read, and left out: ${failed.join(', ')}.`] : [], ...said.length ? [''] : [], calendarWords([...jobs.keys()].flatMap(id => seen(id) ?? []), next, today)].join('\n');
}
