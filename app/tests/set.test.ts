// Tile that is sold together, by the sheet or the box, and what the fingerprint of a picture takes from field tile. Amounts are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withPattern } from '../src/core/companions.ts';
import { checkJob, readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { usedBy } from '../src/core/library.ts';
import { jobMarks, sceneMark } from '../src/core/marks.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { packageHtml } from '../src/install/package.ts';

const near = (a: number, b: number, off: number) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`);
/** A checkerboard of 97 mm tile with 3 mm joints, bought as sheets that cover 90,000 mm² at 12 each. */
function board(width: number, patch: Partial<FieldLayer> = {}): Job {
  const job = newJob('t', 'T', 'mm'), main = { ...job.materials.find(m => m.id === 'sand-matte-12x12')!, id: 'main', name: 'Main', size: [97, 97] as [number, number] };
  const kit = { ...newMaterial('set'), id: 'kit', name: 'Checker sheet', pack: { kind: 'sheet' as const, pieces: null, area: 90000, litres: null }, price: { amount: 12, per: 'pack' as const } };
  job.materials = [main, { ...main, id: 'red', name: 'Red' }, kit, ...job.materials.filter(m => m.type === 'grout')];
  job.surfaces = [newSurface('s', 'Floor', 'floor', width, 400)];
  job.layers = [{ ...newField('l', 'Tile', 's', 'main'), pattern: { type: 'grid' }, joint: 3, edgeJoint: 0, mix: { type: 'alternate', material: 'red' }, soldAs: 'kit', ...patch }];
  return checkJob(job);
}
const line = (job: Job) => jobTakeoff(job).items.find(i => i.material.id === 'kit')!;

test('tile bought as a set is counted by what a sheet covers, and its tiles are not listed apart', () => {
  // 600 x 400 with 10% waste is 264,000 mm²: three sheets of 90,000.
  const job = board(600), kit = line(job);
  near(kit.used, 240000, 1); near(kit.need, 264000, 1); assert.deepEqual([kit.packs, kit.cost], [3, 36]);
  assert.deepEqual(jobTakeoff(job).items.map(i => i.material.id), ['kit', 'grout-white']);
  assert.match(kit.notes.join(), /Holds Main, Red, which are not listed apart/);
  // In 650 the seventh column is cut, and its tiles still count whole: about 700 x 400.
  near(line(board(650)).used, 280000, 1000);
  assert.deepEqual(jobTakeoff(board(600, { soldAs: null })).items.map(i => i.material.id), ['main', 'red', 'grout-white']);
  assert.equal(usedBy(job, 'kit').length, 1);
  assert.match(packageHtml(job, 'today'), /Checker sheet/);
  assert.match(buyingCsv(job), /Checker sheet,,,Tile set or sheet,0\.24,m2/);
});

test('a set without its coverage says what is missing', () => {
  const job = board(600);
  job.materials.find(m => m.id === 'kit')!.pack.area = null;
  assert.equal(line(job).cost, null); assert.match(line(job).notes.join(), /Enter the area one sheet covers, joints included, to count sheets/);
});

test('only a set can be what tile is bought as, and it cannot be laid itself', () => {
  assert.throws(() => board(600, { soldAs: 'red' }), /is not a set/);
  assert.throws(() => board(600, { soldAs: 'gone' }), /no material "gone"/);
  assert.throws(() => board(600, { material: 'kit' }), /not a tile/);
  const job = board(600);
  assert.equal(withPattern(job, job.layers[0] as FieldLayer, 'herringbone')!.layer.soldAs, null); // a set is made for its pattern
});

test('pictures from before there was mixed tile do not count as out of date, and a mix does change them', () => {
  const job = board(600, { mix: null, soldAs: null }), l = job.layers[0] as FieldLayer, mark = sceneMark(job);
  // What the version before this one made of the same file: of its picture, and of its wall for an approval.
  const old = readJob(readFileSync(new URL('./fixtures/job-v14.json', import.meta.url), 'utf8'));
  assert.equal(sceneMark(old), '656f20fbc4890268'); assert.deepEqual([...jobMarks(old)], [['mural-wall', '63ace4f6a3b0a1f4']]);
  assert.equal(sceneMark({ ...job, layers: [{ ...l, soldAs: 'kit' }] }), mark);
  assert.notEqual(sceneMark({ ...job, layers: [{ ...l, mix: { type: 'alternate', material: 'red' } }] }), mark);
  assert.notEqual(sceneMark({ ...job, layers: [{ ...l, swaps: [{ tile: '0:0', material: 'red' }] }] }), mark);
});
