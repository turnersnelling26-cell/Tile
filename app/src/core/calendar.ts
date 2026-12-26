// The calendar over all jobs: who is worked for on which day, where two jobs want the same crew, days on which nobody works, and the first day a job could
// begin without meeting another. The days of each job are those of its own work plan (days.ts); nothing here guesses a speed.
import { heardOf } from './answers.ts';
import { dated, dateAt, dayWords, newPlan, planDays, workWords, type Days } from './days.ts';
import type { Job, WorkPlan } from './job.ts';
import type { Usual } from './price.ts';
import { comingOf } from './supply.ts';
import { plural } from './words.ts';

export type Settings = NonNullable<Usual['calendar']>;
export const calendarOf = (u: Usual): Settings => u.calendar ?? { off: [], crews: 1 };
/** One day of one job. `crew`: somebody has to be there; otherwise something dries, or water stands and is only looked at. */
export type OnDay = { date: string; words: string[]; crew: boolean };
export type Booked = {
  id: string; name: string; client: string; start: string | null; weekends: boolean; days: OnDay[]; first: string | null; last: string | null;
  /** From when water may run, where a shower waits for it. */ water: string | null; /** Work without a time: it takes longer than shown. */ missing: string[];
  /** Whether the client has said yes. */ firm: boolean; finished: string | null; coming: { to: string; what: string; need: string }[]; /** Tile that is painted or printed beforehand, and the day to begin. */ begin: { name: string; date: string }[];
};

/** What the calendar shows of a job; null when it has no work plan and nobody has agreed to it, or nothing is tiled in it. `usual` is taken where the job has no plan of its own. */
export function booked(job: Job, id = job.id, usual?: Usual): Booked | null {
  const firm = heardOf(job), finished = job.site.closing?.finished || null; if (!job.plan && !firm) return null;
  const plan = job.plan ?? newPlan(usual), p = planDays(job, plan, { bring: false }); if (!p.steps.length) return null;
  const start = dated(plan, p).start, days = start ? daysOf(p) : [], day = (t: number) => dateAt(start!, Math.floor(t / 24 + 1e-6));
  return {
    id, name: job.name, client: job.client, start: plan.start, weekends: plan.weekends, days, first: days[0]?.date ?? null, last: days.at(-1)?.date ?? null, water: start && p.ready[0] ? day(p.ready[0].until) : null,
    missing: p.steps.filter(s => s.hours === null).map(s => s.name.toLowerCase()), firm, finished,
    coming: comingOf(job).flatMap(o => o.need ? [{ to: o.to, what: o.lines > 1 ? `${o.what} and ${o.lines - 1} more` : o.what, need: o.need }] : []), begin: start ? p.workshop.flatMap(w => w.begin === null ? [] : [{ name: w.making.p.name, date: dateAt(start, w.begin) }]) : [],
  };
}
const daysOf = (p: Days): OnDay[] => p.days.flatMap(d => d.date === null ? [] : [{ date: d.date, words: d.work.length ? d.work.map(workWords) : ['Drying, nothing to do'], crew: d.work.some(w => w.step.task !== 'test') }]);

/** Jobs that take a crew's day: a finished one does not. */
const busy = (jobs: Booked[]): Map<string, Booked[]> => { const out = new Map<string, Booked[]>(); for (const j of jobs) if (!j.finished) for (const d of j.days) if (d.crew) out.set(d.date, [...out.get(d.date) ?? [], j]); return out; };
export type Clash = { from: string; to: string; jobs: Booked[] };
/** Days from `today` on where more jobs want somebody than there are crews. Days that follow each other with the same jobs are one line, also over a weekend or days off, but not over a day on which one of them only dries. */
export function clashes(jobs: Booked[], crews: number, today: string): Clash[] {
  const out: Clash[] = [];
  for (const [date, on] of [...busy(jobs)].filter(([d, on]) => d >= today && on.length > crews).sort(([a], [b]) => a.localeCompare(b))) {
    const last = out.at(-1); if (last && !on.some(j => j.days.some(d => d.date > last.to && d.date < date)) && last.jobs.length === on.length && on.every(j => last.jobs.includes(j))) last.to = date; else out.push({ from: date, to: date, jobs: on });
  }
  return out;
}

/** Whether work on it has begun: then it is no longer moved as a whole. */
export const begun = (j: Booked, today: string): boolean => j.first !== null && j.first <= today;
/** Which of the jobs that meet is asked to move: none that has begun; rather one without a yes, and of those the later one. Null where all have begun. */
export const mover = (c: Clash, today: string): Booked | null => c.jobs.filter(j => !begun(j, today)).sort((a, b) => +a.firm - +b.firm || b.first!.localeCompare(a.first!))[0] ?? null;

