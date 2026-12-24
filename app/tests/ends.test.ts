// Tile that stops in the middle of a surface: where its ends are, the trim there, and what follows from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, rect, type Ring } from '../src/core/geometry.ts';
import { FormatError } from '../src/core/schema.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { sceneMark, surfaceMark } from '../src/core/marks.ts';
import { endRuns, endTrim, freeEnds } from '../src/core/sides.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { packageHtml } from '../src/install/package.ts';
import { buildScene } from '../src/view/scene.ts';

const near = (a: number, b: number, by = 0.001) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
/** A wall 3000 x 2400 with 100 x 100 tile, joints 2 and edge gap 2, over part of it. */
function half(region: Ring): Job {
  const job = newJob('h', 'H', 'mm'), strip = { ...newMaterial('strip'), id: 'trim', name: 'End trim', size: [2500, 10] as [number, number] };
  job.surfaces = [newSurface('w', 'Wall', 'wall', 3000, 2400)]; job.materials.push(strip);
  Object.assign(job.materials[0], { size: [100, 100], thickness: 8 });
  job.layers = [{ ...newField('f', 'Low tile', 'w', job.materials[0].id), region, pattern: { type: 'grid' }, joint: 2, edgeJoint: 2 }];
  return job;
}
const field = (job: Job) => job.layers[0] as FieldLayer, trimmed = (job: Job, shows = 3): Job => ({ ...job, layers: [{ ...field(job), trim: { strip: 'trim', shows } }, ...job.layers.slice(1)] });
const lengths = (job: Job) => freeEnds(job, job.layers[0]).map(e => [e.side.side, Math.round(e.from), Math.round(e.to)]);

test('tile half way up a wall has one free end, less what is in the way', () => {
  const job = half(rect(0, 0, 3000, 1000));
  assert.deepEqual(lengths(job), [[2, 0, 3000]], 'only its top: the other sides are the edges of the wall');
  job.surfaces[0].openings = [newOpening('d', 'Door', 'door', 500, 0, 900, 2000)];
  // Along the top from right to left: 3000 to 1400, and 500 to 0.
  assert.deepEqual(lengths(job).sort(), [[2, 0, 1600], [2, 2500, 3000]]);
  assert.deepEqual(lengths(half(rect(1000, 0, 500, 2400))), [[1, 0, 2400], [3, 0, 2400]], 'an upright stripe');
  assert.deepEqual(freeEnds({ ...job, layers: [{ ...field(job), region: null }] }, { ...field(job), region: null }), []);
  // Other tile past the end, a border along it, or tile behind it all: nothing is free there.
  const more = half(rect(0, 0, 3000, 1000)), upper = { ...field(more), id: 'g', region: rect(0, 1000, 1800, 1400) };
  assert.deepEqual(lengths({ ...more, layers: [field(more), upper] }), [[2, 0, 1197]], 'free as far as a joint and 1 mm from the tile above');
  assert.deepEqual(lengths({ ...more, layers: [field(more), { ...upper, region: null }] }), []);
});

test('the trim takes its place from the tile, and is bought, drawn and listed', () => {
  const bare = half(rect(0, 0, 3000, 1000)), job = trimmed(bare), top = (j: Job) => bounds(layoutSurface(j, 'w').layers[0].pieces.map(p => p.shape.outer)).y1;
  // Without trim the tile stops at 1000 - 2. With one that shows 3, at 1000 - 3 - 2.
  near(top(bare), 998); near(top(job), 995);
  const [strip] = endTrim(job, job.layers[0]), b = bounds([strip.outer]); assert.deepEqual([b.x0, b.x1, b.y0, b.y1].map(v => +v.toFixed(3)), [0, 3000, 997, 1000]); near(area([strip]), 9000, 1);
  // 3000 in pieces of 2500: one whole, and one for the rest.
  const buy = (j: Job) => jobTakeoff(j).items, item = buy(job).find(i => i.material.id === 'trim')!; assert.deepEqual([item.used, item.need], [3000, 2]);
  assert.equal(buy(bare).some(i => i.material.id === 'trim'), false);
  assert.ok(buy(bare).some(i => i.notes.some(n => /edge shows along 3\.00 m where the tile stops/.test(n)))); assert.ok(!buy(job).some(i => i.notes.some(n => /where the tile stops/.test(n))));
  assert.match(packageHtml(job, 'today'), /Low tile, where it stops at the top<\/td><td class="n">3000 mm<\/td><td>End trim, showing 3 mm/); assert.match(packageHtml(bare, 'today'), /where it stops at the top.*needs a finished edge/);
  assert.match(packageHtml(job, 'today'), /data-edge="end"/);
  // In 3D it stands from the wall to the face of the tile.
  const names = (j: Job) => { const all: string[] = []; const made = buildScene(j, false); made.scene.traverse(o => { if (o.name) all.push(o.name); }); return all; };
  assert.ok(names(job).includes('w/f/trim')); assert.ok(!names(bare).includes('w/f/trim'));
});

test('round a corner trim is cut, along a curve it runs on', () => {
  const box = half(rect(500, 500, 1000, 800)); assert.deepEqual(endRuns(freeEnds(box, box.layers[0])).map(Math.round), [1000, 800, 1000, 800]);
  const arch: Ring = [[500, 0], [1500, 0], ...Array.from({ length: 25 }, (_, i): [number, number] => [1000 + 500 * Math.cos(i / 24 * Math.PI), 1000 + 500 * Math.sin(i / 24 * Math.PI)])], round = half(arch), runs = endRuns(freeEnds(round, round.layers[0]));
  // Up one side, over the half circle and down the other, in one.
  assert.equal(runs.length, 1); near(runs[0], 2000 + 24 * 2 * 500 * Math.sin(Math.PI / 48), 0.5);
});

test('trim is saved, checked, and shows as a change without disturbing older marks', () => {
  const bare = half(rect(0, 0, 3000, 1000)), job = trimmed(bare);
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.throws(() => writeJob({ ...job, layers: [{ ...field(job), trim: { strip: 'nothing', shows: 3 } }] }), FormatError); assert.throws(() => writeJob({ ...job, layers: [{ ...field(job), trim: { strip: job.materials[0].id, shows: 3 } }] }), /is not a strip/);
  const mark = (j: Job) => surfaceMark(j, j.surfaces[0], layoutSurface(j, 'w')); assert.notEqual(mark(job), mark(bare)); assert.notEqual(sceneMark(job), sceneMark(bare));
  // A mark made before there was such a trim still fits: the field is left out while it is not used.
  const { trim: _, ...old } = field(bare); assert.equal(sceneMark({ ...bare, layers: [old as FieldLayer] }), sceneMark(bare));
});
