// Joints and level faces: what uneven tile, long tile and tile of different thickness lead to, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect } from '../src/core/geometry.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { evenness, levelled, levelProblems, rowShift, stepFromBow } from '../src/core/level.ts';
import { newBorder, newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { packageHtml } from '../src/install/package.ts';

function floor(m: Partial<Material>, l: Partial<FieldLayer> = {}): Job {
  const job = newJob('j', 'J', 'mm'), tile = { ...newMaterial('tile'), id: 't', name: 'Plank', size: [600, 300] as [number, number], thickness: 9, ...m };
  job.materials.push(tile); job.surfaces = [newSurface('s', 'Floor', 'floor', 2000, 1500)];
  job.layers = [{ ...newField('f', 'Field', 's', 't'), joint: 3, bed: 3, pattern: { type: 'grid' }, ...l }];
  return job;
}
const said = (job: Job) => levelProblems(job, layoutSurface(job, 's'));
const bond = (offset: number): Partial<FieldLayer> => ({ pattern: { type: 'running-bond', offset } });

test('the joint has to be three times the difference in size, or what the user sets', () => {
  assert.deepEqual(said(floor({})), [], 'nothing is said about what is not known');
  assert.deepEqual(said(floor({ spread: { size: 1, bow: null } })), []); // 3 x 1 mm is the joint there is
  const job = floor({ spread: { size: 1.2, bow: null } });
  assert.equal(said(job).length, 1); assert.match(said(job)[0], /up to 1\.2 mm in size.*3 times that, 3\.6 mm\. It is 3 mm\./);
  job.rules.jointPerSpread = 2;
  assert.deepEqual(said(job), []);
});

test('long tile may move by a third in each row, but not by half', () => {
  assert.deepEqual([0.5, 1 / 3, 0.7, 0, 1].map(o => +rowShift(floor({}, bond(o)).layers[0]).toFixed(3)), [0.5, 0.333, 0.3, 0, 0]);
  assert.match(said(floor({}, bond(0.5)))[0], /move by 50%.*over 381 mm long your limit is 33%/);
  for (const o of [1 / 3, 0.333, 2 / 3]) assert.deepEqual(said(floor({}, bond(o))), []);
  assert.deepEqual(said(floor({ size: [300, 600] }, bond(0.5))), [], 'the short side is the one that moves');
  assert.deepEqual(said(floor({ size: [381, 300] }, bond(0.5))), [], 'exactly at the limit');
});

test('bowed tile makes a step that depends on how far the rows move', () => {
  // A bow of 1.5: half way along, the next tile is 1.5 higher than the end beside it. A third along it is 4 x 1/3 x 2/3 = 8/9 of that.
  assert.equal(stepFromBow(1.5, 0.5), 1.5); assert.ok(Math.abs(stepFromBow(1.5, 1 / 3) - 4 / 3) < 1e-9); assert.equal(stepFromBow(1.5, 0), 0);
  const bow = { spread: { size: null, bow: 1.5 } };
  assert.match(said(floor({ ...bow, size: [300, 100] }, bond(0.5))).join(), /up to 1\.5 mm out of flat.*about 1\.5 mm apart.*limit is ≈ 0\.8 mm/);
  assert.deepEqual(said(floor(bow)), [], 'in a grid ends lie beside ends');
  assert.equal(evenness(floor(bow).materials.at(-1)!, 'mm'), 'up to 1.5 mm out of flat');
});

test('tile of another thickness next to it is found, and bedded level with one button', () => {
  const job = floor({}), thin = { ...newMaterial('tile'), id: 'thin', name: 'Thin', size: [100, 100] as [number, number], thickness: 6 };
  job.materials.push(thin);
  const panel = (x: number): FieldLayer => ({ ...newField('p', 'Panel', 's', 'thin'), pattern: { type: 'grid' }, bed: 3, region: rect(x, 300, 400, 400) });
  job.layers.push(panel(500));
  assert.deepEqual(said(job).length, 1); assert.match(said(job)[0], /^Field stands 3 mm proud of Panel next to it/);
  const level = { ...job, layers: levelled(job, job.surfaces[0]) };
  assert.deepEqual(level.layers.map(l => l.bed), [3, 6]); assert.deepEqual(said(level), []);
  // A border of the thin tile counts too. Two areas that do not touch are left alone.
  const { layer } = newBorder('b', 'Border', 's', thin, job.materials, 'grout-white');
  assert.match(said({ ...job, layers: [job.layers[0], { ...layer, bed: 3 }] }).join(), /Field stands 3 mm proud of Border/);
  assert.deepEqual(said({ ...job, layers: [{ ...job.layers[0], region: rect(0, 0, 400, 1500) } as FieldLayer, panel(600)] }), []);
});

test('the job package says how level to set it and how even the tile is', () => {
  const html = packageHtml(floor({ spread: { size: 0.5, bow: 1 } }), 'today');
  assert.match(html, /no tile edge stands more than your limit of 0\.8 mm above the next one, beyond what the bow/); assert.match(html, /size differs by up to 0\.5 mm, up to 1 mm out of flat/);
});
