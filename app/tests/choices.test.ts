// Several designs of one space in one job: kept apart, priced at the same prices, and never mixed up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, backTo, changesSince } from '../src/core/approve.ts';
import { describeChanges } from '../src/core/changes.ts';
import { addChoice, changeChoice, designs, openChoice, openName, otherPictures, removeChoice, settleOn, sizesApart, takeSizes, traits } from '../src/core/choices.ts';
import { readJob, USUAL_PAINT, writeJob, type Job, type Material } from '../src/core/job.ts';
import { lookOf } from '../src/view/shell.ts';
import { sceneMark } from '../src/core/marks.ts';
import { mergeJobs } from '../src/core/merge.ts';
import { priceOf } from '../src/core/price.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';

/** A wall of 1200 x 600 mm in 300 mm tile with no joints: 8 tiles, no waste. */
const wall = (): Job => {
  const job = newJob('wall', 'Wall', 'mm'), tile = (id: string, name: string, color: string, amount: number): Material => ({ ...newMaterial('tile'), id, name, shape: 'rectangle', size: [300, 300], thickness: 8, color, price: { amount, per: 'piece' } });
  const grout: Material = { ...newMaterial('grout'), id: 'grout', name: 'Grout', shape: 'none', size: [0, 0] };
  return readJob(JSON.stringify({ ...job, rules: { ...job.rules, wastePercent: 0 }, materials: [tile('lime', 'Limestone', '#d9cfb8', 5), tile('gloss', 'White gloss', '#f4f4f0', 2), grout],
    surfaces: [newSurface('back', 'Back wall', 'wall', 1200, 600)], layers: [{ ...newField('field', 'Tile', 'back', 'lime', 'grout'), pattern: { type: 'grid' }, joint: 0, edgeJoint: 0, origin: [0, 0] }], offer: { ...job.offer, showPrice: true } }));
};
const lay = (job: Job, material: string): Job => ({ ...job, layers: job.layers.map(l => ({ ...l, material }) as typeof l) }), tileOf = (job: Job) => (job.layers[0] as { material: string }).material;
const round = (job: Job) => readJob(writeJob(job)), plain = (job: Job) => JSON.parse(writeJob(job));

test('a second design starts as a copy, and each keeps its own tile when the other is opened', () => {
  const one = wall(), two = round(lay(addChoice(one), 'gloss'));
  assert.deepEqual(designs(two).map(d => [d.letter, d.name, d.open, tileOf(d.job)]), [['A', 'Limestone', false, 'lime'], ['B', 'White gloss', true, 'gloss']]);
  const back = round(openChoice(two, 'choice-1'));
  assert.equal(tileOf(back), 'lime'); assert.deepEqual(openName(back), { letter: 'A', name: 'Limestone' });
  assert.deepEqual(plain(openChoice(back, 'choice-2')), plain(two), 'there and back changes nothing');
  assert.throws(() => openChoice(two, 'choice-9'), /There are: choice-1, choice-2/);
});

test('each design has its price: 8 tiles at 5 or at 2, and an amount only one of them has', () => {
  const job = changeChoice(lay(addChoice(wall()), 'gloss'), 'choice-2', { lines: [{ id: 'more', text: 'More layout work', amount: 100 }] });
  assert.deepEqual(designs(job).map(d => priceOf(d.job).total), [40, 116]);
  assert.deepEqual(priceOf(job).lines.map(l => [l.text, l.amount]), [['Materials', 16], ['More layout work', 100]]);
  // With one design left, what it had for itself is part of the price of the job.
  const left = round(removeChoice(job, 'choice-1')); assert.equal(left.choices, undefined); assert.equal(left.openChoice, undefined); assert.equal(priceOf(left).total, 116);
  const other = round(removeChoice(job, 'choice-2')); assert.equal(tileOf(other), 'lime'); assert.equal(priceOf(other).total, 40);
});

