// Reads every job of the jobs folder for a table over all of them.
import type { Job } from '../core/job.ts';
import { hasResult, jobResult, type JobResult } from '../core/resultsAll.ts';
import { readJob } from '../core/job.ts';
import { billsCsv, moneyCsv, receiptsCsv } from '../core/billsList.ts';
import { atHome, listJobs, readKept } from './home.ts';
import { download } from './files.ts';
import { today } from './today.ts';

/** Worked out once for each state of a job: looking again only reads what changed. */
const known = new Map<string, { at: string; job: JobResult | null }>();
export type Read = { jobs: JobResult[]; /** Whether the jobs folder was there to read. */ home: boolean; /** Names of jobs that cannot be read. */ failed: string[] };
/** All jobs with something written down of what they took. One after the other, so that a folder of hundreds is not asked for at once. `not`: the job that is open, which this window knows better. */
export async function readResults(not: string | null, said: (done: number, of: number) => void, on: () => boolean): Promise<Read> {
  if (!await atHome()) return { jobs: [], home: false, failed: [] };
  const list = (await listJobs()).filter(j => j.id !== not), jobs: JobResult[] = [], failed: string[] = []; let done = 0;
  for (const j of list) {
    if (!on()) break; const had = known.get(j.id);
    if (had?.at === j.at) { if (had.job) jobs.push(had.job); }
    else try { const { text } = await readKept(j.id), job = text.includes('"spent"') ? readJob(text) : null, made = job && hasResult(job) ? jobResult(job, j.id) : null; known.set(j.id, { at: j.at, job: made }); if (made) jobs.push(made); } catch { failed.push(j.name || j.id); }
    said(++done, list.length);
  }
  return { jobs, home: true, failed };
}

/** A table for the bookkeeper as a file. False: there is nothing to put into it. */
export async function saveTable(what: 'receipts' | 'invoices' | 'money', open: Job | null): Promise<boolean> {
  const has = (job: Job) => what === 'invoices' ? !!job.bills?.length : what === 'money' && !!job.bills?.some(b => b.paid.length) || !!job.spent?.receipts.length || !!job.supply?.some(o => o.back?.some(b => b.credit)), read: Job[] = open && has(open) ? [open] : [];
  if (await atHome()) for (const j of await listJobs()) if (j.id !== open?.id && !j.problem && (what !== 'invoices' || j.invoices.length)) { const { text } = await readKept(j.id); if (what !== 'receipts' || text.includes('"receipts"') || text.includes('"credit"')) { const job = readJob(text); if (has(job)) read.push(job); } }
  if (!read.length) return false;
  download(what === 'invoices' ? billsCsv(read, today()) : what === 'money' ? moneyCsv(read) : receiptsCsv(read), `${what === 'money' ? 'money-in-and-out' : what}-${today()}.csv`, 'text/csv'); return true;
}
