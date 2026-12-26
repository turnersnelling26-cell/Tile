// Where each job stands with its client, for the list of all jobs: waiting for an answer, changes wanted, approved, changed since, finished.
import { sinceYes, type Paper } from './issue.ts';
import type { Job } from './job.ts';
import { agreedOf } from './orders.ts';
import { plural } from './words.ts';

export const STANDS = { waiting: 'Waiting for an answer', wants: 'Changes wanted', altered: 'Changed since the yes', approved: 'Approved', finished: 'Finished' } as const;
/** `on`: the day it came to that. `what`: whom or what it is about. `start`: the first day of work, where one is planned. */
export type Stand = { state: keyof typeof STANDS; on: string; what: string; start: string | null };

/** Whether anything in the job can say so. Without that, and without a paper that went to the client, it is still being drawn. */
export const heardOf = (job: Job): boolean => job.approvals.some(a => a.role === 'client') || !!job.site.closing?.finished;
/** Null while a job is still being drawn and nobody was asked. It lays out a job that was approved, so it is not quick. */
export function standOf(job: Job, papers: Paper[]): Stand | null {
  const start = job.plan?.start ?? null, say = (state: Stand['state'], on: string, what: string): Stand => ({ state, on, what, start }), done = job.site.closing?.finished;
  if (done) return say('finished', done, '');
  const deal = agreedOf(job), paper = papers.find(p => p.state === 'ready');
  if (deal?.waiting) return say('waiting', deal.waiting.on, `Change order ${deal.waiting.number}`);
  // Once a price is agreed on, what changes goes through a change order and no longer through a paper.
  if (paper && deal?.total == null && (!deal || paper.on > deal.contract.on || paper.on === deal.contract.on && deal.contract.total === null && paper.total !== null)) {
    if (!paper.answer) return say('waiting', paper.on, `Paper ${paper.number}`);
    if (paper.answer.said === 'changes') return say('wants', paper.answer.on, paper.answer.by);
  }
  const yes = sinceYes(job); if (!yes) return null;
  return say(yes.changes.length ? 'altered' : 'approved', yes.approval.on, yes.approval.by);
}

const shortDay = (day: string, now: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...day.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }, timeZone: 'UTC' }), apart = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
/** In a few words, seen from the day `now`: “No answer yet, 5 days”. */
export function standWords(s: Stand, now: string): string {
  const on = shortDay(s.on, now), days = apart(s.on, now);
  if (s.state === 'waiting') return `${s.what}: no answer yet${days > 0 ? `, ${plural(days, 'day')}` : ''}`;
  if (s.state === 'wants') return `${s.what || 'The client'} wants changes, ${on}`;
  if (s.state === 'altered') return `Changed since the yes of ${on}`;
  if (s.state === 'finished') return `Finished ${on}`;
  return s.start === null ? `Approved ${on}` : s.start > now ? `Approved, starts ${shortDay(s.start, now)}` : `Approved, started ${shortDay(s.start, now)}`;
}
