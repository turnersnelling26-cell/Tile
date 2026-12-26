// What goes back to a supplier: never more than came, suggested from what is left over and counted once, and a credit that lowers the cost of the job only when it is here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeChanges } from '../src/core/changes.ts';
import { readFileSync } from 'node:fs';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { addReceipt, mayGoBack, resultOf, setLeft } from '../src/core/result.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { comingOf, creditsOf, needsOf, notHere, orderedOf, received, replaced, stateOf, supplyOf, withCredit, withoutBack, withSupply, writeBack, writeSupply, type BackWanted } from '../src/core/supply.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { returnHtml } from '../src/install/supplySheet.ts';
import { papersOf } from '../server/papers.ts';
import { catalog } from '../server/catalog.ts';

const KEY = 'material/t', day = '2026-12-26', extra = 3;
/** A wall of 4 x 2 m in boxes of 50, priced at 1.00 a tile. Three boxes more than needed are ordered, and all came. */
function wall(): { job: Job; need: number } {
  const start = newJob('j', 'J', 'mm'), m = newMaterial('tile'); start.materials.push({ ...m, id: 't', name: 'White', sku: 'W-1', size: [198, 98], pack: { ...m.pack, kind: 'box', pieces: 50, area: null }, price: { per: 'piece', amount: 1 } });
  start.surfaces = [newSurface('wall', 'Wall', 'wall', 4000, 2000)]; start.layers = [{ ...newField('f', 'Field', 'wall', 't'), joint: 2, edgeJoint: 0 }];
  start.offer = { ...start.offer, materials: true, labor: [{ id: 'w', text: 'Set wall tile', of: 'walls', count: 1, per: 'm2', rate: 40, optional: false }] };
  const need = needsOf(start).find(n => n.key === KEY)!.count, ordered: Job = { ...start, supply: withSupply(start, writeSupply(start, { to: 'Tile & Co', on: day, take: [{ key: KEY, count: need + extra }] })) };
  return { need, job: put({ ...ordered, ...received(ordered, 'order-1', [{ key: KEY, count: need + extra, lot: 'A12' }], day) }) };
}
const put = (job: Job): Job => readJob(writeJob(job)), back = (job: Job, w: Partial<BackWanted> & { count: number }): Job => { const { count, ...more } = w; return put({ ...job, supply: writeBack(job, 'order-1', { on: day, why: 'over', take: [{ key: KEY, count }], ...more }).supply }); };

test('no more goes back than came, and each refusal says why', () => {
  const { job, need } = wall(), came = need + extra, no = (w: Partial<BackWanted>, says: RegExp, j = job) => assert.throws(() => writeBack(j, 'order-1', { on: day, why: 'over', take: [{ key: KEY, count: 1 }], ...w }), says);
  no({ take: [{ key: KEY, count: came + 1 }] }, new RegExp(`White: ${came} boxes came on order 1, so no more than ${came} can go back`)); no({ take: [{ key: KEY, count: came }, { key: KEY, count: 1 }] }, /no more than/);
  no({ take: [{ key: KEY, count: came }] }, new RegExp(`2 went back already, so no more than ${came - 2} can go back`), back(job, { count: 2 })); no({}, /nothing is left to go back/, back(job, { count: came }));
  no({ take: [{ key: 'material/x', count: 1 }] }, /not on order 1\. On it are: material\/t \(White\)/); no({ take: [] }, /Say what goes back/); no({ take: [{ key: KEY, count: 0.5 }] }, /only whole boxes/); no({ swap: true }, /left over goes back for a credit/); no({ why: 'broken', swap: true, expect: 3 }, /Either/);
  const none = { ...job, supply: job.supply!.map(o => ({ ...o, lines: o.lines.map(l => ({ ...l, came: [] })) })) }; no({}, /none of it was checked in/, none); assert.throws(() => writeBack(job, 'order-9', { on: day, why: 'over', take: [] }), /no such order/);
});

