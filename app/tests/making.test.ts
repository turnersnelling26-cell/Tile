// What it takes to make painted or printed tile, from its blanks on the buying list to the day it has to be begun. Worked out by hand here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designOnly } from '../src/core/changes.ts';
import { daysLine, newPlan, planDays, withTime } from '../src/core/days.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { estimateMaking, makingInEstimate, makingOf, withWork, type Work } from '../src/core/making.ts';
import { firingPlan, jobFirings, newMyKiln, withKiln, type MyKiln } from '../src/core/myKiln.ts';
import { priceOf } from '../src/core/price.ts';
import { newPrint } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { clientPlan, planSection } from '../src/install/daySheet.ts';
import { forApprovalHtml } from '../src/share/forApproval.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { closingOf } from '../src/core/closing.ts';
import type { Catalog } from '../src/core/products.ts';
import { makingSaid } from '../server/say.ts';

const IN = 25.4, art = { id: 'a', name: 'Lemons', kind: 'svg' as const, data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 36"><rect width="60" height="36" fill="#ffffee"/></svg>', size: [60, 36] as [number, number], source: '', spots: [] };
/** A wall of 120 x 60 in with 200 tiles of 6 x 6 in without joints, and a picture over 60 of them. */
function job(method = 'glaze-paint'): Job {
  const j = newJob('trial', 'Trial', 'in'), s = newSurface('wall', 'Range wall', 'wall', 120 * IN, 60 * IN), tile = { ...newMaterial('tile'), id: 'six', name: 'White 6 x 6', size: [6 * IN, 6 * IN] as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  const l = { ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const }, joint: 0, edgeJoint: 0, origin: [0, 0] as [number, number] } as FieldLayer, next = { ...w, layers: [l], artworks: [art] } as Job;
  return { ...next, prints: [{ ...newPrint(next, art, ['field'], 'mural'), at: [12 * IN, 12 * IN], size: [60 * IN, 36 * IN], method, firings: [{ what: 'Clear glaze', cone: '06' }] }] };
}
const mine = (): MyKiln => { const m = newMyKiln(); return { ...m, kiln: { ...m.kiln, shape: 'rect', width: 18 * IN, depth: 18 * IN, height: 20 * IN, shelf: { width: 16 * IN, depth: 16 * IN, diameter: null, thick: 0.625 * IN }, post: 2.5 * IN, shelves: 4, cone: '6' }, spare: 10, gap: 6, heat: 10, cool: 14, cost: 8 }; };
const typed: Partial<Work> = { tests: 4, artwork: 6, each: 15, rate: 50, colors: 120 };
const made = () => withKiln(withWork(job(), 'mural', typed), mine()), one = (j: Job) => j.prints![0];
const need = (j: Job) => jobTakeoff(j).items.find(i => i.material.id === 'six')!;

test('nothing typed: nothing is guessed, and the buying list stays as it was', () => {
  const m = makingOf(job(), one(job())); assert.deepEqual([m.tiles, m.made, m.hands, m.kiln, m.cost], [60, 60, null, null, null]); assert.match(m.missing.join(), /who makes the tiles/);
  assert.equal(need(job()).need, 220, '200 and 10 percent'); assert.deepEqual(estimateMaking(job()).offer.lines, []);
});
test('tests and spares are blanks on the buying list, with a word on why', () => {
  // 60 tiles: 10 percent are 6 spares, and 4 for tests.
  const n = need(made()); assert.equal(n.need, 230); assert.match(n.notes.join(' '), /10 blanks more for Lemons: 4 for tests and 6 spares/);
});
test('hours, kiln and cost: worked out by hand', () => {
  // 70 tiles at 15 minutes are 17.5 hours, and 6 for artwork. 66 tiles, 16 to a load: 5 loads and one for the tests, each a day.
  const m = makingOf(made(), one(made())); assert.deepEqual([m.made, m.hands, m.kiln, m.cost, m.missing], [70, 23.5, 144, 23.5 * 50 + 120, []]);
  const plan = firingPlan(made(), one(made()), mine()); assert.deepEqual([plan.load.loads, plan.rounds, plan.days, plan.cost], [5, 6, 6, 48]); assert.equal(jobFirings(made(), mine())!.firings, 6);
});
test('when to begin: back from the day the wall is tiled, free days left out', () => {
  // The wall is tiled on Monday, January 11, 2027, after a day of preparing on Friday. Six days of kiln: from Tuesday the 5th. Three days by hand before that: Thursday, Friday and Monday the 4th.
  const plan = withTime(withTime({ ...newPlan(), start: '2027-01-08' }, 'prep', 8), 'walls', 1e7), j = { ...made(), plan }, d = planDays(j), [w] = d.workshop;
  assert.deepEqual([w.ready, w.kiln, w.hand, w.begin], [3, 6, 3, -8]); assert.match(daysLine(plan, d), /^Begin the decorated tile by Thursday, December 31\./);
  const loose = planDays({ ...j, plan: { ...plan, start: null } }); assert.match(daysLine({ ...plan, start: null }, loose), /^Begin the decorated tile at least 8 days before Day 1/, 'without dates every day counts');
  assert.match(planSection(j, plan), /data-workshop[\s\S]*Thursday, December 31[\s\S]*3 days by hand, then 6 days in the kiln/);
  assert.match(planSection({ ...j, prints: [{ ...one(j), work: { ...one(j).work!, each: null } }] }, plan), /before the tile can be made in time: minutes for one tile/);
  const all = d.steps.reduce((p, s) => s.hours === null ? withTime(p, s.task, s.amount ? 1e8 : 1) : p, plan); assert.match(clientPlan({ ...j, plan: all }, all), /Making your tile: Lemons/);
});
test('finished tile comes to the site, not blanks, and the proposal says that it is painted', () => {
  const plan = withTime({ ...newPlan(), start: '2027-01-08' }, 'walls', 10), bring = (j: Job) => planDays(j, plan).days.flatMap(d => d.bring).find(b => b.name === 'White 6 x 6')!.amount;
  assert.match(bring(made()), /^\d+ tiles, 60 of them finished$/); assert.match(bring(job()), /^\d+ tiles$/, 'nothing is said about making it');
  // Only the panel is of this tile.
  const j = made(), panel = { ...j, layers: [{ ...j.layers[0], region: [[12, 12], [72, 12], [72, 48], [12, 48]].map(p => p.map(n => n * IN)) as [number, number][] } as FieldLayer] }; assert.equal(bring(panel), '60 finished tiles');
  assert.match(proposalHtml(made(), 'January 5, 2027'), /With the picture “Lemons” on it, painted under or in the glaze\./);
});
test('a shop: its price and its days, and no kiln', () => {
  const j = withWork(job('ceramic-ink'), 'mural', { price: 900, days: 21 }), m = makingOf(j, one(j)); assert.equal(one(j).work!.by, 'shop'); assert.deepEqual([m.cost, m.kiln, m.missing], [900, null, []]);
  assert.equal(planDays({ ...j, plan: { ...newPlan(), start: '2027-01-08' } }).workshop[0].begin, -21); assert.equal(need(j).need, 220, 'the shop makes its own spares');
});
test('one line in the estimate, brought up to date and never doubled; a price that is old is named', () => {
  const once = estimateMaking(made()); assert.deepEqual(once.offer.lines.map(l => [l.text, l.amount]), [['Painting or printing the tile: Lemons, 60 tiles', 1295]]); assert.equal(estimateMaking(once), once);
  const dearer = withWork(once, 'mural', { rate: 60 }); assert.ok(priceOf(dearer).gaps.some(g => /has \$1295\.00 for making the tile of Lemons; it is \$1530\.00 now/.test(g))); assert.equal(makingInEstimate(estimateMaking(dearer), one(dearer)), 1530);
  assert.deepEqual(estimateMaking({ ...once, prints: [] }).offer.lines, [], 'no print, no line');
});
test('it is kept in the job, and hours and rates stay out of what the client approves', () => {
  assert.deepEqual(readJob(writeJob(made())), JSON.parse(writeJob(made()))); const seen = JSON.stringify(designOnly(made()).prints); assert.ok(/"spare":10/.test(seen) && !/"rate":50|"artwork":6/.test(seen));
  assert.equal(designOnly(withWork(job(), 'mural', { rate: 50 })).prints![0].work, undefined);
});
test('a program reads the same, with what is still to ask', () => {
  assert.match(makingSaid(made(), 'mural'), /60 tiles on the wall, 70 made[\s\S]*23.5 hours[\s\S]*\$1295\.00, without the firings/); assert.match(makingSaid(job(), 'mural'), /never to guess: who makes the tiles/);
});
test('the client gets a proof: the picture on its tiles, its size, and a box for a test tile', () => {
  const html = forApprovalHtml(made(), 'today'); assert.match(html, /data-proof[\s\S]*<svg[\s\S]*60 in wide and 36 in high, on 60 tiles of 6 in × 6 in/); assert.match(html, /I want to see a finished test tile first/); assert.match(html, /With the picture “Lemons” on it/); assert.doesNotMatch(html, /\$50|23\.5/, 'no hours and no rates');
  assert.doesNotMatch(forApprovalHtml({ ...made(), prints: [] }, 'today'), /data-proof/);
});
test('the blanks are named for what they have to be, and care goes to the client', () => {
  assert.match(need(job()).notes.join(' '), /60 tiles of it are the blanks for Lemons\. Unglazed bisque[\s\S]*plain tile beside the picture is this product too/);
  assert.ok(closingOf(made(), { products: [], sources: new Map() } as unknown as Catalog).care.some(c => c.what === 'Decorated tile: Lemons' && c.clean.length && c.source));
});