test('a price entered in one design holds in all of them, but not for another product under the same id', () => {
  const three = addChoice(lay(addChoice(wall()), 'gloss')), price = (j: Job, id: string, amount: number): Job => ({ ...j, materials: j.materials.map(m => m.id === id ? { ...m, price: { amount, per: 'piece' as const } } : m) });
  const dearer = price(three, 'lime', 6);
  assert.deepEqual(designs(dearer).map(d => priceOf(d.job).total), [48, 16, 16]);
  // By way of the second one, which is opened in between, the first has it too.
  assert.equal(priceOf(openChoice(openChoice(dearer, 'choice-2'), 'choice-1')).total, 48);
  const swapped: Job = { ...dearer, materials: dearer.materials.map(m => m.id === 'lime' ? { ...m, name: 'Slate', price: { amount: 9, per: 'piece' as const } } : m) };
  assert.equal(priceOf(designs(swapped)[0].job).total, 40);
});

test('what was recorded on site waits for the design it belongs to', () => {
  const start = addChoice(wall()), shelf = { ...start, surfaces: [...start.surfaces, newSurface('shelf', 'Shelf', 'countertop', 300, 100)] };
  const job = round({ ...shelf, site: { ...shelf.site, sizes: [{ surface: 'shelf', check: 'width', drawn: 300, measured: 298 }, { surface: 'back', check: 'width', drawn: 1200, measured: 1199 }], punch: [{ id: 'p', surface: 'shelf', text: 'Chip', by: '', found: '2026-12-24', done: null }] } });
  const first = round(openChoice(job, 'choice-1')); assert.deepEqual(first.site.sizes.map(s => s.surface), ['back']); assert.equal(first.site.punch.length, 0);
  const again = round(openChoice(first, 'choice-2')); assert.deepEqual(new Set(again.site.sizes.map(s => s.surface)), new Set(['back', 'shelf'])); assert.equal(again.site.punch[0].text, 'Chip');
});

test('a wall measured again can be given to the other design, which is cut to it', () => {
  const job = lay(addChoice(wall()), 'gloss'), wider: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: [[0, 0], [1500, 0], [1500, 600], [0, 600]] as [number, number][] })) };
  assert.deepEqual(sizesApart(wider, designs(wider)[0].job), ['Back wall']);
  const both = round(takeSizes(wider, 'choice-1')); assert.deepEqual(sizesApart(both, designs(both)[0].job), []);
  const a = designs(both)[0].job; assert.equal(tileOf(a), 'lime'); assert.equal(jobTakeoff(a).items.find(i => i.material.id === 'lime')!.cost, 50, '10 tiles at 5');
});

test('the client takes one: it is open and alone on the proposal, and the others are still there', () => {
  const taken = round(settleOn(lay(addChoice(wall()), 'gloss'), 'choice-1'));
  assert.equal(tileOf(taken), 'lime'); assert.deepEqual(designs(taken).map(d => d.shown), [true, false]);
});

test('changes are told of the design they were made in, not of the one that was open before', () => {
  const one = wall(), two = addChoice(one), other = lay(two, 'gloss');
  assert.deepEqual(describeChanges(one, two), ['The job has several designs to choose from now', 'Choice B, Limestone: added']);
  assert.deepEqual(describeChanges(other, openChoice(other, 'choice-1')), ['Choice A, Limestone: opened']);
  assert.deepEqual(describeChanges(other, lay(openChoice(other, 'choice-1'), 'gloss')).slice(1), ['Back wall, Tile: tile Limestone → White gloss']);
  assert.deepEqual(describeChanges(other, removeChoice(other, 'choice-2')), ['The job has one design again']);
});

test('one opens another design while the other person changes the first: the change stays in the design it was made in', () => {
  const base = lay(addChoice(wall()), 'gloss'), moved = { ...base, layers: base.layers.map(l => ({ ...l, origin: [7, 0] }) as typeof l) }, opened = openChoice(base, 'choice-1');
  for (const both of [mergeJobs(base, moved, opened)!, mergeJobs(base, opened, moved)!]) {
    assert.equal(both.openChoice, 'choice-1'); assert.equal(tileOf(both), 'lime'); assert.deepEqual((both.layers[0] as { origin: number[] }).origin, [0, 0]);
    assert.deepEqual((openChoice(both, 'choice-2').layers[0] as { origin: number[] }).origin, [7, 0]);
  }
  // One adds a design while the other names the client.
  const one = wall(), two = mergeJobs(one, { ...one, client: 'Smith' }, lay(addChoice(one), 'gloss'))!;
  assert.equal(two.client, 'Smith'); assert.deepEqual(designs(two).map(d => tileOf(d.job)), ['lime', 'gloss']);
});

