// Invoices: the agreed total and its change orders, billed in parts, and what was paid on them.
//
// A bill says once what it says. How much is agreed comes from the approval and the change orders (orders.ts); the last bill takes everything that is left, so
// that the parts add up to the cent. Only a person marks money as paid.
import { approvedJob } from './approve.ts';
import { newId, type Bill, type Job } from './job.ts';
import { agreedOf } from './orders.ts';
import { priceOf } from './price.ts';
import { FormatError } from './schema.ts';
import { money } from './words.ts';

const cents = (n: number) => Math.round(n * 100) / 100, sum = (n: number[]) => cents(n.reduce((a, b) => a + b, 0));
export const BILL_KINDS = { deposit: 'Deposit', progress: 'Progress payment', change: 'Change order', final: 'Final bill', other: 'Something else' } as const;
export type BillKind = keyof typeof BILL_KINDS;

export const paidOn = (b: Bill): number => sum(b.paid.map(p => p.amount));
export const openOn = (b: Bill): number => cents(b.amount - paidOn(b));
/** paid: nothing is open on it, also when more was paid. late: something is, and the day it was due has gone by. */
export const billState = (b: Bill, today: string): 'paid' | 'late' | 'open' => openOn(b) < 0.005 ? 'paid' : b.due !== null && b.due < today ? 'late' : 'open';

export type Account = { /** What was agreed, with change orders; null when no price was. */ agreed: number | null; billed: number; paid: number; /** Billed and not paid. */ open: number; /** Agreed and not billed; below zero when more was billed. */ left: number | null };
export function account(job: Job): Account {
  const bills = job.bills ?? [], agreed = agreedOf(job)?.total ?? null, billed = sum(bills.map(b => b.amount)), paid = sum(bills.map(paidOn));
  return { agreed, billed, paid, open: cents(billed - paid), left: agreed === null ? null : cents(agreed - billed) };
}
/** Agreed change orders that no bill names yet. */
export const unbilledOrders = (job: Job) => (agreedOf(job)?.orders ?? []).filter(o => o.state === 'agreed' && !(job.bills ?? []).some(b => b.order === o.id));
/** The share the client pays when the work is agreed, as it was in the offer they agreed to. */
export const depositOf = (job: Job): number => { const c = agreedOf(job)?.contract; return c ? approvedJob(c).offer.depositPercent : 0; };

/** The tax in what was agreed: in the approved price, and in the change orders since. */
export function taxOf(job: Job): number { const a = agreedOf(job); return a ? cents(priceOf(approvedJob(a.contract)).tax + a.orders.filter(o => o.state === 'agreed').reduce((n, o) => n + o.tax, 0)) : 0; }
/** The tax in one bill: the same share of the tax as of the total, and what is left of it in the bill that takes the rest. */
export function taxIn(job: Job, amount: number, rest: boolean, bills = job.bills ?? []): number {
  const { agreed } = account(job), all = taxOf(job); if (!agreed || !all) return 0;
  return rest ? cents(all - sum(bills.map(b => b.tax))) : cents(all * amount / agreed);
}

export type Wanted = { kind: BillKind; on: string; due?: string | null; /** Of the agreed total. */ percent?: number; amount?: number; /** Id of the change order. */ order?: string; text?: string; note?: string; /** What is kept for all jobs, for a job that has none of its own yet. */ payTo?: string; /** Numbers of invoices of other jobs: books want each one once. */ taken?: string[] };
/** Works the next bill out. Throws, in words for the user, when it cannot be. */
export function writeBill(job: Job, w: Wanted): Bill {
  const bills = job.bills ?? [], { agreed, left } = account(job), share = (percent: number, of: number) => cents(of * percent / 100), pct = (n: number) => `${+n.toFixed(2)}%`, cash = (n: number) => money(n, job.currency);
  const need = (): number => { if (agreed === null) throw new FormatError('No price is agreed yet. Record the client’s approval with its price first, or bill an amount of your own.'); return agreed; };
  const own = w.text?.trim() ?? '';
  /** An amount as it was given, or a share of a total. */
  const part = (what: string, percent: number | undefined, of: () => number) => {
    if (w.amount !== undefined) return { text: own || what, amount: cents(w.amount) };
    if (!percent) throw new FormatError(w.kind === 'deposit' ? 'No deposit was agreed. Say how much it is, as a percentage or an amount.' : 'Say how much: a percentage of the agreed total, or an amount.');
    return { text: `${own || what}, ${pct(percent)} of ${cash(of())}`, amount: share(percent, of()) };
  };
  let line: { text: string; amount: number }, order: string | null = null;
  // The deposit is a share of what was agreed at first: change orders come later.
  if (w.kind === 'deposit') line = part('Deposit', w.percent ?? depositOf(job), () => agreedOf(job)?.contract.total ?? need());
  else if (w.kind === 'change') {
    const open = unbilledOrders(job), o = w.order ? open.find(o => o.id === w.order) : open[0];
    if (!o) throw new FormatError(w.order ? 'This change order is not agreed to, or it is billed already.' : 'There is no agreed change order that is not billed yet.');
    order = o.id; line = { text: own || `Change order ${o.number}${o.title ? `, ${o.title}` : ''}`, amount: o.amount };
  } else if (w.kind === 'final') { need(); if (Math.abs(left!) < 0.005) throw new FormatError('Everything that was agreed is billed already.'); line = { text: own || (bills.length ? 'The rest of the agreed total' : 'The agreed total'), amount: left! }; }
  else line = part(w.kind === 'progress' ? 'Progress payment' : 'Other', w.percent, need);
  if (!line.amount) throw new FormatError('A bill for nothing cannot be written.');
  const number = Math.max(0, ...bills.map(b => b.number)) + 1, tax = w.kind === 'change' ? agreedOf(job)!.orders.find(o => o.id === order)!.tax : w.kind === 'other' ? 0 : taxIn(job, line.amount, w.kind === 'final');
  const day = w.on.replaceAll('-', ''), used = new Set([...w.taken ?? [], ...bills.map(b => b.name)]); let n = number; while (used.has(`${day}-${n}`)) n++;
  return { id: newId(`bill ${number}`, bills.map(b => b.id)), number, name: `${day}-${n}`, on: w.on, due: w.due === undefined ? null : w.due, text: line.text, amount: line.amount, tax, order, /** Where to pay is the same as last time, or as on every job. */ note: w.note ?? (bills.length ? bills.at(-1)!.note : w.payTo ?? ''), agreed, before: account(job).billed, paid: [] };
}
/** The job with this bill in the place of the one with its id, or added; and without one. */
export const withBill = (job: Job, b: Bill): Job['bills'] => { const all = job.bills ?? []; return all.some(x => x.id === b.id) ? all.map(x => x.id === b.id ? b : x) : [...all, b]; };
export const withoutBill = (job: Job, id: string): Job['bills'] => { const rest = (job.bills ?? []).filter(b => b.id !== id); return rest.length ? rest : undefined; };
