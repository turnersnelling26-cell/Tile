// Was it worth it: what was written down of a finished job beside its estimate, each number worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, approvedJob } from '../src/core/approve.ts';
import { describeChanges, designOnly } from '../src/core/changes.ts';
import { addChoice, openChoice } from '../src/core/choices.ts';
import { newPlan, speedFrom, withTime } from '../src/core/days.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job, type Labor } from '../src/core/job.ts';
import { learn, noUsual, priceOf, readUsual, writeUsual } from '../src/core/price.ts';
import { addHours, addReceipt, keepRate, keepSpeed, loggable, noSpent, resultOf, setLeft, wasteToAllow, withSpent } from '../src/core/result.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { packageHtml } from '../src/install/package.ts';

const rate = (of: Labor['of'], text: string, rate: number, per: Labor['per'], count = 1): Labor => ({ id: text.toLowerCase().replaceAll(' ', '-'), text, of, count, per, rate, optional: false });
/** A wall of 4 x 2 m in tile of 198 x 98 with 2 mm joints: 20 x 20 whole tiles, 8 m². 40 a m² is 320, clean up 80, and tile of 1.00 each. */
function wall(): Job {
  const job = newJob('j', 'J', 'mm'), m = newMaterial('tile'); job.materials.push({ ...m, id: 't', name: 'White', size: [198, 98], pack: { ...m.pack, kind: 'box', pieces: 50, area: null }, price: { per: 'piece', amount: 1 } });
  job.surfaces = [newSurface('wall', 'Wall', 'wall', 4000, 2000)]; job.layers = [{ ...newField('f', 'Field', 'wall', 't'), joint: 2, edgeJoint: 0 }];
  job.offer = { ...job.offer, showPrice: true, materials: true, labor: [rate('walls', 'Set wall tile', 40, 'm2'), rate('typed', 'Protect and clean up', 80, 'job')], taxPercent: 10, taxOn: 'everything' };
  return readJob(writeJob(job));
}
const put = (job: Job, ...patches: ((j: Job) => Partial<Job>)[]): Job => readJob(writeJob(patches.reduce((j, p) => ({ ...j, ...p(j) }), job)));
const worked = (task: 'walls' | 'grout' | 'finish' | null, hours: number, people = 1, on = '2026-12-02') => (j: Job) => addHours(j, { task, hours, people, on, note: '' });
const paid = (amount: number, kind: 'materials' | 'other' = 'materials') => (j: Job) => addReceipt(j, { on: '2026-12-01', kind, from: 'Showroom', text: '', amount });

test('what an hour brought in: agreed price without tax, less receipts, over the hours of everybody', () => {
  const job = wall(), items = jobTakeoff(job), tiles = items.items.find(i => i.material.id === 't')!; assert.ok(tiles.used >= 400); assert.equal(items.total, tiles.packs! * 50);
  const yes: Job = { ...job, approvals: [approve(job, { by: 'Ann', role: 'client', on: '2026-12-01', note: '', total: priceOf(job).total, surfaces: ['wall'] })] };
  const done = put(yes, paid(400), paid(-50), paid(30, 'other'), worked('walls', 4, 2), worked('grout', 2), worked('finish', 1), worked(null, 1)), r = resultOf(done, 60);
  const income = items.total + 320 + 80; // what the estimate says before its tax
  assert.deepEqual([r.agreed, r.income, r.materials.paid, r.other, r.left], [true, income, 350, 30, income - 380]);
  assert.deepEqual([r.hours, r.loose, r.perHour], [12, 1, Math.round((income - 380) / 12 * 100) / 100]); assert.equal(r.short, Math.round((60 * 12 - (income - 380)) * 100) / 100);
  // The price that was agreed stays, whatever becomes of the estimate.
  assert.equal(resultOf({ ...done, offer: { ...done.offer, labor: [] } }, null).income, income);
  assert.deepEqual(r.stages.map(s => [s.id, s.charged, s.people, s.perHour]), [['tile', 320, 10, 32], ['end', 80, 1, 80]]); assert.deepEqual(r.unplaced, []);
});

