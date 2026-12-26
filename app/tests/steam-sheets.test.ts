// Steam showers and showers without a curb on the installer's papers: tape in place of sealant, what the makers ask for with steam, the wait before it,
// and the floor at the entrance as a task of its own. Lengths and days are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { bases } from '../src/core/base.ts';
import { daysLine, newPlan, planDays, TASK_WORDS, tasksOf, withTime } from '../src/core/days.ts';
import { readJob, writeJob, type Build, type Job, type Task, type WorkPlan } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { withSteam } from '../src/core/steam.ts';
import { inches } from '../src/core/units.ts';
import { runRows, wetPlan } from '../src/core/wet.ts';
import { baseSection } from '../src/install/baseSheet.ts';
import { clientPlan, planGaps, planSection } from '../src/install/daySheet.ts';
import { orderSection } from '../src/install/orderSheet.ts';
import { packageHtml, planHtml, wetHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { wetLines, wetSection, wetSteps } from '../src/install/wetSheet.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), FT = 304.8;
/** 48 x 48 in inside and 8 ft high, with a level ceiling and a drain in the middle. */
function shower(build: Partial<Build>, { steam = true, ...more }: Partial<Shower> & { steam?: boolean } = {}): Job {
  const start = startedJob('steam', 'Steam', 'in'), made = buildShower({ ...newShower('in', 2), width: inches(48), depth: inches(48), height: inches(96), curb: null, drain: { type: 'point', fromLeft: inches(24), fromBack: inches(24), size: inches(4) }, ceiling: { towards: null, perFoot: 0 }, ...more }); assert.deepEqual(made.problems, []);
  const bare: Job = { ...start, surfaces: made.surfaces, layers: made.surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, s.name, s.id, s.type === 'floor' ? 'sand-matte-12x12' : 'white-gloss-3x6')) }, job = withSteam(bare, steam);
  return assemble(job, c, { ...startBuild(job), walls: 'studs', floor: 'wood', ...build }).job;
}
const sum = (job: Job, kind: string) => runRows(wetPlan(job)).filter(r => r.kind === kind).reduce((t, r) => t + r.length, 0) / FT, near = (a: number, b: number, by = 0.15) => assert.ok(Math.abs(a - b) < by, `${a}, not ${b}`);

test('HYDRO BAN Board: tape on every joint, no sealant, in the drawing, the steps and on the buying list', () => {
  const wide = { width: inches(60) }, job = shower({ system: 'laticrete' }, wide), p = wetPlan(job), steps = wetSteps(job, p).join('\n'), of = (id: string) => job.parts.filter(x => x.product === id && x.count > 0), TAPE = 'laticrete-hydro-ban-sheet-tape';
  assert.ok(p.steam); assert.ok(p.runs.length && p.runs.every(r => r.by === 'band')); assert.equal(p.rule!.band, 'HYDRO BAN Sealing Tape'); assert.deepEqual(of('laticrete-hydro-ban-adhesive-sealant'), []);
  // Floor to three walls 4 + 5 + 4 ft, two upright corners of 8 ft, and the ceiling to the same three walls.
  near(sum(job, 'inside'), 13 + 16 + 13);
  assert.match(steps, /only the tape in fortified thin-set is allowed.*page 3/); assert.match(steps, /Seal the boards with HYDRO BAN Sealing Tape/); assert.doesNotMatch(steps, /with the sealant their maker names/); assert.match(steps, /Shower ceiling: sealed like the walls.*every 6 in.*16 in apart.*7\.5 lb/); assert.match(steps, /Drain Collar is not for steam/); assert.ok(steps.indexOf('Set the ready corners first') < steps.indexOf('Seal the boards with')); assert.match(steps, /two sheets do not agree there: ask LATICRETE/);
  // The tape of the seams, screws and edges is a part that follows the drawing: its length on the sheet, with the waste, in rolls of 5 or 30 m.
  const [part] = of(TAPE), rest = p.runs.filter(r => r.kind !== 'inside' && !r.entrance).reduce((t, r) => t + r.length, 0) * (1 + job.rules.wastePercent / 100); assert.ok(part.sku === '9455-0516-2' || part.sku === '9455-0598-2'); assert.equal(part.count, Math.ceil(rest / part.counts!.per));
  assert.ok(job.materials.some(m => m.product === TAPE)); assert.ok(job.parts.some(x => x.role === 'band-mortar' && x.count > 0));
  // The same shower without steam keeps the sealant.
  const dry = shower({ system: 'laticrete' }, { ...wide, steam: false }), q = wetPlan(dry); assert.ok(!q.steam); assert.ok(q.runs.some(r => r.by === 'sealant')); assert.ok(dry.parts.some(x => x.product === 'laticrete-hydro-ban-adhesive-sealant' && x.count > 0)); assert.ok(!dry.parts.some(x => x.product === TAPE)); assert.doesNotMatch(wetSection(dry), /steam/i);
});

