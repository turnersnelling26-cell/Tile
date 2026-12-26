// A shower in the place of a tub: 60 x 30 in with its drain near one end, where the tub had it. The four slopes are steep there, and the tray has to have its drain there too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild, type System } from '../src/core/assembly.ts';
import { basePoints, bases, stepOver, trayWay } from '../src/core/base.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { newField } from '../src/core/starter.ts';
import { formatCut, inches } from '../src/core/units.ts';
import { baseRows } from '../src/install/baseSheet.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), marble = readJob(readFileSync(new URL('./fixtures/marble-curb-as-drawn.json', import.meta.url), 'utf8')), tile = marble.layers.find(l => l.type === 'field')!, len = (v: number) => formatCut(v, 'in');
function shower(fromLeft: number, width = 60, depth = 30, fromBack = depth / 2): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), width: inches(width), depth: inches(depth), drain: { type: 'point', fromLeft: inches(fromLeft), fromBack: inches(fromBack), size: inches(4) } }); assert.deepEqual(problems, []);
  return { ...marble, surfaces, things: [], parts: [], build: undefined, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(s.id, (tile as { material: string }).material, (tile as { grout: string }).grout, `l${i}`)) } as Job;
}
const build = (job: Job, system: System = 'schluter') => assemble(job, c, { ...startBuild(marble), system, pan: 'tray' }), inch = (mm: number) => Math.round(mm / 25.4 * 10) / 10;

test('the slopes of one shower floor are one floor, however near its end the drain is; the walls still meet it in a corner', () => {
  for (const at of [30, 15, 10, 50]) {
    const job = shower(at), pan = new Set(job.surfaces.filter(s => s.type === 'floor').map(s => s.id)), all = meetings(job), within = all.filter(m => pan.has(m.one.surface.id) && pan.has(m.other.surface.id));
    assert.ok(within.length >= 4, `${at}: ${within.length}`); assert.ok(within.every(m => m.corner === 'flat'), `${at}: ${within.map(m => m.corner).join()}`);
    assert.ok(all.some(m => pan.has(m.one.surface.id) !== pan.has(m.other.surface.id) && m.corner === 'inside'));
    const [b] = bases(job); assert.ok(b.sides.every(s => s.kind !== 'open'), `${at}: ${b.sides.map(s => s.kind).join()}`);
  }
});

test('how a tray lies under a drain, by hand', () => {
  // 38 x 60 in, drain 10 in from an end: 60 along the floor, 15 in front of the drain and behind it, so 4 in come off each long side.
  for (const at of [10, 50]) { const w = trayWay([inches(38), inches(60)], 'KST 965/1525 S', [inches(60), inches(30)], [inches(at), inches(15)]); assert.deepEqual(w.size.map(inch), [60, 38]); assert.deepEqual(w.cuts.map(x => inch(x) + 0), [0, 0, 4, 4]); assert.equal(inch(w.short), 0); }
  // The one with its drain in the middle reaches 30 in from it, and the floor runs 50 in: 20 in short.
  const T = trayWay([inches(38), inches(60)], 'KST 965/1525', [inches(60), inches(30)], [inches(10), inches(15)]); assert.deepEqual(T.cuts.map(inch), [20, -20, 4, 4]); assert.equal(inch(T.short), 20);
});

test('the build-up takes the tray whose drain is where the drain is drawn', () => {
  for (const at of [10, 50]) {
    const { job, warnings } = build(shower(at)), [b] = bases(job); assert.equal(b.parts.tray?.sku, 'KST 965/1525 S'); assert.equal(b.high, 29);
    assert.ok(!warnings.some(w => /of the floor open/.test(w)), warnings.join('\n')); assert.ok(!basePoints(b, len).some(p => /ends short/.test(p))); assert.ok(!baseRows(job, b).some(([what]) => /^Fill up/.test(what)));
  }
  assert.equal(bases(build(shower(30)).job)[0].parts.tray?.sku, 'KST 965/1525');
});

test('a tray that cannot reach is said to leave the floor open, and by how much', () => {
  // 20 in from the left: the end drain is 10 in short on that side, the middle one of 60 in 10 in on the other; one of 72 in still 4 in.
  const { job, warnings } = build(shower(20)), [b] = bases(job); assert.equal(b.parts.tray?.sku, 'KST 1220/1830');
  assert.ok(warnings.some(w => /leaves 4 in of the floor open/.test(w)), warnings.join('\n')); assert.ok(basePoints(b, len).some(p => /ends short of the floor: 4 in at “/.test(p)), basePoints(b, len).join('\n'));
  assert.ok(baseRows(job, b).some(([what, much]) => /^Fill up/.test(what) && much === '4 in'));
  // LATICRETE’s with the drain in the middle at an end drain: said too, with what was not read.
  const L = build(shower(10), 'laticrete'); assert.ok(L.warnings.some(w => /of the floor open.*was not read/.test(w)), L.warnings.join('\n')); assert.ok(!/off-center/.test(bases(L.job)[0].parts.tray?.name ?? ''));
});

test('the ready curb can be left out, for one that is built on the site: then it gets board and membrane like the walls', () => {
  const job = shower(30), plan = assemble(job, c, { ...startBuild(marble), system: 'schluter', pan: 'tray', skip: ['curb'] }), line = plan.lines.find(l => l.role === 'curb');
  assert.ok(line?.skipped); assert.ok(!plan.job.parts.some(p => p.role === 'curb')); assert.ok(plan.lines.some(l => !l.skipped && l.on.includes('curb') && /membrane|sheet/i.test(l.does + (l.product?.kind ?? ''))), plan.lines.map(l => `${l.role} ${l.on.join()}`).join('\n'));
  assert.ok(build(job).job.parts.some(p => p.role === 'curb'));
});

test('the step over the finished curb, by hand', () => {
  // The ready curb is 152.4 mm over the subfloor. The mat of the bathroom floor takes 3.5 mm of that away; both are tiled 3/8 in thick, so 148.9 mm (5 7/8 in) are left.
  const [b] = bases(marble); assert.equal(Math.round(stepOver(marble, b)! * 10) / 10, 148.9); assert.ok(baseRows(marble, b).some(([what, much]) => /^Step over the finished curb/.test(what) && much === '5 7/8 in'), JSON.stringify(baseRows(marble, b)));
  // No floor outside: not known, so not said.
  const alone = shower(30), [a] = bases(alone); assert.equal(stepOver(alone, a), null); assert.ok(!baseRows(alone, a).some(([what]) => /^Step over/.test(what)));
});
