// The work plan: days worked out by hand, waiting times against the catalog, and nothing said that was not entered or read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { dayWords, newPlan, paceOf, planDays, daysLine, speedFrom, speedOf, TASK_WORDS, tasksOf, withTime, type Task } from '../src/core/days.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { readJob, writeJob, type Build, type Job, type WorkPlan } from '../src/core/job.ts';
import { describeChanges } from '../src/core/changes.ts';
import { learn, noUsual, readUsual, writeUsual } from '../src/core/price.ts';
import { asMaterial } from '../src/core/products.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { WAITS } from '../src/core/waits.ts';
import { clientPlanHtml, packageHtml, planHtml } from '../src/install/package.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';
import { hoursIn, waitsFile } from '../tools/build-waits.ts';

const all = catalog(), sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const plan = (start: string | null, times: Partial<Record<Task, number>>, more: Partial<WorkPlan> = {}): WorkPlan => Object.entries(times).reduce((p, [t, v]) => withTime(p, t as Task, TASK_WORDS[t as Task].by === 'area' ? v * SQFT_MM2 : v), { ...newPlan(), start, ...more });
/** 120 x 120 in of wall tile, 100 sq ft, in a mortar and a grout of the catalog. */
function wall(mortar: string, grout: string): Job {
  const job = startedJob('t', 'T', 'in'), get = (id: string, as: string) => { const p = all.products.find(x => x.id === id)!; return { ...asMaterial(all, p, p.items[0], as) }; };
  const laid = layTile({ ...job, surfaces: [newSurface('s', 'Wall', 'wall', inches(120), inches(120))] }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job;
  return { ...laid, materials: [...laid.materials, get(mortar, 'm'), get(grout, 'g')], layers: laid.layers.map(l => ({ ...l, mortar: 'm', grout: 'g' })) };
}
const days = (job: Job, p: WorkPlan) => planDays(job, p).days.map(d => [d.date ?? d.number, d.work.map(w => w.step.task).join(' ')]);

test('waiting times are the ones in the catalog, the longest a sheet names', () => {
  assert.equal(readFileSync(new URL('../src/core/waits.ts', import.meta.url), 'utf8'), waitsFile(), 'run node tools/build-waits.ts');
  assert.equal(hoursIn('16 to 24 hours'), 24); assert.equal(hoursIn('1.5-2 days'), 48); assert.equal(hoursIn('16 hours above 70 F, 72 hours at 60 to 70 F'), 72); assert.equal(hoursIn('90 minutes'), 1.5); assert.equal(hoursIn('when clear'), null);
  assert.deepEqual(WAITS['mapei-ultraflex-lft'], { groutWall: [16, 'Grout walls after 8 to 16 hours'], groutFloor: [24, 'Grout floors after 24 hours'] }); assert.equal(WAITS['laticrete-3701-mortar-bed'].coverLiquid![0], 72); assert.equal(WAITS['laticrete-3701-mortar-bed'].cover![0], 12);
});

test('100 sq ft of wall, counted out by hand on a calendar', () => {
  // VersaBond: 24 hours before grout. Two days at 50 sq ft end on Friday at the end of work, so grout could go in on Saturday evening.
  const job = wall('custom-versabond', 'custom-prism'), times = { prep: 0, walls: 50, grout: 100, seal: 2, finish: 0 };
  assert.deepEqual([...tasksOf(job)].map(([t, n]) => [t, n && Math.round(n / SQFT_MM2)]), [['prep', null], ['walls', 100], ['grout', 100], ['seal', null], ['finish', null]]);
  assert.deepEqual(days(job, plan('2027-01-07', times)), [['2027-01-07', 'walls'], ['2027-01-08', 'walls'], ['2027-01-11', 'grout'], ['2027-01-12', 'seal']]);
  assert.equal(dayWords('2027-01-07'), 'Thursday, January 7');
  assert.deepEqual(days(job, plan('2027-01-07', times, { weekends: true })), [['2027-01-07', 'walls'], ['2027-01-08', 'walls'], ['2027-01-09', ''], ['2027-01-10', 'grout'], ['2027-01-11', 'seal']]);
  assert.deepEqual(days(job, plan(null, times)), [[1, 'walls'], [2, 'walls'], [3, ''], [4, 'grout'], [5, 'seal']], 'without a date no day is free');
  assert.deepEqual(days(job, plan('2027-01-09', times))[0], ['2027-01-11', 'walls'], 'a first day on a Saturday is Monday');
  // Twice as fast: the walls end at the end of day 1. Half as long a day takes the same days at a speed for each day.
  assert.deepEqual(days(job, plan(null, { ...times, walls: 100 })), [[1, 'walls'], [2, ''], [3, 'grout'], [4, 'seal']]); assert.deepEqual(days(job, plan(null, times, { hours: 4 })).length, 5);
  // A rapid mortar: 3 to 4 hours, so grout begins the next morning; 20 days for the walls at 5 sq ft.
  assert.deepEqual(days(wall('laticrete-tri-lite-rapid', 'custom-prism'), plan(null, times)), [[1, 'walls'], [2, 'walls'], [3, 'grout'], [4, 'seal']]); assert.equal(days(job, plan(null, { ...times, walls: 5 })).filter(d => d[1] === 'walls').length, 20);
  // This grout asks for more than the mortar does.
  const slow = planDays(wall('custom-versabond', 'custom-polyblend-plus-nonsanded'), plan(null, times)).steps.find(s => s.task === 'grout')!; assert.deepEqual(slow.after.map(w => w.hours), [48, 24]); assert.match(slow.after[0].says, /24-48 hours/); assert.ok(slow.after.every(w => w.source));
});

test('what was not entered or not read is said, never filled in', () => {
  const job = wall('custom-versabond', 'custom-prism'), none = planDays(job, newPlan());
  assert.deepEqual(none.missing, ['prep', 'walls', 'grout', 'seal', 'finish']); assert.match(daysLine(newPlan(), none), /^At least /); assert.ok(none.steps.every(s => s.hours === null));
  assert.match(planHtml(job, newPlan(), 'today'), /No time is entered for: tear out and prepare, set wall tile/); assert.match(clientPlanHtml(job, newPlan(), 'today'), /not set yet/);
  const plain = startedJob('t', 'T', 'in'), stand = layTile({ ...plain, surfaces: [newSurface('s', 'Wall', 'wall', 1000, 1000)] }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job, open = planDays(stand, newPlan()).open.join(' ');
  assert.match(open, /no mortar is chosen/); assert.match(open, /not a real product yet/);
  assert.match(planDays(wall('custom-versabond', 'custom-polyblend-plus-nonsanded'), newPlan()).open.join(' '), /as we read it, names no time before anyone steps on it/);
  assert.deepEqual(planDays(plain, newPlan()).days.length > 0, false); assert.ok(!packageHtml(job, 'today').includes('data-plan')); assert.ok(packageHtml({ ...job, plan: plan('2027-01-07', { walls: 50 }) }, 'today').includes('data-plan'));
});

test('a shower waits for its bed, its water test and its grout, in every system', () => {
  const times = plan('2027-01-07', { prep: 6, recess: 6, boards: 200, bed: 5, wet: 150, test: 24, mat: 200, walls: 50, tops: 20, 'wet-floors': 30, floors: 60, grout: 150, seal: 3, stone: 100, finish: 5 });
  for (const [system, pan, bed, flood] of [['schluter', 'tray', null, 24], ['custom', 'mortar', 2, 12], ['laticrete', 'mortar', null, 24], ['mapei', 'mortar', null, 12]] as [Build['system'], Build['pan'], number | null, number][]) {
    const start = sample('walk-in-shower'), job = assemble(start, all, { ...startBuild(start), system, pan }).job, p = planDays(job, times), step = (t: Task) => p.steps.find(s => s.task === t)!;
    assert.deepEqual(p.missing, [], system); assert.equal(step('test').after[0].hours, flood, system); assert.ok(step('test').from >= step('wet').to + flood - 1e-6); assert.ok(step('test').to >= step('test').from + 24 - 1e-6); assert.ok(step('walls').from >= step('test').to - 1e-6);
    if (bed) assert.equal(step('wet').after[0].hours, bed);
    // Its marble is sealed 48 hours after the grout, and the sealer keeps the water out for another 24.
    assert.ok(step('stone').from >= step('grout').to + 48 - 1e-6, system); assert.equal(p.ready.find(r => /Keep dry 24 hours/.test(r.says))!.until, step('stone').to + 24, system);
    for (const [i, s] of p.steps.entries()) { assert.ok(s.after.every(w => s.from >= w.until - 1e-6), `${system}: ${s.name} waits`); if (i) assert.ok(s.from >= p.steps[i - 1].to - 1e-6); assert.ok(s.from % 24 >= 8 - 1e-6 && s.from % 24 < 16); }
    // Hours of work on the calendar are the hours that the speeds come to.
    for (const s of p.steps) if (s.task !== 'test') { let h = 0; for (const d of p.days) h += Math.max(0, Math.min(s.to, d.at * 24 + 16) - Math.max(s.from, d.at * 24 + 8)); assert.ok(Math.abs(h - s.hours!) < 1e-6, `${system}: ${s.name}`); }
    assert.ok(p.days.every(d => ![0, 6].includes(new Date(d.date!).getUTCDay()))); const names = p.days.flatMap(d => d.bring.map(b => b.name)); assert.ok(names.some(n => /12 x 24/.test(n)));
    assert.ok(job.parts.filter(x => x.count > 0 && !x.counts).every(x => names.includes(x.name)), `${system}: every part comes on some day`);
  }
  const job = { ...sample('hill-country-shower'), plan: times }, p = planDays(job, times), client = clientPlanHtml(job, times, 'today');
  assert.match(client, /keep water out of the shower until/); assert.match(client, /Setting tile/); assert.doesNotMatch(client, /ALL-SET|sq ft a day/); assert.ok(p.days[0].bring.some(b => /rough valve/.test(b.name))); assert.ok(p.days.some(d => d.bring.some(b => /^ALL-SET/.test(b.name) && /\d bags? for [\d.]+ sq ft/.test(b.amount)))); assert.ok(p.days.at(-1)!.bring.some(b => /shower door/.test(b.name)));
});

test('the plan is kept in the job, and the speeds for the next one', () => {
  const job = { ...wall('custom-versabond', 'custom-prism'), plan: plan('2027-01-07', { prep: 3, walls: 50, test: 24 }) }; assert.deepEqual(readJob(writeJob(job)).plan, job.plan);
  assert.throws(() => readJob(writeJob({ ...job, plan: { ...job.plan, hours: 30 } })), /hours/);
  assert.deepEqual(describeChanges({ ...job, plan: undefined }, job), ['Work plan: started']); assert.deepEqual(describeChanges(job, { ...job, plan: { ...job.plan, start: '2027-01-08' } }), ['Work plan: starts 2027-01-08']);
  const pace = paceOf(job.plan, { weekends: true, hours: 6, times: [{ task: 'floors', value: 5 }] }); assert.deepEqual(pace.times.map(t => t.task), ['test', 'walls', 'floors']); assert.equal(pace.hours, 8);
  const usual = readUsual(writeUsual({ ...noUsual(), pace })); assert.deepEqual(usual.pace, pace); assert.deepEqual(learn(usual, job.offer).pace, pace, 'keeping rates leaves speeds'); assert.equal(readUsual(writeUsual(noUsual())).pace, undefined);
  assert.deepEqual(newPlan(usual), { start: null, ...pace }); assert.equal(speedOf(speedFrom(62.5, 'in'), 'in'), 62.5); assert.equal(speedOf(speedFrom(6, 'mm'), 'mm'), 6);
});

test('real stone is sealed when its grout has dried as long as the sealer asks', () => {
  // The rose bath: about 83 sq ft of marble without its joints of 1/8 in. 186.5 sq ft of grout at 200 a day are 7.46 hours; they end at 2:22 in the afternoon of the fifth day, and the stone is sealed from the same hour two days later, although the caulk was done long before.
  const job = sample('rose-wall-bath'), times = { prep: 0, mat: 100, walls: 100, floors: 100, grout: 200, seal: 2, stone: 100, finish: 0 }, p = planDays(job, plan('2027-01-04', times, { weekends: true })), step = (t: Task) => p.steps.find(s => s.task === t)!;
  assert.deepEqual(step('stone').after.map(w => [w.hours, w.says.split(': ')[1]]), [[48, 'Seal new work after 48 hours']]); assert.match(step('stone').after[0].source, /^Aqua Mix/); assert.ok(Math.abs(step('grout').to - (4 * 24 + 14.37)) < 0.02); assert.ok(Math.abs(step('stone').from - (6 * 24 + 14.37)) < 0.02); assert.ok(step('seal').to < step('stone').from - 24);
  assert.ok(Math.abs(tasksOf(job).get('stone')! / SQFT_MM2 - 82.8) < 1); assert.ok(step('stone').bring.some(b => /Sealer/.test(b.name))); assert.ok(!step('grout').bring.some(b => /Sealer’?'?s Choice/.test(b.name))); assert.match(p.open.join(' '), /our own choice/);
  assert.ok(!tasksOf({ ...job, parts: job.parts.filter(x => x.role !== 'sealer') }).has('stone'), 'without a sealer there is nothing to do'); assert.ok(!tasksOf(sample('kitchen-backsplash')).has('stone'));
});
