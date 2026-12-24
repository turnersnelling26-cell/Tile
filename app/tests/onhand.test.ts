// What is on hand already, taken off the buying list. Amounts are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeChanges } from '../src/core/changes.ts';
import { checkJob, readJob, withoutMaterial, writeJob, type Job, type Material } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { haveWord, jobTakeoff } from '../src/core/takeoff.ts';
import { buyingCsv, buyingTable } from '../src/install/buying.ts';
import { entryway } from '../samples/entryway.ts';

/** 1 x 1 m of 97 mm tile with 3 mm joints: 100 tiles, 110 with 10% waste, in boxes of 20 at 30 each. Mortar at 0.4 m² a bag: 3 bags. Trim on one side of 1 m, from pieces of 0.6 m: 2 pieces. */
function job(have: Record<string, number>, tile: Partial<Material> = {}): Job {
  const j = newJob('t', 'T', 'mm'), one = j.materials.find(m => m.id === 'sand-matte-12x12')!, plain = { ...one, verified: false };
  j.materials = [{ ...plain, id: 'tile', name: 'Tile', size: [97, 97], pack: { kind: 'box', pieces: 20, area: null, litres: null }, price: { amount: 30, per: 'pack' }, ...tile },
    { ...plain, id: 'mortar', name: 'Mortar', type: 'mortar', shape: 'none', size: [0, 0], pack: { kind: 'bag', pieces: null, area: 0.4e6, litres: null }, price: { amount: 25, per: 'pack' } },
    { ...plain, id: 'trim', name: 'Trim', type: 'strip', shape: 'none', size: [600, 10], pack: { kind: 'piece', pieces: null, area: null, litres: null }, price: { amount: 12, per: 'piece' } }, ...j.materials.filter(m => m.type === 'grout')];
  j.surfaces = [{ ...newSurface('s', 'Wall', 'wall', 1000, 1000), edges: [{ opening: null, side: 0, sealant: null, strips: ['trim'], free: false, against: false, laps: null }] }];
  j.layers = [{ ...newField('l', 'Tile', 's', 'tile'), pattern: { type: 'grid' }, joint: 3, edgeJoint: 1.5, origin: [1.5, 1.5], mortar: 'mortar' }];
  return checkJob({ ...j, onHand: Object.entries(have).map(([material, count]) => ({ material, count })) });
}
const line = (j: Job, id: string) => jobTakeoff(j).items.find(i => i.material.id === id)!;
const short = (j: Job, id: string) => { const { need, have, packs, cost } = line(j, id); return { need: +need.toFixed(3), have, packs, cost }; };

test('tile on hand comes off after the waste, and only then are boxes counted', () => {
  assert.deepEqual(short(job({}), 'tile'), { need: 110, have: 0, packs: 6, cost: 180 });
  assert.deepEqual(short(job({ tile: 30 }), 'tile'), { need: 110, have: 30, packs: 4, cost: 120 }); // 80 to buy
  assert.deepEqual(short(job({ tile: 31 }), 'tile'), { need: 110, have: 31, packs: 4, cost: 120 }); // 79 to buy
  assert.deepEqual(short(job({ tile: 200 }), 'tile'), { need: 110, have: 200, packs: 0, cost: 0 });
  assert.match(line(job({ tile: 30 }), 'tile').notes.join(' '), /30 tiles on hand, so 80 tiles to buy\. Check that its lot and shade match/);
  assert.match(line(job({ tile: 110 }), 'tile').notes.join(' '), /110 tiles on hand, which is enough/); assert.ok(!line(job({}), 'tile').notes.join(' ').includes('on hand'));
});