test('an approval keeps the design that was agreed to with its own amounts, and going back does not charge them twice', () => {
  const job = changeChoice(lay(addChoice(wall()), 'gloss'), 'choice-2', { lines: [{ id: 'more', text: 'More', amount: 100 }] }), a = approve(job, { by: 'Smith', role: 'client', on: '2026-12-24', note: '', surfaces: ['back'], total: 116 });
  assert.equal(readJob(a.job).choices, undefined); assert.equal(priceOf(readJob(a.job)).total, 116); assert.deepEqual(changesSince(job, a), []);
  const back = { ...lay(job, 'lime'), approvals: [a] }; assert.equal(priceOf(round({ ...back, ...backTo(back, a) })).total, 116);
});

test('a picture is known by the design it shows, and a comparison names what the client sees', () => {
  const start = wall(), shot = { id: 'p', name: 'Wall', from: { x: 0, y: -2000, z: 500 }, to: { x: 0, y: 0, z: 500 }, fovDeg: 40, width: 10, height: 10, surroundings: true, made: sceneMark(start), jpeg: 'data:image/jpeg;base64,AAAA' };
  const job = round(lay(addChoice({ ...start, pictures: [shot] }), 'gloss')); assert.deepEqual([...otherPictures(job)], [[shot.made, 'A. Limestone']]);
  assert.deepEqual(traits(job), [{ what: 'Walls', is: 'White gloss, straight joints' }, { what: 'Grout', is: 'Grout' }]);
});

test('the proposal has each design on a page of its own after the comparison, and one place to mark', () => {
  let job = changeChoice(changeChoice(lay(addChoice(wall()), 'gloss'), 'choice-1', { name: 'Warm <stone>', note: 'Feels old' }), 'choice-2', { lines: [{ id: 'more', text: 'More layout work', amount: 100 }] });
  const paper = proposalHtml(job, 'December 24, 2026'); assert.equal(paper.match(/<section class="one">/g)!.length, 2); assert.equal(paper.match(/class="box"/g)!.length, 2);
  for (const x of ['Choose one', 'A. Warm &lt;stone&gt;', 'B. White gloss', 'Feels old', '$40.00', '$116.00', 'The same in both', 'Grout: Grout']) assert.ok(paper.includes(x), x);
  assert.ok(!/undefined|NaN/.test(paper));
  // Only one is offered, and not the one that is open: the proposal is about that one.
  job = changeChoice(job, 'choice-2', { shown: false }); const one = proposalHtml(job, 'December 24, 2026'); assert.ok(one.includes('$40.00')); assert.ok(!one.includes('Choose one') && !one.includes('$116.00') && !one.includes('White gloss'));
});

test('files from before there were choices open unchanged, and broken ones are refused', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v26.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 26);
  const now = readJob(JSON.stringify(old)); assert.deepEqual(now, { ...old, schemaVersion: now.schemaVersion }); assert.equal(designs(now).length, 1);
  const two = plain(addChoice(wall()));
  assert.throws(() => readJob(JSON.stringify({ ...two, openChoice: 'x' })), /openChoice/); assert.throws(() => readJob(JSON.stringify({ ...two, choices: two.choices.map((c: object) => ({ ...c, design: '' })) })), /design/);
  // A real shower with everything in it, there and back.
  const shower = addChoice(now); assert.deepEqual(plain(openChoice(openChoice(shower, 'choice-1'), 'choice-2')), plain(shower)); assert.ok(traits(now).some(t => t.what === 'Behind the tile'));
});

test('each design has its own paint, and the room round it is one', () => {
  const white = '#fafafa', one = wall(), paintOf = (j: Job) => lookOf(j).paint; assert.equal(paintOf(one), USUAL_PAINT);
  const two = round({ ...addChoice(one, 'Second'), room: { paint: white, floor: 'oak', ceiling: 2700 } }), [a, b] = designs(two); assert.equal(paintOf(a.job), USUAL_PAINT); assert.equal(paintOf(b.job), white); assert.equal(a.job.room!.ceiling, 2700, 'measured once for all');
  const back = round(openChoice(two, a.id)); assert.equal(paintOf(back), USUAL_PAINT); assert.equal(paintOf(openChoice(back, b.id)), white);
  // Without another paint nothing is made of a room that was never looked at.
  const plainly = addChoice(one, 'Second'); assert.equal(openChoice(plainly, designs(plainly)[0].id).room, undefined);
});
