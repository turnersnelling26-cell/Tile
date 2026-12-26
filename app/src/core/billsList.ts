// Every invoice of every job as one table, for the bookkeeper: what was billed, how much of it is tax, what came in and when, and what is open.
import { billState, openOn, paidOn } from './bills.ts';
import { csv } from './csv.ts';
import type { Job } from './job.ts';

const HEAD = ['Date', 'Invoice', 'Job', 'Client', 'For', 'Amount', 'Tax in it', 'Paid', 'Open', 'Due', 'State', 'Last payment', 'Payments', 'Currency', 'Note'];
export type BillRow = (string | number)[];
/** Oldest first, as books are kept. */
export function billRows(jobs: Job[], today: string): BillRow[] {
  const all = jobs.flatMap(job => (job.bills ?? []).map(b => ({ job, b }))).sort((x, y) => x.b.on.localeCompare(y.b.on) || x.b.name.localeCompare(y.b.name, 'en', { numeric: true }) || x.job.name.localeCompare(y.job.name));
  return all.map(({ job, b }) => {
    const paid = [...b.paid].sort((p, q) => p.on.localeCompare(q.on)), twins = all.filter(x => x.b !== b && x.b.name === b.name), open = openOn(b), state = billState(b, today);
    return [b.on, b.name, job.name, job.client, b.text, b.amount, b.tax, paidOn(b), open, b.due ?? '', state === 'paid' ? b.amount < 0 ? 'credit' : 'paid' : state, paid.at(-1)?.on ?? '',
      paid.map(p => `${p.on} ${p.amount.toFixed(2)}${p.how ? ` ${p.how}` : ''}`).join('; '), job.currency, twins.length ? `Number also used in ${[...new Set(twins.map(x => x.job.name))].join(', ')}` : ''];
  });
}
export const billsCsv = (jobs: Job[], today: string): string => csv([HEAD, ...billRows(jobs, today)]);
