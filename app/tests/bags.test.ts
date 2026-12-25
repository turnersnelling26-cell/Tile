// One mortar is bought once, however many lines of the buying list take from it. Worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, writeJob, type Job, type Material, type Part } from '../src/core/job.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { buyingCsv, buyingTable } from '../src/install/buying.ts';

/** A dry floor of 2 m² whose bag covers 10, and a wall of 3 m² whose bag covers 5: with 10% waste 0.22 and 0.66 of a bag. */
function rooms(more: { wall?: Partial<Material>; floor?: Partial<Material>; parts?: Part[] } = {}): Job {
  const job = newJob('j', 'J', 'mm'), mortar = (id: string, area: number, own: object = {}): Material => ({ ...newMaterial('mortar'), id, name: id, product: 'x-mortar', sku: 'X50', pack: { kind: 'bag', pieces: null, area, litres: null }, price: { amount: 30, per: 'pack' }, ...own }) as Material;
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] }, mortar('thick', 10e6, more.floor), mortar('thin', 5e6, more.wall));
  job.surfaces = [newSurface('floor', 'Floor', 'floor', 2000, 1000), newSurface('wall', 'Wall', 'wall', 3000, 1000)];
  job.layers = [['floor', 'thick'], ['wall', 'thin']].map(([s, m]) => ({ ...newField(`f-${s}`, 'Field', s, 't'), edgeJoint: 0, mortar: m }));
  job.parts = more.parts ?? [];
  return readJob(writeJob(job));
}
const mortars = (job: Job) => jobTakeoff(job).items.filter(i => i.material.type === 'mortar').map(i => [i.material.id, i.packs, i.cost]);

test('two coverages of one mortar are one bag, not one each', () => {
  const t = jobTakeoff(rooms()); assert.deepEqual(mortars(rooms()), [['thick', 0, 0], ['thin', 1, 30]]);
  assert.equal(t.items.find(i => i.material.id === 'thick')!.shared, '0.22 of a bag, from the bags bought for the tile'); assert.match(t.items.find(i => i.material.id === 'thin')!.notes.join(' '), /for 2 lines of this list together: 0\.88 bags in all/);
  assert.equal(t.total, 30);
  assert.match(buyingTable(rooms()), /0\.22 of a bag, from/); assert.match(buyingCsv(rooms()), /0\.22 of a bag, from/);
});

test('mortar behind the tile comes from the same bags, and another item number does not', () => {
  // 2 m² of floor at 4 m² a bag is 0.55 of a bag: 1.43 in all, so two bags.
  const bed = (own: Partial<Part> = {}): Part => ({ id: 'bed', name: 'Bed', maker: '', sku: 'X50', product: 'x-mortar', count: 1, unit: 'bag', note: '', price: 30, source: '', verified: false, counts: { by: 'area', on: ['floors'], step: [0, 0], per: 4e6, less: 0 }, ...own }) as Part;
  const job = rooms({ parts: [bed()] }), [part] = jobTakeoff(job).parts; assert.deepEqual(mortars(job), [['thick', 0, 0], ['thin', 2, 60]]); assert.deepEqual([part.part.count, part.cost, part.shared], [0, 0, '0.55 of a bag, from the bags bought for the tile']);
  const other = rooms({ parts: [bed({ sku: 'Y50' })] }); assert.deepEqual([jobTakeoff(other).parts[0].part.count, jobTakeoff(other).total], [1, 60]);
  // A number that somebody typed stays what they typed.
  const typed = jobTakeoff(rooms({ parts: [bed({ counts: undefined, count: 3 })] })); assert.deepEqual([typed.parts[0].part.count, typed.parts[0].shared, typed.total], [3, undefined, 120]);
});

test('bags on hand are taken off once, and a line without a price does not hide what the other costs', () => {
  const job = { ...rooms(), onHand: [{ material: 'thick', count: 1 }] }; assert.deepEqual(mortars(job as Job), [['thick', 0, 0], ['thin', 0, 0]], 'the bag that is there holds both');
  assert.deepEqual(mortars({ ...job, onHand: [{ material: 'thick', count: 1 }, { material: 'thin', count: 1 }] } as Job), [['thick', 0, 0], ['thin', 0, 0]]);
  assert.deepEqual(mortars(rooms({ wall: { price: null } })), [['thick', 1, 30], ['thin', 0, 0]]);
});

test('the marble bathroom takes five grey bags, where each line by itself asked for seven', () => {
  const t = jobTakeoff(readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'))), grey = [...t.items.filter(i => i.material.sku === 'SETA50G').map(i => i.packs), ...t.parts.filter(p => p.part.sku === 'SETA50G').map(p => p.part.count)];
  // 0.19 and 2.62 for tile; 0.35, 0.33 and 0.48 behind it, with 10% waste 0.38, 0.36 and 0.53: 4.08 in all.
  assert.deepEqual(grey.toSorted(), [0, 0, 0, 0, 5]);
});