test('each maker’s sheet: its strips are laid out, and what is missing or not read is named', () => {
  const lat = shower({ system: 'laticrete', walls: 'concrete' }), l = wetPlan(lat); assert.equal(l.sheets.length, 1); assert.deepEqual(l.sheets[0].roll, [10000, 1000]); assert.match(wetSteps(lat, l).join('\n'), /V-notch/); assert.match(wetSteps(lat, l).join('\n'), /What the maker asks for overhead was not read/);
  const cus = shower({ system: 'custom' }), q = wetPlan(cus); assert.equal(q.rule!.band, 'RedGard Seam Tape'); assert.match(wetLines(cus, q).join('\n'), /RedGard Seam Tape, ready corners.*not in the catalog/); assert.ok(!cus.materials.some(m => /Seam Tape/.test(m.name)));
  const s = shower({ system: 'schluter' }), html = wetSection(s); assert.match(html, /KERDI-DS/); assert.match(html, /Nothing was read about steam on: .*KERDI-BAND/); assert.match(html, /plans no steam generator/);
  const m = shower({ system: 'mapei' }), t = wetSection(m); assert.match(t, /Nothing was read about steam on: .*AquaDefense/);
  // A liquid under steam is told how thick, a ruled out one that it is.
  const red = shower({ system: 'custom', picks: [{ role: 'membrane', product: 'custom-redgard', item: 'LQWAF3' }] }); assert.match(wetSteps(red, wetPlan(red)).join('\n'), /For steam: .*30 mils thick when dry/);
});

const paced = (job: Job, more: Partial<Record<Task, number>> = {}): Job => { let plan: WorkPlan = { ...newPlan(), start: '2027-01-04', weekends: true }; for (const t of tasksOf(job).keys()) plan = withTime(plan, t, more[t] ?? (TASK_WORDS[t].by === 'area' ? 1e10 : 1)); return { ...job, plan }; };
test('steam waits as long as the grout says, and an unread sealant is asked about', () => {
  const job = paced(shower({ system: 'laticrete', groutLine: 'laticrete-permacolor-select' }), { grout: 1e7, seal: 2 }), p = planDays(job, job.plan), grout = p.steps.find(s => s.task === 'grout')!;
  assert.equal(p.steam.length, 1); assert.equal(p.steam[0].hours, 14 * 24); assert.equal(p.steam[0].until, grout.to + 336); assert.match(p.steam[0].says, /steam room after 14 days/);
  assert.ok(p.open.some(t => /LATASIL.*names no time before steam is first used: ask its maker/.test(t)), p.open.join('\n')); assert.match(daysLine(job.plan!, p), /Steam from /);
  assert.match(planSection(job, job.plan!), /Fill pool or use steam room after 14 days/); assert.match(clientPlan(job, job.plan!), /do not turn on the steam before/);
  // The tape is there when the shower is made waterproof, not when tile is set.
  assert.ok(p.steps.every(s => s.task === 'wet' || !s.bring.some(b => /Sealing Tape/.test(b.name))));
  // A grout whose sheet is silent gives no day, only the question.
  const quiet = shower({ system: 'schluter' }), q = planDays(quiet, newPlan()); assert.deepEqual(q.steam, []); assert.ok(q.open.some(t => /before steam is first used/.test(t))); assert.doesNotMatch(daysLine(newPlan(), q), /Steam/);
  const dry = shower({ system: 'laticrete' }, { steam: false }), d = planDays(dry, newPlan()); assert.deepEqual(d.steam, []); assert.ok(!d.open.some(t => /steam/.test(t)));
});