test('it counts whatever way the tile is priced, also when nothing is known of the box', () => {
  const m2 = { price: { amount: 50, per: 'm2' as const } }, unknown = { pack: { kind: 'box' as const, pieces: null, area: null, litres: null } };
  assert.equal(short(job({ tile: 30 }, m2), 'tile').cost, 40); // 80 tiles of 0.01 m² with their joints, at 50
  assert.deepEqual(short(job({ tile: 30 }, { ...unknown, price: { amount: 2, per: 'piece' } }), 'tile'), { need: 110, have: 30, packs: null, cost: 160 });
  // Enough of it: no price or box is asked for, and the line counts as settled.
  const all = jobTakeoff(job({ tile: 110 }, { ...unknown, price: null })), none = jobTakeoff(job({}, { ...unknown, price: null })), at = all.items[0];
  assert.deepEqual([at.packs, at.cost, at.notes.length], [0, 0, 1]); assert.equal(none.unpriced - all.unpriced, 1);
  // By the area a box covers: 80 tiles take 0.8 m², in boxes of 0.3.
  assert.equal(short(job({ tile: 30 }, { pack: { kind: 'box', pieces: null, area: 0.3e6, litres: null } }), 'tile').packs, 3);
  // Sheets of 4: 25 laid, 28 with waste (27.5 rounded up).
  const sheet = { sheet: { across: 2, up: 2, joint: 3, offset: 0 }, pack: { kind: 'box' as const, pieces: 10, area: null, litres: null } };
  assert.deepEqual(short(job({ tile: 8 }, sheet), 'tile'), { need: 28, have: 8, packs: 2, cost: 60 }); assert.equal(haveWord(line(job({}, sheet), 'tile')), 'sheets');
});

test('mortar is counted in bags and trim in pieces', () => {
  const all = job({ mortar: 1, trim: 1 }), before = job({});
  assert.deepEqual([line(before, 'mortar').packs, line(all, 'mortar').packs, line(all, 'mortar').cost], [3, 2, 50]); assert.equal(haveWord(line(all, 'mortar')), 'bags');
  assert.equal(line(job({ mortar: 0.5 }), 'mortar').packs, 3, 'half a bag does not save a whole one');
  const trim = line(before, 'trim').need; assert.deepEqual(short(all, 'trim'), { need: trim, have: 1, packs: trim - 1, cost: (trim - 1) * 12 }); assert.equal(haveWord(line(all, 'trim')), 'pieces');
  assert.equal(jobTakeoff(before).total - jobTakeoff(all).total, 25 + 12);
  const unknown = { ...all, materials: all.materials.map(m => m.id === 'mortar' ? { ...m, pack: { ...m.pack, area: null } } : m) };
  assert.equal(line(unknown, 'mortar').packs, null); assert.match(line(unknown, 'mortar').notes.join(' '), /taken off once it is known what one bag holds/);
});

test('the printed list and the table for a spreadsheet follow, and stone for inlay keeps its own list', () => {
  const j = job({ tile: 30 }); assert.match(buyingTable(j), /110 tiles, 30 on hand<\/td><td class="n">4 boxes/); assert.match(buyingCsv(j), /30 tiles on hand, so 80 tiles to buy/);
  const floor = entryway(), stone = jobTakeoff(floor).items.find(i => i.unit === 'stone')!, with_ = { ...floor, onHand: [{ material: stone.material.id, count: 5 }] };
  assert.equal(stone.have, null); assert.deepEqual(jobTakeoff(with_).items.find(i => i.unit === 'stone' && i.material.id === stone.material.id)!.packs, stone.packs);
});

test('it is saved, told in the history, checked, and goes with its material', () => {
  const j = job({ tile: 30 }); assert.deepEqual(readJob(writeJob(j)), j);
  assert.deepEqual(describeChanges(job({}), j), ['On hand, Tile: added']); assert.deepEqual(describeChanges(j, job({ tile: 12 })), ['On hand, Tile: 30 → 12']);
  assert.throws(() => checkJob({ ...j, onHand: [{ material: 'gone', count: 1 }] }), /no material "gone"/); assert.throws(() => checkJob({ ...j, onHand: [...j.onHand, ...j.onHand] }), /used twice/); assert.throws(() => checkJob({ ...j, onHand: [{ material: 'tile', count: -1 }] }));
  assert.deepEqual(withoutMaterial(j, 'tile').onHand, []);
});
