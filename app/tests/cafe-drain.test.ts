// A drain in the floor of a room that is no shower: the fall, the bed, the parts, the plan and the installer's page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { newPlan, taskName, planDays, withTime, type Task } from '../src/core/days.ts';
import { bedVolume, drainMarks, drainNotes, floorBeds, floorDrains, rocks, slopeOf, type Falls } from '../src/core/floorDrain.ts';
import { rect } from '../src/core/geometry.ts';
import { isTile, readJob, writeJob, type FieldLayer, type Job, type Opening, type WorkPlan } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { floorDrainSection } from '../src/install/floorDrainSheet.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`), all = catalog(), start = startedJob('t', 'T', 'in');
const tile = (size: number) => ({ ...start.materials.find(isTile)!, id: 'floor-tile', size: [inches(size), inches(size)] as [number, number], thickness: 6.35 }), grout = start.materials.find(m => m.type === 'grout')!;
/** A floor of 8 x 10 ft with a 4 in drain in its middle. */
function room(falls: Partial<Falls> | null, size = 2): Job {
  const drain: Opening = { id: 'drain', name: 'Floor drain', type: 'drain', outline: rect(inches(46), inches(58), inches(4), inches(4)), ...falls ? { falls: { percent: 2, reach: null, made: 'bed', low: 30, ...falls } } : {} };
  const floor = { ...newSurface('floor', 'Restroom floor', 'floor', inches(96), inches(120)), openings: [drain] };
  return readJob(writeJob({ ...start, surfaces: [floor], materials: [tile(size), grout], parts: [], layers: [{ ...newField('field', 'Field tile', 'floor', 'floor-tile', grout.id), pattern: { type: 'grid' } }] }));
}
const notes = (job: Job) => drainNotes(job, job.surfaces[0], layoutSurface(job, 'floor'));

test('from the walls: level at the edge, and no line falls less than asked', () => {
  const [d] = floorDrains(room({})), s = slopeOf(d, d.falls!), corner = Math.hypot(inches(48), inches(60)); assert.equal(s.level, true);
  near(s.drop, corner * 0.02, 0.01); near(s.at([0, 0]), s.drop, 0.01); near(s.at([inches(48), 0]), s.drop, 0.01); near(s.at([0, inches(60)]), s.drop, 0.01); near(s.at(d.at), 0, 0.01); near(s.at([inches(24), inches(60)]), s.drop / 2, 0.01);
  near(s.most, s.drop / inches(48) * 100, 0.01); // the shortest line is the steepest
  const marks = drainMarks(d); assert.ok(marks.some(m => m.up === 0)); assert.ok(marks.filter(m => m.at[0] === 0).every(m => Math.abs(m.up - s.drop) < 0.01));
});

test('from a reach: one fall up to it, and level beyond', () => {
  const [d] = floorDrains(room({ reach: inches(36), percent: 1.5 })), s = slopeOf(d, d.falls!); near(s.drop, inches(36) * 0.015, 0.01); assert.equal(s.level, true); assert.equal(s.most, 1.5); near(s.at([0, 0]), s.drop, 0.01);
  const [wide] = floorDrains(room({ reach: inches(55) })); assert.equal(slopeOf(wide, wide.falls!).level, false); assert.match(notes(room({ reach: inches(55) })).unsure.join(), /not level along that wall/);
});

test('the bed: a cone out of a slab, as the arithmetic gives it', () => {
  const job = room({ reach: inches(36), low: 30 }), [bed] = floorBeds(job), r = inches(36), top = r * 0.02, floor = inches(96) * inches(120) - inches(4) ** 2;
  near(bed.low, 30); near(bed.high, 30 + top, 0.01); const want = floor * (30 + top) - Math.PI * r * r * top / 3; near(bed.volume / want, 1, 0.004); assert.equal(bedVolume(job), bed.volume);
  assert.equal(bedVolume(room({ made: 'slab' })), 0); assert.equal(bedVolume(room(null)), 0);
});

