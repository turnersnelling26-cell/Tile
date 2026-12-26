// Reads the work plans of every job of the jobs folder for the calendar, and writes a first day or days off into them.
import { booked, jobWithOff, withOff, type Booked } from '../core/calendar.ts';
import { newPlan } from '../core/days.ts';
import { readJob, writeJob, type Job, type WorkPlan } from '../core/job.ts';
import type { Usual } from '../core/price.ts';
import { atHome, HomeError, keepAgain, listJobs, readKept } from './home.ts';

/** Worked out once for each state of a job: looking again only reads what changed. */
const known = new Map<string, { at: string; usual: string; job: Booked | null }>();
export type Books = { jobs: Booked[]; failed: string[]; /** Jobs that nobody has planned or agreed to yet. */ rest: { id: string; name: string }[] };
/** One after the other, so that a folder of hundreds is not asked for at once. */
export async function readBooked(usual: Usual, said: (done: number, of: number) => void, on: () => boolean): Promise<Books> {
  const list = await listJobs(), out: Books = { jobs: [], failed: [], rest: [] }, key = JSON.stringify([usual.pace, usual.calendar]); let done = 0;
  for (const j of list) {
    if (!on()) break; const had = known.get(j.id); let made: Booked | null = null;
    if (j.problem) out.failed.push(j.name || j.id);
    else if (had?.at === j.at && had.usual === key) made = had.job;
    else try { made = booked(readJob((await readKept(j.id)).text), j.id, usual); known.set(j.id, { at: j.at, usual: key, job: made }); } catch { out.failed.push(j.name || j.id); said(++done, list.length); continue; }
    if (made) out.jobs.push(made); else if (!j.problem) out.rest.push({ id: j.id, name: j.name });
    said(++done, list.length);
  }
  return out;
}
/** The other jobs, for the work plan of one that is open; none without the jobs folder. */
export const readOthers = async (id: string, usual: Usual, on: () => boolean): Promise<Booked[]> => await atHome() ? (await readBooked(usual, () => {}, on)).jobs.filter(j => j.id !== id) : [];
export const jobOf = async (id: string): Promise<Job> => readJob((await readKept(id)).text);

/** Reads again before changing, so that what another window did is kept. Gives what the plan was before, to put it back; undefined when nothing had to change. */
async function change(id: string, how: (job: Job) => Job): Promise<{ was: WorkPlan | undefined; job: Job } | undefined> {
  for (let tries = 0; ; tries++) {
    const { kept, text } = await readKept(id), job = readJob(text), next = how(job); if (next === job) return undefined;
    try { await keepAgain(kept, writeJob(next)); return { was: job.plan, job: next }; } catch (e) { if (!(e instanceof HomeError && e.status === 409) || tries > 4) throw e; }
  }
}
export const startOn = (id: string, start: string, usual: Usual) => change(id, job => job.plan?.start === start ? job : { ...job, plan: { ...withOff(job.plan ?? newPlan(usual), usual.calendar?.off ?? []), start } });
export const takeOff = (id: string, off: string[]) => change(id, job => jobWithOff(job, off));
export const putBack = (id: string, plan: WorkPlan | undefined) => change(id, job => { const { plan: _, ...rest } = job; return plan ? { ...rest, plan } : rest as Job; });