test('a credit lowers what the job cost when it came, and not before', () => {
  const { job } = wall(), plain = resultOf(job, null), sent = back(job, { count: 2, expect: 80 }), wait = resultOf(sent, null);
  assert.equal(wait.left, plain.left); assert.deepEqual(wait.credits, { got: 0, awaited: 1, expected: 80 }); assert.match(wait.notes.join(' '), /still awaited and not counted/);
  const here = put({ ...sent, supply: withCredit(sent, 'order-1', 1, { on: day, amount: 72.5 }) }), r = resultOf(here, null); assert.equal(r.left, plain.left! + 72.5); assert.deepEqual(r.credits, { got: 72.5, awaited: 0, expected: 0 });
  // With receipts the same, and money back typed as a receipt too is pointed out.
  const paid = put({ ...here, ...addReceipt(here, { on: day, kind: 'materials', from: '', text: '', amount: 500 }) }); assert.equal(resultOf(paid, null).left, resultOf(paid, null).income! - 500 + 72.5); assert.doesNotMatch(resultOf(paid, null).notes.join(' '), /counts twice/);
  assert.match(resultOf({ ...paid, ...addReceipt(paid, { on: day, kind: 'materials', from: '', text: '', amount: -72.5 }) }, null).notes.join(' '), /counts twice/);
  // Taken back again, and removed: as if it had not been.
  assert.equal(resultOf({ ...here, supply: withCredit(here, 'order-1', 1, null) }, null).left, plain.left); assert.deepEqual(withoutBack(here, 'order-1', 1), job.supply); assert.throws(() => withCredit(here, 'order-1', 4, null), /no return 4\. It has: 1/);
  // Goods the client pays for are no cost of the contractor.
  const theirs = { ...here, offer: { ...here.offer, materials: false } }; assert.equal(resultOf(theirs, null).left, resultOf({ ...theirs, supply: job.supply }, null).left); assert.match(resultOf(theirs, null).notes.join(' '), /credit for what went back is not counted/);
});

test('what may go back: from the count of what is left, in full boxes, and never twice', () => {
  const { job, need } = wall(), first = mayGoBack(job).lines; assert.deepEqual(first.map(x => [x.line.key, x.count]), [[KEY, extra]], 'more came than the drawing needs');
  const left = put({ ...job, ...setLeft(job, 't', { count: 130, bought: null }) }), two = mayGoBack(left).lines; assert.equal(two[0].count, 2); assert.match(two[0].why, /^130 tiles left over/);
  assert.equal(mayGoBack(back(left, { count: 1 })).lines[0].count, 1); assert.deepEqual(mayGoBack(back(left, { count: 2 })).lines, []); assert.equal(mayGoBack(back(left, { count: 1, why: 'broken' })).lines[0].count, 2, 'a broken box is not one of those left over');
  assert.deepEqual(mayGoBack({ ...job, ...setLeft(job, 't', { count: 0, bought: null }) }).lines, []); assert.deepEqual(mayGoBack(back(job, { count: extra })).lines, []);
  assert.deepEqual(mayGoBack({ ...job, onHand: [{ material: 't', count: 50 }] }).lines, [], 'on hand may be the very boxes that came');
  // Boxes sold by area: nobody knows how many pieces are in one, so nothing is made up.
  const area: Job = { ...left, materials: left.materials.map(m => m.id === 't' ? { ...m, pack: { ...m.pack, pieces: null, area: 1e6 } } : m) }; assert.deepEqual(mayGoBack(area).lines, []); assert.match(mayGoBack(area).ask[0], /130 tiles left\. Count the full boxes/);
  // Two orders: the later one first, and no more from each than came on it.
  const next: Job = { ...left, supply: withSupply(left, writeSupply({ ...left, supply: left.supply!.map(o => ({ ...o })) }, { to: 'Other', on: day, take: [{ key: KEY, count: 1 }] })) }, both = { ...next, ...received(next, 'order-2', [{ key: KEY, count: 1 }], day) };
  assert.deepEqual(mayGoBack(both).lines.map(x => [x.order.number, x.count]), [[2, 1], [1, 1]]); assert.ok(need > 0);
  // The waste counts all that was over; when more went back than was counted, that is said.
  assert.equal(resultOf(back(left, { count: 2 }), null).waste, resultOf(left, null).waste); assert.equal(resultOf(back(left, { count: 2 }), null).leftovers[0].back, 2); assert.match(resultOf(back(left, { count: 3 }), null).notes.join(' '), /Count what went back too/);
});