export const MOST = 400;
/** The first day from `from` on at which the whole job can be done without needing a crew that is at another one. Null: it has no times yet, or nothing is free for more than a year. */
export function firstFree(job: Job, others: Booked[], from: string, { crews, off }: Settings, usual?: Usual): string | null {
  const taken = busy(others.filter(j => j.id !== job.id)), full = (d: string) => (taken.get(d)?.length ?? 0) >= crews, plan: WorkPlan = withOff(job.plan ?? newPlan(usual), off);
  for (let d = 0; d < MOST; d++) {
    const start = dateAt(from, d); if (full(start) || off.includes(start) || !plan.weekends && [0, 6].includes(new Date(`${start}T00:00:00Z`).getUTCDay())) continue;
    const p = planDays(job, { ...plan, start }, { bring: false }); if (!p.timed || !p.days.length) return null;
    if (!daysOf(p).some(x => x.crew && full(x.date))) return start;
  }
  return null;
}

/** A few days it could begin, each at least a week after the one before: to ask the client, without moving anything. */
export function freeStarts(job: Job, others: Booked[], from: string, set: Settings, usual?: Usual, n = 3): string[] { const out: string[] = []; for (let at = from; out.length < n;) { const d = firstFree(job, others, at, set, usual); if (!d) break; out.push(d); at = dateAt(d, 7); } return out; }

/** A plan with these days off, and none others. */
export const withOff = ({ off: _, ...plan }: WorkPlan, off: string[]): WorkPlan => off.length ? { ...plan, off } : plan;
/** The job when these are the days off; the same one when nothing changes for it. A finished job stays as it was done, and one without a plan takes them when it gets one. */
export const jobWithOff = (job: Job, off: string[]): Job => !job.plan || job.site.closing?.finished || JSON.stringify(job.plan.off ?? []) === JSON.stringify(off) ? job : { ...job, plan: withOff(job.plan, off) };
export const isDay = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
/** Every day from one to another, at most a year. */
export const span = (from: string, to: string): string[] => Array.from({ length: Math.max(0, Math.min(366, Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1)) }, (_, i) => dateAt(from, i));
export const sorted = (days: string[]): string[] => [...new Set(days)].sort();
/** Days off as they are said: a week in one piece. */
export function spans(days: string[]): { from: string; to: string }[] { const out: { from: string; to: string }[] = []; for (const d of sorted(days)) { const last = out.at(-1); if (last && dateAt(last.to, 1) === d) last.to = d; else out.push({ from: d, to: d }); } return out; }

const nth = (year: number, month: number, weekday: number, n: number): string => { const first = new Date(Date.UTC(year, month, 1)).getUTCDay(), last = new Date(Date.UTC(year, month + 1, 0)); return new Date(n > 0 ? Date.UTC(year, month, 1 + (weekday - first + 7) % 7 + 7 * (n - 1)) : last.getTime() - ((last.getUTCDay() - weekday + 7) % 7) * 864e5).toISOString().slice(0, 10); };
/** The holidays most crews in the United States keep, on their own date also when that is a weekend. Offered, never set by themselves. */
export const holidays = (year: number): { date: string; name: string }[] => [
  { date: `${year}-01-01`, name: 'New Year’s Day' }, { date: nth(year, 4, 1, -1), name: 'Memorial Day' }, { date: `${year}-07-04`, name: 'Independence Day' }, { date: nth(year, 8, 1, 1), name: 'Labor Day' }, { date: nth(year, 10, 4, 4), name: 'Thanksgiving' }, { date: `${year}-12-25`, name: 'Christmas Day' },
];
/** Those of the year ahead. */
export const nextHolidays = (today: string): { date: string; name: string }[] => [+today.slice(0, 4), +today.slice(0, 4) + 1].flatMap(holidays).filter(h => h.date >= today && h.date < dateAt(today, 366));

/** A day in words, with its year when that is not the year it is now. */
export const dayIn = (d: string, today: string): string => `${dayWords(d)}${d.slice(0, 4) === today.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}`;
export const spanWords = ({ from, to }: { from: string; to: string }, today: string): string => from === to ? dayIn(from, today) : `${dayIn(from, today)} to ${dayIn(to, today)}`;
export const clashWords = (c: Clash, today: string): string => `${spanWords(c, today)}: ${c.jobs.map(j => j.name).join(' and ')} need somebody ${c.from === c.to ? 'on the same day' : 'on the same days'}`;