test('speed is the area in the hours there was work, and the rate that would bring in the wanted hour counts everybody and the grout', () => {
  const job = put(wall(), () => ({ plan: withTime({ ...newPlan(), hours: 8 }, 'walls', speedFrom(16, 'mm')) }), worked('walls', 4, 2), worked('walls', 1, 1, '2026-12-03'), worked('grout', 3)), r = resultOf(job, 50), d = r.did.find(d => d.task === 'walls')!;
  assert.deepEqual([d.crew, d.people, d.of, d.planned], [5, 9, [1, 2], 4]); assert.ok(Math.abs(d.speed! - 8e6 / 5 * 8) < 1e4, 'about 12.8 m² in a day of 8 hours');
  assert.equal(r.did.find(d => d.task === 'grout')!.speed! > 0, true); assert.equal(r.rates.length, 1); assert.equal(r.rates[0].needed, 75); // (9 + 3) hours at 50 over 8 m²
  assert.deepEqual(resultOf(job, null).rates, []); assert.equal(resultOf(job, null).short, null);
  const kept = keepRate(keepSpeed({ ...noUsual(), hour: 50 }, job, d), r.rates[0].labor, 75), again = readUsual(writeUsual(kept)); assert.deepEqual(again, kept);
  assert.equal(again.pace!.times[0].value, d.speed); assert.deepEqual([again.labor.length, again.labor[0].rate, again.hour], [1, 75, 50]); assert.equal(keepRate(again, r.rates[0].labor, 80).labor.length, 1);
  assert.equal(learn(again, job.offer).hour, 50, 'keeping rates does not forget the hour');
  // Kept for days of another length, the speed is that of the same hours.
  assert.ok(Math.abs(keepSpeed({ ...noUsual(), pace: { weekends: false, hours: 10, times: [] } }, job, d).pace!.times[0].value - d.speed! * 1.25) < 1);
});

test('leftovers say how much more was used than the drawing takes', () => {
  const job = wall(), used = jobTakeoff(job).items[0].used, packs = jobTakeoff(job).items[0].packs!, r = resultOf(put(job, j => setLeft(j, 't', { count: packs * 50 - used - 20, bought: null })), null);
  assert.deepEqual([r.leftovers[0].bought, r.leftovers[0].unit], [packs * 50, 'tiles']); assert.ok(Math.abs(r.waste! - 20 / used * 100) < 1e-9); assert.equal(wasteToAllow(r), Math.ceil(2000 / used));
  const own = resultOf(put(job, j => setLeft(j, 't', { count: 10, bought: used + 10 })), null); assert.equal(own.waste, 0); assert.equal(own.leftovers[0].typed, true);
  const reused = resultOf(put(job, j => setLeft(j, 't', { count: 30, bought: used + 10 })), null); assert.ok(reused.waste! < 0); assert.equal(wasteToAllow(reused), 0);
  const wrong = resultOf(put(job, j => setLeft(j, 't', { count: 5000, bought: null })), null); assert.equal(wrong.leftovers[0].beyond, null); assert.match(wrong.notes.join(' '), /More of White is left than was bought/);
  assert.equal(setLeft(put(job, j => setLeft(j, 't', { count: 1, bought: null })), 't', null).spent, undefined);
});

test('what is not known is said, never filled in', () => {
  const job = wall(), bare = resultOf(job, 50); assert.deepEqual([bare.hours, bare.perHour, bare.short, bare.waste], [0, null, null, null]); assert.match(bare.notes.join(' '), /No price is agreed yet[^]*1 on the buying list has no price/);
  const all = resultOf({ ...job, materials: job.materials.map(m => m.price ? m : { ...m, price: { per: 'pack', amount: 20 }, pack: { ...m.pack, litres: 5 } }) }, null); assert.equal(all.materials.unpriced, 0); assert.match(all.notes.join(' '), /buying list stands in/);
  const none = resultOf(put({ ...job, offer: { ...job.offer, labor: [], materials: false } }, worked('walls', 4)), 50); assert.deepEqual([none.income, none.left, none.perHour], [null, null, null]); assert.match(none.notes.join(' '), /Nothing is priced yet/);
  const own = resultOf({ ...job, offer: { ...job.offer, labor: [...job.offer.labor, rate('typed', 'Custom bench', 500, 'job')] } }, null); assert.deepEqual(own.unplaced, ['Custom bench']);
  const free = resultOf({ ...job, materials: job.materials.map(m => ({ ...m, price: null })) }, null); assert.equal(free.materials.unpriced, 2); assert.match(free.notes.join(' '), /2 on the buying list have no price/);
  assert.ok(!loggable(job).includes('test')); assert.ok(loggable(put(job, worked('finish', 1))).includes('finish'));
});

test('it is the contractor’s own: on no paper, in no approval or kept design, and it stays when another design is opened', () => {
  const job = put(wall(), worked('walls', 4.25, 3), paid(987.65), j => setLeft(j, 't', { count: 7, bought: null }));
  assert.equal(designOnly(job).spent, undefined); assert.equal(approvedJob(approve(job, { by: 'A', role: 'client', on: '2026-12-01', note: '', total: 1, surfaces: ['wall'] })).spent, undefined);
  for (const html of [presentationHtml(job, 'today'), packageHtml(job, 'today')]) assert.ok(!html.includes('987.65') && !html.includes('4.25'));
  const two = readJob(writeJob(addChoice(job, 'Second'))), other = readJob(writeJob(openChoice(two, two.choices!.find(c => c.id !== two.openChoice)!.id))); assert.deepEqual(other.spent, job.spent); assert.ok(two.choices!.every(c => !c.design.includes('987.65')));
  assert.deepEqual(describeChanges(wall(), job), ['Hours, receipts and leftovers: changed']); assert.equal(withSpent(job, noSpent()).spent, undefined);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v41.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 41); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
