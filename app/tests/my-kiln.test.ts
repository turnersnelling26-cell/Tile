// The user's own kiln for the decorated tile of a job: kept as typed, nothing assumed, and a paper with loads, firings and a sheet for test tiles.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { colorsOf, estimateFirings, firingInEstimate, firingPlan, jobFirings, kilnLine, kilnPrints, newMyKiln, readMyKiln, writeMyKiln, type MyKiln } from '../src/core/myKiln.ts';
import { newPrint } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { kilnHtml } from '../src/install/kilnPage.ts';
import { firingSaid, putPrint } from '../server/prints.ts';

const IN = 25.4, art = { id: 'a', name: 'Lemons', kind: 'svg' as const, data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 36"><rect width="60" height="36" fill="#FFE"/><path fill="#1f7a3a" stroke="#123456" d="M0 0h9v9z"/><path fill="#1f7a3a" d="M0 0h9v9z"/></svg>', size: [60, 36] as [number, number], source: '', spots: [] };
/** A wall of 6 x 6 in tile with a picture of 60 x 36 in whose edges lie at joints: 10 x 6 tiles, with 1/8 in joints a little less. */
function job(): Job {
  const j = newJob('trial', 'Trial', 'in'), s = newSurface('wall', 'Range wall', 'wall', 120 * IN, 60 * IN), tile = { ...newMaterial('tile'), id: 'six', name: 'White 6 x 6', size: [6 * IN, 6 * IN] as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  const l = { ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const }, joint: 0, edgeJoint: 0, origin: [0, 0] as [number, number] } as FieldLayer, next = { ...w, layers: [l], artworks: [art] } as Job;
  return { ...next, prints: [{ ...newPrint(next, art, ['field'], 'mural'), at: [12 * IN, 12 * IN], size: [60 * IN, 36 * IN], method: 'glaze-paint', firings: [{ what: 'Luster', cone: '018' }, { what: 'Clear glaze', cone: '06' }] }] };
}
const mine = (): MyKiln => { const m = newMyKiln(); return { ...m, kiln: { ...m.kiln, shape: 'rect', width: 18 * IN, depth: 18 * IN, height: 20 * IN, shelf: { width: 16 * IN, depth: 16 * IN, diameter: null, thick: 0.625 * IN }, post: 2.5 * IN, shelves: 4, cone: '6' }, spare: 10, gap: 6, heat: 10, cool: 14, cost: 8 }; };

test('a new kiln is blank, and everything still to be typed is named', () => {
  const plan = firingPlan(job(), job().prints![0], newMyKiln()); assert.equal(plan.load.loads, null); assert.equal(plan.days, null); assert.equal(plan.cost, null);
  for (const words of [/round or has corners/, /height inside/, /shelves/, /spares/, /gap/, /highest cone/]) assert.ok(plan.missing.some(m => words.test(m)), String(words)); assert.equal(kilnLine(newMyKiln(), 'in'), 'Not filled in yet.');
});
test('it is kept as typed, and a file that makes no sense is refused', () => {
  assert.deepEqual(readMyKiln(writeMyKiln(mine())), mine()); assert.deepEqual(readMyKiln(writeMyKiln(newMyKiln())), newMyKiln());
  assert.throws(() => readMyKiln('{"kiln":{"cone":"99"}}'), /no cone/); assert.throws(() => readMyKiln('{"kiln":{"width":"wide"}}'), /must be a number/); assert.throws(() => readMyKiln('[]'), /no kiln/); assert.throws(() => readMyKiln('x'), /not valid JSON/);
});
test('loads, order, days and cost of the 60 x 36 in mural: worked out by hand', () => {
  // 60 tiles and 6 spares. On 16 x 16 in go 2 x 2; a layer is 5/8 + 2 1/2 in, so all 4 shelves fit under 20 in: 16 a load, 5 loads. Two firings of a day each: 10 days, 10 firings at 8.
  const plan = firingPlan(job(), job().prints![0], mine()); assert.deepEqual(plan.missing, []); assert.deepEqual([plan.batches[0].count, plan.load.sizes[0].make, plan.load.sizes[0].perShelf, plan.load.loads, plan.days, plan.cost], [60, 66, 4, 5, 10, 80]);
  assert.deepEqual(plan.firings.map(f => f.what), ['Clear glaze', 'Luster'], 'hottest first'); assert.ok(plan.warnings.some(w => /hotter firing would fire that color again/.test(w)), 'typed in the wrong order');
  const weak = { ...mine(), kiln: { ...mine().kiln, cone: '016' } }; assert.ok(firingPlan(job(), job().prints![0], weak).warnings.some(w => /needs cone 06, and your kiln goes to cone 016/.test(w)));
});
test('the paper has loads, firings, the colors to try, and sources', () => {
  assert.deepEqual(colorsOf(art), ['#1f7a3a', '#123456', '#ffffee']); assert.deepEqual(colorsOf({ ...art, kind: 'picture' }), []);
  const html = kilnHtml(job(), mine(), 'today')!; for (const words of [/data-loads/, /data-firings/, /data-test/, /#1f7a3a/, /cone 06|06<\/td>/, /https:\/\//, /Unproven/, /HEPA/]) assert.match(html, words);
  assert.match(kilnHtml(job(), newMyKiln(), 'today')!, /Still needed/); assert.equal(kilnHtml({ ...job(), prints: [{ ...job().prints![0], method: 'uv' }] }, mine(), 'today'), null); assert.equal(kilnPrints(job()).length, 1);
});
test('a program can say the firings, and the job keeps them', () => {
  const put = putPrint(job(), { change: 'mural', firings: [{ what: 'Decal', cone: 'cone 018' }] }).job; assert.deepEqual(readJob(writeJob(put)).prints![0].firings, [{ what: 'Decal', cone: '018' }]);
  assert.throws(() => putPrint(job(), { change: 'mural', firings: [{ what: 'Decal', cone: 'hot' }] }), /no cone/); assert.match(firingSaid(job(), job().prints![0], mine()), /66 tiles in 5 loads/);
});
test('the firings go into the estimate as one line, and only when their cost is known', () => {
  const was = job(), blank = { ...mine(), cost: null }; assert.equal(jobFirings(was, blank), null); assert.equal(estimateFirings(was, blank), was); assert.equal(firingInEstimate(was), null);
  const once = estimateFirings(was, mine()); assert.deepEqual(once.offer.lines.map(l => [l.text, l.amount]), [['Firing the decorated tile, 10 firings', 80]]); assert.equal(firingInEstimate(readJob(writeJob(once))), 80);
  const again = estimateFirings({ ...once, offer: { ...once.offer, lines: once.offer.lines.map(l => ({ ...l, optional: true })) } }, { ...mine(), cost: 9.5 }); assert.deepEqual(again.offer.lines.map(l => [l.amount, l.optional]), [[95, true]], 'changed, not added a second time');
});
