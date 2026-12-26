// Single tiles found broken in a delivered box: counted by the piece, for a credit at the price of a box by its pieces, or for new ones that are not here yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { mayGoBack, resultOf } from '../src/core/result.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { ableBack, checkIn, comingOf, needsOf, notHere, orderedOf, piecesWorth, replaced, stateOf, supplyOf, withCredit, withNewPieces, withSupply, writeBack, writeSupply } from '../src/core/supply.ts';
import { returnHtml, supplyHtml } from '../src/install/supplySheet.ts';
import { supplied } from '../server/supplied.ts';

const KEY = 'material/t', day = '2026-12-26', put = (job: Job): Job => readJob(writeJob(job));
/** A wall of 4 x 2 m in boxes of 12 at 30.00 a box, ordered just as counted. */
function wall(pieces: number | null = 12, more = 0): { job: Job; need: number; boxes: number } {
  const start = newJob('j', 'J', 'mm'), m = newMaterial('tile'); start.materials.push({ ...m, id: 't', name: 'White', sku: 'W-1', size: [198, 98], pack: { ...m.pack, kind: 'box', pieces, area: pieces ? null : 240000 }, price: { per: 'pack', amount: 30 } });
  start.surfaces = [newSurface('wall', 'Wall', 'wall', 4000, 2000)]; start.layers = [{ ...newField('f', 'Field', 'wall', 't'), joint: 2, edgeJoint: 0 }]; start.offer = { ...start.offer, materials: true, labor: [{ id: 'w', text: 'Set wall tile', of: 'walls', count: 1, per: 'm2', rate: 40, optional: false }] };
  const n = needsOf(start).find(n => n.key === KEY)!, boxes = n.count + more; return { job: put({ ...start, supply: withSupply(start, writeSupply(start, { to: 'Tile & Co', on: day, take: [{ key: KEY, count: boxes }] })) }), need: Math.ceil(n.pieces!.need), boxes };
}
const checked = (w: ReturnType<typeof wall>, broken: number, swap: boolean): Job => { const { supply, site } = checkIn(w.job, 'order-1', [{ key: KEY, count: w.boxes, lot: 'A12', broken }], day, swap); return put({ ...w.job, supply, site }); };

test('for a credit: worth a box by its pieces, and it lowers the cost once it came', () => {
  const w = wall(12, 1), job = checked(w, 3, false), o = job.supply![0], b = o.back![0]; assert.deepEqual([b.why, b.swap, b.expect, b.lines], ['broken', false, 7.5, [{ key: KEY, count: 3, box: 12 }]]);
  assert.equal(stateOf(o), 'came'); assert.equal(orderedOf(job, KEY), w.boxes, 'the boxes themselves stay'); assert.equal(ableBack(o, o.lines[0]), w.boxes - 1, 'the opened box cannot go back'); assert.equal(supplyOf(job).open.some(n => n.key === KEY), false, 'a box more than needed makes up for three');
  const here = put({ ...job, supply: withCredit(job, 'order-1', 1, { on: day, amount: 7.5 }) }); assert.equal(resultOf(here, null).left! - resultOf(job, null).left!, 7.5); assert.deepEqual(resultOf(job, null).credits, { got: 0, awaited: 1, expected: 7.5 });
  assert.ok(mayGoBack(job).lines.every(x => (w.boxes - x.count) * 12 - 3 >= w.need), 'nothing is offered for return that the job needs');
});