test('the floor at the entrance is a task before boards, tray and tile, open until it is decided', () => {
  const job = shower({ system: 'schluter' }, { steam: false }), tasks = [...tasksOf(job).keys()], p = planDays(job, newPlan()), html = planSection(job, newPlan());
  assert.ok(tasks.includes('recess')); assert.ok(tasks.indexOf('recess') < tasks.indexOf('boards')); assert.equal(tasks.indexOf('recess'), tasks.indexOf('prep') + 1); assert.ok(planGaps(p)[0].includes('bring the floors level at the shower entrance'));
  assert.match(html, /data-recess.*whoever designs the framing.*before tray, boards and tile/s); assert.match(orderSection(job, job.surfaces.map((surface, i) => ({ surface, number: i + 1 }))), /data-recess/); assert.doesNotMatch(html.replace(/without a curb|has no curb/g, ''), /curb/i);
  const set: Job = { ...job, entry: { floor: 'joists-lower', note: 'agreed with Ann on Friday', membrane: inches(24) } }; assert.deepEqual(readJob(writeJob(set)), set);
  assert.match(planSection(set, newPlan()), /as written down: joists lowered or cut down, agreed with Ann on Friday/); assert.match(wetLines(set, wetPlan(set)).join('\n'), /Membrane past the entrance: 24 in into the room/); assert.ok(!wetPlan(set).problems.some(t => /How far does/.test(t)));
  assert.match(wetLines({ ...set, entry: { ...set.entry!, membrane: 'whole' } }, wetPlan(set)).join('\n'), /the whole floor of the room/); assert.throws(() => readJob(writeJob({ ...set, entry: { ...set.entry!, membrane: 0 } })), /membrane/);
  const curb = shower({ system: 'schluter' }, { steam: false, curb: newShower('in', 2).curb }); assert.ok(!tasksOf(curb).has('recess')); assert.doesNotMatch(planSection(curb, newPlan()), /data-recess/);
});

test('the arrow of the fall points to a drain at the side, with a curb too', () => {
  for (const [along, sign] of [['left', -1], ['right', 1]] as const) {
    const job = shower({ system: 'schluter' }, { steam: false, curb: newShower('in', 2).curb, drain: { type: 'linear', along, length: inches(43), width: inches(2.5) } }), [b] = bases(job); assert.ok(b.curb); assert.ok(along === 'left' ? b.drain!.at[0] < b.size[0] / 2 : b.drain!.at[0] > b.size[0] / 2);
    const m = /data-fall=""[^>]* d="M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/.exec(baseSection(job))!.slice(1).map(Number); assert.equal(Math.sign(m[2] - m[0]), sign, along); assert.equal(m[1], m[3]);
  }
});

test('all of it in Spanish', () => {
  for (const system of ['schluter', 'laticrete', 'custom', 'mapei'] as const) {
    const job = paced(shower({ system })); for (const html of [packageHtml(job, 'December 25, 2026'), wetHtml(job, 'December 25, 2026'), planHtml(job, job.plan!, 'December 25, 2026')]) assert.deepEqual(speak(html, job, 'es').left, [], system);
  }
  const more: Job[] = [shower({ system: 'laticrete', walls: 'concrete' }), shower({ system: 'custom', picks: [{ role: 'membrane', product: 'custom-redgard', item: 'LQWAF3' }] }), ...(['subfloor-between', 'room-raised', 'other', 'joists-lower'] as const).map((floor, i): Job => ({ ...shower({ system: 'schluter' }), entry: { floor, note: '', membrane: i ? 'whole' : 600 } }))];
  for (const job of more) assert.deepEqual(speak(packageHtml(job, 'December 25, 2026'), job, 'es').left, []);
});