test('wrong and broken goods: replaced ones are on their way again, credited ones have to be ordered again', () => {
  const { job, need } = wall(), even: Job = put({ ...job, supply: job.supply!.map(o => ({ ...o, lines: o.lines.map(l => ({ ...l, count: need, came: [{ ...l.came[0], count: need }] })) })) }); assert.equal(stateOf(even.supply![0]), 'came');
  const swap = back(even, { count: 1, why: 'broken', swap: true }); assert.equal(stateOf(swap.supply![0]), 'part'); assert.deepEqual(supplyOf(swap).due.map(d => d.missing), [1]); assert.equal(comingOf(swap).length, 1); assert.equal(orderedOf(swap, KEY), need); assert.equal(creditsOf(swap).awaited.length, 0); assert.match(notHere(swap, ['White'], null)[0], /1 box still to come from Tile & Co/);
  const again = put({ ...swap, ...received(swap, 'order-1', [{ key: KEY, count: 1 }], day) }); assert.equal(stateOf(again.supply![0]), 'came'); assert.deepEqual([swap, again].map(j => replaced(j.supply![0], j.supply![0].back![0])), [false, true]); assert.deepEqual(supplyOf(again).says, []); assert.throws(() => withCredit(again, 'order-1', 1, { on: day, amount: 1 }), /replaced with new goods/);
  const gone = back(even, { count: 1, why: 'wrong' }); assert.equal(supplyOf(gone).open.find(n => n.key === KEY)!.missing, 1); assert.equal(stateOf(gone.supply![0]), 'came');
  // What was over and went back is no longer too much.
  assert.ok(supplyOf(job).says.some(s => /3 more than the drawing needs/.test(s))); assert.deepEqual(supplyOf(back(job, { count: 3 })).says, []); assert.equal(supplyOf(back(job, { count: 3 })).open.some(n => n.key === KEY), false);
});

test('kept in the file, named in the history, and on a sheet for the counter', async () => {
  const { job } = wall(), sent = back(job, { count: 2, expect: 80, note: '15% fee <30 days' }), o = sent.supply![0], html = returnHtml(sent, o, o.back![0]);
  assert.ok(!writeJob(job).includes('"back":')); assert.deepEqual(describeChanges(job, sent), ['Order 1 to Tile & Co: a return written down']); assert.deepEqual(describeChanges(sent, { ...sent, supply: withCredit(sent, 'order-1', 1, { on: day, amount: 70 }) }), ['Order 1 to Tile & Co: a credit came']);
  assert.match(html, /To Tile &amp; Co/); assert.match(html, /W-1/); assert.match(html, /<b>2<\/b> boxes/); assert.match(html, /A12/); assert.match(html, /\$80\.00/); assert.match(html, /15% fee &lt;30 days/); assert.doesNotMatch(html, /undefined|NaN/);
  assert.doesNotMatch(returnHtml(job, o, { ...o.back![0], swap: true, expect: null }), /Fee for taking/); assert.ok((await papersOf(sent, 'December 26, 2026', { catalog: catalog() })).some(p => p.name === 'order-1-return-1')); assert.ok(jobTakeoff(sent).items.length);
});

test('a job of version 53 with an order reads as it was', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v53.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 53); assert.equal(old.supply.length, 1);
  assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