test('what is left is less than the job needs: one box more to order, or wait for the new ones', () => {
  const w = wall(), spare = w.boxes * 12 - w.need, few = spare + 1, credit = checked(w, few, false), line = supplyOf(credit).open.find(n => n.key === KEY)!; assert.equal(line.missing, 1);
  assert.ok(supplyOf(credit).says.some(s => s.startsWith(`White: ${few} tile`) && s.includes(`leaves ${w.need - 1} good ones, and the job needs ${w.need} with waste. 1 box more to order.`)), supplyOf(credit).says.join('\n')); assert.match(notHere(credit, ['White'], null)[0], /1 box not ordered yet/);
  assert.equal(writeSupply(credit, { to: 'X', on: day, take: [{ key: KEY }] }).lines[0].count, 1);
  const again = put({ ...credit, supply: withSupply(credit, writeSupply(credit, { to: 'X', on: day, take: [{ key: KEY }] })) }); assert.equal(supplyOf(again).open.some(n => n.key === KEY), false); assert.deepEqual(supplyOf(again).says.filter(s => /good ones/.test(s)), []);
  const swap = checked(w, few, true), o = swap.supply![0]; assert.equal(stateOf(o), 'part'); assert.equal(supplyOf(swap).open.some(n => n.key === KEY), false, 'the new ones are on their way'); assert.deepEqual(supplyOf(swap).due.map(d => [d.missing, d.pieces]), [[0, few]]);
  assert.ok(supplyOf(swap).says.some(s => /do not count on them before they are here/.test(s))); assert.equal(comingOf(swap).length, 1); assert.match(notHere(swap, ['White'], null)[0], /tiles? still to come from Tile & Co in place of broken ones/); assert.equal(replaced(o, o.back![0]), false);
  const came = put({ ...swap, supply: withNewPieces(swap, 'order-1', 1, day) }); assert.equal(stateOf(came.supply![0]), 'came'); assert.deepEqual(supplyOf(came).says, []); assert.equal(replaced(came.supply![0], came.supply![0].back![0]), true); assert.deepEqual(withNewPieces(came, 'order-1', 1, null), swap.supply);
  // Enough without them: nothing to look at.
  if (spare) assert.deepEqual(supplyOf(checked(w, spare, false)).says, []);
});

test('a box whose pieces are not known: said, and the amount is typed', () => {
  const w = wall(); const job = { ...w.job, materials: w.job.materials.map(m => m.id === 't' ? { ...m, pack: { ...m.pack, pieces: null, area: 240000 } } : m) }, got = checkIn(job, 'order-1', [{ key: KEY, count: w.boxes, broken: 2 }], day, false);
  assert.match(got.why, /How many tiles are in a box of White is not entered under Materials, so type the amount/); const now = put({ ...job, supply: got.supply }); assert.deepEqual([now.supply![0].back![0].expect, now.supply![0].back![0].lines[0].box], [null, null]); assert.ok(supplyOf(now).says.some(s => /cannot tell whether the good ones are enough/.test(s)));
  assert.equal(piecesWorth({ ...w.job, materials: w.job.materials.map(m => m.id === 't' ? { ...m, price: null } : m) }, [{ key: KEY, count: 1, pieces: true }]).amount, null); assert.equal(piecesWorth({ ...w.job, materials: w.job.materials.map(m => m.id === 't' ? { ...m, price: { per: 'piece' as const, amount: 2.4 } } : m) }, [{ key: KEY, count: 5, pieces: true }]).amount, 12);
});

test('refused in words: more than is in the boxes, before they came, half a tile, left over', () => {
  const w = wall(), job = checked(w, 3, false), no = (count: number, says: RegExp, j = job, why: 'broken' | 'over' = 'broken') => assert.throws(() => writeBack(j, 'order-1', { on: day, why, take: [{ key: KEY, count, pieces: true }] }), says);
  no(w.boxes * 12 - 2, new RegExp(`no more than ${w.boxes * 12 - 3} tiles can be broken`)); no(1, /none of it was checked in/, w.job); no(0.5, /A tile in two halves is one/); no(1, /goes back by the box/, job, 'over');
  assert.throws(() => writeBack(job, 'order-1', { on: day, why: 'over', take: [{ key: KEY, count: w.boxes }] }), /1 box had broken pieces in it, so no more than/); assert.throws(() => withNewPieces(job, 'order-1', 1, day), /for a credit/);
  assert.throws(() => checkIn(w.job, 'order-1', [{ key: KEY, count: 1, broken: 13 }], day, false), /no more than 12 tiles/);
});

test('on paper and in words for a program', () => {
  const job = checked(wall(), 3, true), o = job.supply![0], html = returnHtml(job, o, o.back![0]); assert.match(html, /<b>3<\/b> tiles<br><span class="soft">a box holds 12/); assert.match(html, /New goods in place of these/); assert.match(html, /same shade and size lot/); assert.match(html, /A12/); assert.doesNotMatch(html, /undefined|NaN/);
  assert.match(supplyHtml(job, o), /3 tiles broken or wrong/); assert.match(supplied(job, day), /of which 3 tiles BROKEN or wrong[^]*3 tiles out of boxes of 12 White\. New goods come in their place: write “new_pieces”/);
});
