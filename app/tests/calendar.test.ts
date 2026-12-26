// The calendar over all jobs: days off move the work, two jobs on one day are named, the first free day meets nobody, and the file for a phone can be read by one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { begun, booked, calendarWords, clashes, firstFree, freeStarts, holidays, ics, idle, jobWithOff, mover, nextHolidays, span, spans, withOff } from '../src/core/calendar.ts';
import { dateAt, newPlan, planDays, TASK_WORDS, tasksOf, withTime } from '../src/core/days.ts';
import { readJob, writeJob, type Job, type WorkPlan } from '../src/core/job.ts';
import { learn, noUsual, readUsual, writeUsual } from '../src/core/price.ts';
import { clientPlan, daysToClient, planSection } from '../src/install/daySheet.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { speak } from '../src/install/spanish.ts';

/** The kitchen with hours for all its work: a few days. */
function kitchen(id: string, start: string | null, more: Partial<WorkPlan> = {}): Job {
  const job = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')); let plan: WorkPlan = { ...newPlan(), start };
  for (const [task, amount] of tasksOf(job)) plan = withTime(plan, task, TASK_WORDS[task].by === 'area' ? amount! : 4);
  return { ...job, id, name: `Kitchen ${id}`, client: `Client ${id}`, plan: { ...plan, ...more } };
}
const see = (j: Job) => booked(j)!;

