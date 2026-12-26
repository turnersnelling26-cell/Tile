// Tables over all jobs, for the bookkeeper: every invoice with what was billed, how much of it is tax, what came in and when, and what is open; and every receipt
// with the credits that came for returned goods.
import { billState, openOn, paidOn } from './bills.ts';
import { csv } from './csv.ts';
import type { Job } from './job.ts';
import { backWords } from './supply.ts';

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

const PAID_HEAD = ['Date', 'Job', 'Client', 'Supplier', 'What', 'Kind', 'Amount', 'Credit', 'Currency', 'Note'];
/** What was paid for the jobs, with its tax, oldest first. Money that came back stands under Credit, whether it was written down as a receipt or on a return to a supplier; a credit that is still awaited is not in it. */
export const receiptRows = (jobs: Job[]): BillRow[] => jobs.flatMap(job => {
  const receipts = job.spent?.receipts ?? [], came = (job.supply ?? []).flatMap(o => (o.back ?? []).flatMap(b => b.credit ? [{ o, b, credit: b.credit }] : [])), twice = 'Money back is written down here both as a receipt and on a return: if it is the same money, count it once', both = came.length > 0 && receipts.some(r => r.amount < 0), row = (on: string, from: string, what: string, kind: string, amount: number | '', credit: number | '', note: string): BillRow => [on, job.name, job.client, from, what, kind, amount, credit, job.currency, note];
  return [...receipts.map(r => row(r.on, r.from, r.text, r.kind === 'materials' ? 'Materials' : 'Other cost', r.amount < 0 ? '' : r.amount, r.amount < 0 ? -r.amount : '', both && r.amount < 0 ? twice : '')),
    ...came.map(({ o, b, credit }) => row(credit.on, o.to, `Return ${b.number} of order ${o.number}: ${b.lines.map(l => `${backWords(job, o, l)} ${o.lines.find(x => x.key === l.key)?.name ?? l.key}`).join('; ')}`, 'Returned goods', '', credit.amount, both ? twice : ''))];
}).sort((x, y) => String(x[0]).localeCompare(String(y[0])) || String(x[1]).localeCompare(String(y[1])));
export const receiptsCsv = (jobs: Job[]): string => csv([PAID_HEAD, ...receiptRows(jobs)]);

const MONEY_HEAD = ['Date', 'Job', 'Client', 'With', 'What', 'In', 'Out', 'Currency', 'Note'];
/** What really came in and went out, by its day: payments of clients, receipts, and credits of suppliers. An invoice that is not paid is not money yet, and hours are in no receipt. */
export const moneyRows = (jobs: Job[]): BillRow[] => [
  // Money a client got back stands under Out, and what a supplier gave back under In.
  ...jobs.flatMap(job => (job.bills ?? []).flatMap(b => b.paid.map((p): BillRow => [p.on, job.name, job.client, job.client || 'Client', `Invoice ${b.name}${p.how ? `, ${p.how}` : ''}`, p.amount < 0 ? '' : p.amount, p.amount < 0 ? -p.amount : '', job.currency, '']))),
  ...receiptRows(jobs).map(([on, job, client, from, what, kind, amount, credit, currency, note]): BillRow => [on, job, client, from, what ? `${kind}: ${what}` : kind, credit, amount, currency, note]),
].sort((x, y) => String(x[0]).localeCompare(String(y[0])) || String(x[1]).localeCompare(String(y[1])));
export const moneyCsv = (jobs: Job[]): string => csv([MONEY_HEAD, ...moneyRows(jobs)]);