/** For the calendar of a phone or an office program (iCalendar, RFC 5545): an entry for each day of work that lasts all day. The first day of a job is always the same entry, whenever it is, so that taking the file in again moves it. Amounts of money are never in it. */
export function ics(jobs: Booked[], stamp: Date): string {
  const at = (d: string) => d.replaceAll('-', ''), text = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tile//Work calendar//EN', 'CALSCALE:GREGORIAN'], now = `${stamp.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
  const put = (uid: string, from: string, to: string, title: string, more: string) => out.push('BEGIN:VEVENT', `UID:${uid}@tile`, `DTSTAMP:${now}`, `SEQUENCE:${Math.floor(stamp.getTime() / 6e4)}`, `DTSTART;VALUE=DATE:${at(from)}`, `DTEND;VALUE=DATE:${at(dateAt(to, 1))}`, `SUMMARY:${text(title)}`, ...more ? [`DESCRIPTION:${text(more)}`] : [], 'TRANSP:OPAQUE', 'END:VEVENT');
  for (const j of jobs) {
    for (const [n, d] of j.days.filter(d => d.crew).entries()) put(`${j.id}-work-${n + 1}`, d.date, d.date, `${j.name}: ${d.words.join('; ')}`, [j.client, j.firm ? '' : 'The client has not said yes yet.'].filter(Boolean).join('\n'));
    if (j.water && !j.finished) put(`${j.id}-water`, j.water, j.water, `${j.name}: water may run in the shower`, '');
    for (const [n, o] of j.coming.entries()) put(`${j.id}-needed-${n + 1}`, o.need, o.need, `${j.name}: needed from ${o.to}`, o.what);
  }
  return [...out, 'END:VCALENDAR'].flatMap(folded).join('\r\n') + '\r\n';
}
/** Lines of at most 75 bytes, as the format wants; a sign of several bytes is not cut. */
function folded(line: string): string[] { const out: string[] = []; let now = '', size = 0; for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out.push(now); now = ' '; size = 1; } now += c; size += n; } return [...out, now]; }

/** The calendar in words, for a program: jobs by their first day, what clashes, who has no day yet. */
export function calendarWords(jobs: Booked[], set: Settings, today: string): string {
  const open = jobs.filter(j => !j.finished), iso = (d: string) => `${dayIn(d, today)} (${d})`, spell = ({ from, to }: { from: string; to: string }) => from === to ? iso(from) : `${iso(from)} to ${iso(to)}`, there = open.filter(j => j.first && j.last! >= today).sort((a, b) => a.first!.localeCompare(b.first!)), past = open.filter(j => j.last && j.last < today), none = open.filter(j => !j.first), hit = clashes(open, set.crews, today), off = spans(set.off.filter(d => d >= today));
  return [`CALENDAR from ${dayWords(today)}, ${today.slice(0, 4)} on, ${plural(set.crews, 'crew')}`, ...there.length ? [] : ['No job has days ahead of it.'], ...there.flatMap(j => [`- ${j.name} (${j.id}): ${spell({ from: j.first!, to: j.last! })}, ${plural(j.days.filter(d => d.crew).length, 'day')} with somebody there${begun(j, today) ? ', BEGUN' : ''}${j.water ? `, water from ${iso(j.water)}` : ''}${j.firm ? '' : '. The client has NOT said yes yet'}${j.missing.length ? `. LONGER than this: no time is entered for ${j.missing.join(', ')}` : ''}`, ...idle(j, today).map(s => `    drying, free for another job: ${spell(s)}`), ...j.begin.map(b => `    ${b.name}: begin the tile by ${iso(b.date)}`), ...j.coming.map(o => `    needed ${iso(o.need)} from ${o.to}: ${o.what}`)]),
    ...hit.map(c => `CLASH: ${spell(c)}: ${c.jobs.map(j => j.name).join(' and ')} need somebody ${c.from === c.to ? 'on the same day' : 'on the same days'}.`), ...hit.length ? ['Look for other days with “ask”, then move one with “start”, or say how many crews there are. Ask the user which job may move; one that has begun stays.'] : [],
    ...past.map(j => `PAST: ${j.name} (${j.id}) should have been done on ${iso(j.last!)} and is not marked as finished.`),
    ...none.map(j => `NO DAYS: ${j.name} (${j.id}) ${j.start === null ? 'has no first day' : 'has no times for its work, so its days are not known'}.`), `Days off: ${off.length ? off.map(spell).join('; ') : 'none kept'}.`].join('\n');
}
/** Working days from `today` on, between the first and the last of a job, on which nothing is to be done there. */
export const idle = (j: Booked, today: string): { from: string; to: string }[] => spans(j.days.filter(d => !d.crew && d.date >= today).map(d => d.date));