test('nobody works on a day off, and the job ends later for it', () => {
  const plain = see(kitchen('a', '2026-12-28')), off = ['2026-12-31', '2027-01-01'], away = see(kitchen('a', '2026-12-28', { off })); assert.equal(plain.first, '2026-12-28'); assert.ok(plain.last! >= '2026-12-31', plain.last!);
  assert.ok(away.days.every(d => !off.includes(d.date))); assert.ok(away.last! > plain.last!); const j = kitchen('a', '2026-12-28', { off }); assert.deepEqual(readJob(writeJob(j)).plan, j.plan);
  assert.match(planSection(j, j.plan!), /Days off, on which nobody works: Thursday, December 31; Friday, January 1\./); assert.match(clientPlan(j, j.plan!), /Days off, on which nobody works/); assert.ok(!planSection(kitchen('a', '2026-12-28'), kitchen('a', '2026-12-28').plan!).includes('Days off'));
  assert.match(speak(planSection(j, j.plan!), j, 'es').html, /Días libres, en los que nadie trabaja: jueves 31 de diciembre; viernes 1 de enero\./);
  assert.equal(planDays(kitchen('a', null, { off })).days[0].date, null, 'without a first day there are no dates to be off on');
});
test('days off go into the jobs that are still open, and into the next plan', () => {
  const j = kitchen('a', '2026-12-28'), off = ['2027-01-01']; assert.deepEqual(jobWithOff(j, off).plan!.off, off); assert.equal(jobWithOff(jobWithOff(j, off), off).plan!.off, off); assert.ok(!('off' in jobWithOff(jobWithOff(j, off), []).plan!));
  const done = { ...j, site: { ...j.site, closing: { finished: '2026-12-30', promise: '' } } }; assert.equal(jobWithOff(done, off), done); const { plan: _, ...bare } = j; assert.equal(jobWithOff(bare as Job, off), bare);
  const usual = { ...noUsual(), calendar: { off, crews: 2 } }; assert.deepEqual(readUsual(writeUsual(usual)), usual); assert.deepEqual(newPlan(usual).off, off); assert.ok(!('off' in newPlan())); assert.deepEqual(learn(usual, j.offer).calendar, usual.calendar); assert.deepEqual(withOff({ ...j.plan!, off }, []), j.plan);
});
test('two jobs on the same day are named once for all days they share, unless there are two crews', () => {
  const a = see(kitchen('a', '2027-01-07')), b = see(kitchen('b', '2027-01-08')), all = [a, b], hit = clashes(all, 1, '2026-12-26'); assert.equal(hit.length, 1); assert.equal(hit[0].from, '2027-01-08'); assert.deepEqual(hit[0].jobs, all); assert.ok(hit[0].to <= a.last!);
  assert.deepEqual(clashes(all, 2, '2026-12-26'), []); assert.deepEqual(clashes(all, 1, '2027-03-01'), []); assert.deepEqual(clashes([{ ...a, finished: '2027-01-07' }, b], 1, '2026-12-26'), []);
});
test('the first free day keeps the whole job clear of the others, of weekends and of days off', () => {
  const a = see(kitchen('a', '2027-01-04')), job = kitchen('b', null), set = { crews: 1, off: [] as string[] }, start = firstFree(job, [a], '2027-01-02', set)!; const at = see({ ...job, plan: { ...job.plan!, start } });
  assert.ok(start > '2027-01-04'); assert.deepEqual(clashes([a, at], 1, '2027-01-01'), []); for (let d = '2027-01-04'; d < start; d = dateAt(d, 1)) if (![0, 6].includes(new Date(d).getUTCDay())) assert.ok(clashes([a, see({ ...job, plan: { ...job.plan!, start: d } })], 1, '2027-01-01').length, `${d} was free`);
  assert.equal(firstFree(job, [a], '2027-01-02', { ...set, crews: 2 }), '2027-01-04'); assert.equal(firstFree(job, [], '2027-01-02', { crews: 1, off: ['2027-01-04', '2027-01-05'] }), '2027-01-06'); assert.equal(firstFree(kitchen('a', '2027-01-04'), [a], '2027-01-04', set), '2027-01-04', 'a job is not in its own way');
  assert.equal(firstFree({ ...job, plan: newPlan() }, [a], '2027-01-04', set), null, 'without times nobody knows');
});
test('what is not planned is said, not left out', () => {
  const job = kitchen('a', '2027-01-04'), { plan: _, ...bare } = job; assert.equal(booked(bare as Job), null); const slow = see({ ...job, plan: { ...newPlan(), start: '2027-01-04' } }); assert.equal(slow.first, null); assert.ok(slow.missing.length);
  const text = calendarWords([see(job), slow, see({ ...kitchen('b', '2027-01-05') }), see(kitchen('old', '2026-11-02'))], { crews: 1, off: ['2027-01-01'] }, '2026-12-26');
  assert.match(text, /^CALENDAR from Saturday, December 26, 2026 on, 1 crew\n/); assert.match(text, /Kitchen a \(a\): Monday, January 4, 2027 \(2027-01-04\) to [^\n]*NOT said yes yet/); assert.match(text, /CLASH: Tuesday, January 5, 2027 \(2027-01-05\)/); assert.match(text, /NO DAYS: Kitchen a \(a\) has no times/); assert.match(text, /PAST: Kitchen old/); assert.match(text, /Days off: Friday, January 1, 2027 \(2027-01-01\)\./);
});
test('holidays by their rule, and a span of days in one piece', () => {
  assert.deepEqual(holidays(2027).map(h => h.date), ['2027-01-01', '2027-05-31', '2027-07-04', '2027-09-06', '2027-11-25', '2027-12-25']); assert.deepEqual(holidays(2026).map(h => h.date).slice(1, 5), ['2026-05-25', '2026-07-04', '2026-09-07', '2026-11-26']);
  assert.equal(nextHolidays('2026-12-26')[0].date, '2027-01-01'); assert.equal(nextHolidays('2026-12-26').length, 6); assert.deepEqual(spans(['2027-01-05', '2027-01-03', '2027-01-04', '2027-01-09']), [{ from: '2027-01-03', to: '2027-01-05' }, { from: '2027-01-09', to: '2027-01-09' }]); assert.deepEqual(span('2027-01-05', '2027-01-04'), []);
});
test('the file for a phone: a day for each day of work, short lines, no price', () => {
  const j = { ...kitchen('a', '2027-01-07'), name: 'Müller, küche; oben' }, b = see(j), text = ics([b], new Date('2026-12-26T12:00:00Z')); assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.endsWith('END:VCALENDAR\r\n')); assert.equal(text.split('BEGIN:VEVENT').length - 1, b.days.filter(d => d.crew).length); assert.ok(b.days.length > b.days.filter(d => d.crew).length || !idle(b, '2026-12-26').length);
  assert.ok(text.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)); assert.match(text.replaceAll('\r\n ', ''), /SUMMARY:Müller\\, küche\\; oben: /); assert.match(text, /DTSTART;VALUE=DATE:20270107\r\nDTEND;VALUE=DATE:20270108/); assert.ok(!text.includes('$')); assert.equal(new Set(text.match(/UID:[^\r]*/g)).size, text.match(/UID:/g)!.length);
});
test('the client reads the days in the proposal: only days with work count, and nothing while a time is missing', () => {
  const j = kitchen('a', '2027-01-02'), p = planDays(j), n = p.days.filter(d => d.work.length).length, says = daysToClient(j)!; assert.match(says, new RegExp(`^${n} working days, starting Monday, January 4, done `), says); assert.match(proposalHtml(j, 'today'), /<h2>When<\/h2><p data-when="">\d+ working days, starting Monday, January 4/);
  assert.match(daysToClient(kitchen('a', null))!, /with the first day still to be agreed$/); const open = { ...j, plan: { ...j.plan!, times: j.plan!.times.slice(1) } }; assert.equal(daysToClient(open), null); assert.ok(!proposalHtml(open, 'today').includes('<h2>When')); assert.ok(!proposalHtml({ ...j, plan: undefined }, 'today').includes('<h2>When'));
});
test('a job that has begun is not asked to move, and a client who said yes only when nobody else can', () => {
  const a = see(kitchen('a', '2027-01-04')), b = see(kitchen('b', '2027-01-05')), [hit] = clashes([a, b], 1, '2027-01-01'); assert.ok(begun(a, '2027-01-04') && !begun(a, '2027-01-03'));
  assert.equal(mover(hit, '2027-01-01'), b); assert.equal(mover({ ...hit, jobs: [a, { ...b, firm: true }] }, '2027-01-01'), a); assert.equal(mover({ ...hit, jobs: [a, { ...b, firm: true }] }, '2027-01-04')!.id, 'b'); assert.equal(mover(hit, '2027-01-05'), null);
});
test('days to ask a client about are a week or more apart, and all free', () => {
  const a = see(kitchen('a', '2027-01-04')), job = kitchen('b', null), days = freeStarts(job, [a], '2027-01-02', { crews: 1, off: [] }); assert.equal(days.length, 3); assert.equal(days[0], firstFree(job, [a], '2027-01-02', { crews: 1, off: [] }));
  for (const [n, d] of days.entries()) { if (n) assert.ok(d >= dateAt(days[n - 1], 7)); assert.deepEqual(clashes([a, see({ ...job, plan: { ...job.plan!, start: d } })], 1, '2027-01-01'), []); } assert.deepEqual(freeStarts({ ...job, plan: newPlan() }, [a], '2027-01-02', { crews: 1, off: [] }), []);
});
test('a moved job keeps its entries in the phone, so that taking the file in again moves them', () => {
  const ids = (start: string) => ics([see(kitchen('a', start))], new Date('2026-12-26T12:00:00Z')).match(/UID:[^\r]*work[^\r]*/g); assert.deepEqual(ids('2027-01-04'), ids('2027-02-01')); assert.match(ics([see(kitchen('a', '2027-01-04'))], new Date('2026-12-26T12:00:00Z')), /SEQUENCE:\d+\r\n/);
});