test('what nobody said, and tile too large for the fall, is a problem; too steep for a wheelchair is said', () => {
  assert.match(notes(room(null)).wrong.join(), /nobody has said how the floor falls/); assert.match(notes(room({ made: 'unknown' })).wrong.join(), /nobody has said whether the slab/);
  assert.deepEqual(notes(room({ reach: inches(36) })), { wrong: [], unsure: [] });
  const big = room({ percent: 4 }, 18); assert.ok(rocks(floorDrains(big)[0], layoutSurface(big, 'floor'))!.by > big.rules.maxStep); assert.match(notes(big).wrong.join(), /does not lie flat on this fall/);
  assert.match(notes(room({})).unsure.join(), /1:48/); assert.doesNotMatch(notes(room({ percent: 2, reach: inches(30) })).unsure.join(), /1:48/);
});

test('build_up brings bed, drain and grate; they go when the slab has the fall or the drain is gone', () => {
  const job = room({ reach: inches(36) }), roles = (j: Job) => j.parts.filter(p => /^floor-(bed|drain|grate)$/.test(p.role ?? '')).map(p => p.role).sort(), make = (j: Job, system: 'schluter' | 'laticrete') => assemble(j, all, { ...startBuild(j), system });
  const s = make(job, 'schluter'); assert.deepEqual(roles(s.job), ['floor-bed', 'floor-drain', 'floor-grate']); assert.ok(s.job.parts.find(p => p.role === 'floor-bed')!.count > 1);
  const l = make(job, 'laticrete'); assert.deepEqual(roles(l.job), ['floor-bed']); assert.match(JSON.stringify([l.warnings, l.lines]), /NOT IN THE CATALOG|drain/i);
  const slab = { ...s.job, surfaces: s.job.surfaces.map(x => ({ ...x, openings: x.openings.map(o => ({ ...o, falls: { ...o.falls!, made: 'slab' as const } })) })) }; assert.deepEqual(roles(make(slab, 'schluter').job), ['floor-drain', 'floor-grate']);
  assert.deepEqual(roles(make({ ...s.job, surfaces: s.job.surfaces.map(x => ({ ...x, openings: [] })) }, 'schluter').job), []);
});

test('an epoxy grout that was chosen stays when the setting system is put in', () => {
  const p = all.products.find(p => p.kind === 'epoxy-grout')!; assert.ok(p, 'an epoxy grout in the catalog');
  const base = room({ reach: inches(36) }), job: Job = { ...base, materials: base.materials.map(m => m.id === grout.id ? { ...m, name: `${p.maker} ${p.name}`, maker: p.maker, product: p.id, sku: p.items[0].sku ?? undefined } : m) };
  const grouted = (more: object) => { const made = assemble(job, all, { ...startBuild(job), system: 'schluter', ...more }); return { product: made.job.materials.find(m => m.id === (made.job.layers[0] as FieldLayer).grout)!.product, warnings: made.warnings.join() }; };
  assert.equal(grouted({}).product, p.id, 'also when it is the only grout of the job');
  const kept = grouted({ grout: 'custom' }); assert.equal(kept.product, p.id); assert.match(kept.warnings, /stays: it is an epoxy grout/);
});

test('the plan has the bed before the tile, and the installer’s page is whole in both languages', () => {
  const job = assemble(room({ reach: inches(36) }), all, { ...startBuild(start), system: 'laticrete' }).job;
  assert.equal(taskName('bed', new Set<Task>(['bed', 'floors'])), 'Slope the floor to its drain'); assert.notEqual(taskName('bed', new Set<Task>(['bed', 'wet-floors'])), 'Slope the floor to its drain');
  const plan: WorkPlan = { ...newPlan(), start: '2027-01-11' }, timed = { ...job, plan: (['bed', 'floors', 'grout'] as Task[]).reduce<WorkPlan>((p, t) => withTime(p, t, t === 'bed' ? 6 : 40 * 92903), plan) };
  const steps = planDays(timed).steps.map(x => x.task); assert.ok(steps.indexOf('bed') >= 0 && steps.indexOf('bed') < steps.indexOf('floors')); const page = floorDrainSection(timed); assert.match(page, /The fall to the drain, Restroom floor/); assert.match(page, /data-floor-falls/); assert.match(page, /A mortar bed over the whole floor/);
  for (const j of [timed, room({}), room({ made: 'slab' }), room({ made: 'unknown' })]) { const html = packageHtml(j, 'December 26, 2026'); assert.match(html, /data-floor-drain-sheet/); assert.deepEqual(speak(html, j, 'es').left, []); }
  assert.equal(floorDrainSection(room(null)), '');
});

test('a job without a fall is written as before', () => { assert.doesNotMatch(writeJob(room(null)), /falls|foot/); });
