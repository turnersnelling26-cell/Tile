// Sealer for real stone, and the last line of the buying list: worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { packsUsed, stoneFace } from '../src/core/amounts.ts';
import { assemble, outOfDate, startBuild } from '../src/core/assembly.ts';
import { SQFT_MM2, inches } from '../src/core/units.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { newField, newMaterial, newSurface, startedJob } from '../src/core/starter.ts';
import { asMaterial } from '../src/core/products.ts';
import { jobTakeoff, sumOf } from '../src/core/takeoff.ts';
import { putSpacing } from '../src/core/spacing.ts';
import { buyingCsv, buyingTable, leftOut } from '../src/install/buying.ts';
import { buying } from '../server/say.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog();
/** A floor of 10 x 10 whole tiles of 12 in, laid without a joint, so its stone is 100 sq ft. */
function floor(type: 'stone' | 'tile', side = 10, joint = 0): Job {
  const job = startedJob('t', 'T', 'in'), tile = { ...newMaterial('tile'), id: 'big', name: 'Big', type, size: [inches(12), inches(12)] as [number, number] }, s = newSurface('s', 'Hall', 'floor', side * inches(12) + (side - 1) * joint, side * inches(12) + (side - 1) * joint);
  const layer: FieldLayer = { ...newField('f', 'Tile', 's', 'big'), joint, edgeJoint: 0, pattern: { type: 'grid' } };
  return readJob(writeJob({ ...job, materials: [...job.materials, tile], surfaces: [s], layers: [layer], rules: { ...job.rules, wastePercent: 10 } }));
}

test('stone gets sealer by its face, and fired tile gets none', () => {
  const job = floor('stone'); assert.ok(Math.abs(stoneFace(job, job.surfaces[0]) / SQFT_MM2 - 100) < 0.01); assert.equal(stoneFace(floor('tile'), job.surfaces[0]), 0);
  assert.match(leftOut(job), /sealer for the stone/); assert.doesNotMatch(leftOut(floor('tile')), /sealer/);
  const plan = assemble(job, all, startBuild(job)), line = plan.lines.find(l => l.role === 'sealer')!, part = plan.job.parts.find(p => p.role === 'sealer')!;
  // 110 sq ft with waste. A quart covers at least 50, so three would leave 40 over; a gallon covers 200.
  assert.equal(part.sku, '030882-4-PF'); assert.equal(part.count, 3); assert.ok(Math.abs(packsUsed(plan.job, part.counts!) - 2.2) < 1e-6); assert.match(line.why, /least/); assert.match(part.note, /dried 48 hours/);
  assert.deepEqual(readJob(writeJob(plan.job)), plan.job); assert.doesNotMatch(leftOut(plan.job), /sealer/); assert.equal(outOfDate(plan.job, all), null);
  assert.ok(!plan.warnings.some(w => /Aqua Mix/.test(w)), 'a sealer does not mix systems');
  assert.ok(!assemble(floor('tile'), all, startBuild(floor('tile'))).lines.some(l => l.role === 'sealer'));
  // Three times as wide and long is nine times the stone.
  const wide = floor('stone', 30); assert.ok(Math.abs(packsUsed({ ...plan.job, surfaces: wide.surfaces }, part.counts!) - 19.8) < 1e-4);
});

test('a list without a single price has no total of $0.00', () => {
  // With a joint, so that grout without a price is on the list too: tile set tight takes none.
  const job = floor('stone', 10, inches(1 / 8)), none = sumOf(jobTakeoff(job)); assert.equal(none.amount, null);
  for (const text of [buying(job), buyingTable(job), buyingCsv(job)]) assert.doesNotMatch(text, /\$0\.00/); assert.match(buying(job), /No total yet: nothing on this list has a price\./);
  const paid = { ...job, materials: job.materials.map(m => m.id === 'big' ? { ...m, price: { amount: 5, per: 'piece' as const } } : m) }, some = sumOf(jobTakeoff(paid));
  assert.equal(some.amount, 550); assert.match(some.label, /^Total so far, without/); assert.match(buying(paid), /no cost: \$550\.00/);
});

test('a joint without a cross of its size takes a T spacer', () => {
  const job = { ...floor('tile', 4, inches(3 / 32)) }, put = putSpacing(job, all, { system: 'none', from: inches(15) }), [part, ...more] = put.parts.filter(p => p.counts?.by === 'spacers');
  assert.equal(more.length, 0); assert.equal(part.sku, 'SPC332TJAR'); assert.ok(Math.abs(packsUsed(put, part.counts!) * 700 - 9 * 1.1) < 1e-6, 'nine crossings in 4 x 4 tiles'); assert.ok(!jobTakeoff(put).gaps.some(g => /spacer/.test(g)));
  const lash = putSpacing(floor('tile', 4, inches(1 / 8)), all, { system: 'lash', from: inches(10) }); assert.match(lash.parts.find(p => p.counts?.by === 'clips')!.note, /thinner than the joint/);
});

test('epoxy grout whose color and hardener are two boxes brings the other box, one for one', () => {
  for (const [id, sku] of [['custom-ceg-lite', 'LWCEGB1-EA'], ['bostik-ezpoxy-ezclean', '30850997']] as const) {
    const p = all.products.find(x => x.id === id)!, color = p.items.find(i => i.color)!, grout = asMaterial(all, p, color, 'epoxy'), start = floor('tile', 30, inches(1 / 4)), job = readJob(writeJob({ ...start, materials: [...start.materials, grout], layers: start.layers.map(l => ({ ...l, grout: 'epoxy' })) }));
    assert.ok(p.goesWith.some(g => g.must) && p.items.some(i => i.sku === sku), 'the catalog still says so');
    const list = jobTakeoff(job), packs = list.items.find(i => i.material.id === 'epoxy')!.packs!, half = list.parts.filter(x => x.part.sku === sku); assert.ok(packs >= 2, `${id}: ${packs}`); assert.equal(half.length, 1); assert.equal(half[0].part.count, packs); assert.equal(half[0].cost, null);
    // A price typed for it stays, the number still follows the grout, and it is never on the list twice.
    const priced = readJob(writeJob({ ...job, parts: [{ ...half[0].part, price: 10, count: 1 }] })), again = jobTakeoff(priced).parts; assert.equal(again.length, 1); assert.deepEqual([again[0].part.count, again[0].cost], [packs, 10 * packs]);
    const built = assemble(priced, all, { ...startBuild(priced), grout: 'keep' }).job; assert.deepEqual(built.parts.filter(x => x.role === 'grout-half').map(x => x.price), [10], 'a new build-up keeps its price'); assert.equal(outOfDate(built, all), null);
    assert.equal(jobTakeoff({ ...priced, layers: start.layers }).parts.length, 0, 'gone with its grout');
    assert.deepEqual(jobTakeoff({ ...job, parts: [{ ...half[0].part, role: undefined, count: 9 } as never] }).parts.map(x => x.part.count), [9], 'put in by hand');
  }
});
