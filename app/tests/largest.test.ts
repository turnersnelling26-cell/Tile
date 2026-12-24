// The start with the largest cuts, against walls worked out by hand (mm, 300 x 300 tile with 3 mm joints unless told).
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseProblems } from '../src/core/courses.ts';
import { largestCuts } from '../src/core/largest.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { cutAt, edgeCuts, repeatOf, roomBox } from '../src/core/place.ts';
import { readJob, type FieldLayer, type Job, type Opening, type Surface } from '../src/core/job.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { rect } from '../src/core/geometry.ts';
import { shower } from '../samples/walk-in-shower.ts';

const make = (surfaces: Surface[], pattern: FieldLayer['pattern'] = { type: 'grid' }, size: [number, number] = [300, 300]): Job => {
  const job = newJob('t', 'T', 'mm'), tile = { ...newMaterial('tile'), id: 'tile', shape: 'rectangle' as const, size, thickness: 8 }, grout = { ...newMaterial('grout'), id: 'grout' };
  return readJob(JSON.stringify({ ...job, materials: [tile, grout], surfaces, layers: surfaces.map(s => ({ ...newField(`${s.id}-tile`, 'Tile', s.id, 'tile', 'grout'), pattern, joint: 3, edgeJoint: 0, origin: [0, 0] })) }));
};
const wall = (w: number, h: number, openings: Opening[] = []): Surface => ({ ...newSurface('wall', 'Wall', 'wall', w, h), openings });
const cuts = (job: Job, i = 0) => { const l = job.layers[i] as FieldLayer, own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)!, r = repeatOf(job, l)!, b = roomBox(own.room)!; return (['left', 'right', 'bottom', 'top'] as const).map(e => +cutAt(r, b, e).toFixed(1)); };
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a wall gets equal cuts, or whole tile where it fits', () => {
  // 1000 wide: 303 k + the two cuts + 3. With 2 whole tiles 1000 - 609 = 391 are left: 195.5 at each end. From a corner, three tiles and three joints (909) leave 91.
  const best = largestCuts(make([wall(1000, 600)]), ['wall-tile'])!, [left, right, bottom, top] = cuts(best.job);
  near(left + right, 391, 0.1); assert.ok(Math.min(left, right) > 150); assert.ok(Math.min(bottom, top) > 140, `${bottom} ${top}`); near(best.was, 91, 0.1); assert.ok(best.now > 140);
  // Exactly three tiles and two joints: all whole, wherever it lay before.
  const fits = make([wall(906, 906)]); (fits.layers[0] as FieldLayer).origin = [100, 71];
  assert.deepEqual(cuts(largestCuts(fits, ['wall-tile'])!.job), [300, 300, 300, 300]);
  // 1000 x 604.5 is two whole rows, their joint and 1.5 mm: they stand on the edge, not somewhere in a joint, which would leave a wider gap below than was asked for.
  const over = largestCuts(make([wall(1000, 604.5)]), ['wall-tile'])!, low = layoutSurface(over.job, 'wall').layers[0].pieces.map(p => Math.min(...p.shape.outer.map(q => q[1]))); near(Math.min(...low), 0, 0.01);
  // What is best already is left alone.
  assert.deepEqual(largestCuts(best.job, ['wall-tile'])!.moved, []);
});

test('a strip narrower than a tile gets one piece across, not two', () => {
  const best = largestCuts(make([wall(1000, 250)]), ['wall-tile'])!, own = layoutSurface(best.job, 'wall').layers[0];
  assert.equal(new Set(own.pieces.map(p => p.whole[0][1].toFixed(1))).size, 1); assert.equal(own.pieces.every(p => Math.abs(Math.max(...p.shape.outer.map(q => q[1])) - Math.min(...p.shape.outer.map(q => q[1])) - 250) < 0.1), true);
});

test('rows that take turns are all looked at, and the edges of a window count too', () => {
  // Half bond on 1515 = 5 tiles: from the corner whole and half tile take turns, and nothing is better.
  const half = largestCuts(make([wall(1512, 600)], { type: 'running-bond', offset: 0.5 }), ['wall-tile'])!; assert.ok(half.now >= 148);
  const window: Opening = { id: 'w', name: 'Window', type: 'window', outline: rect(620, 400, 500, 500) }, job = make([wall(1800, 1300, [window])]), best = largestCuts(job, ['wall-tile'])!;
  const sizes = (j: Job) => { const l = layoutSurface(j, 'wall').layers[0]; return edgeCuts(j, l.layer as FieldLayer, l.room, l.pieces).flatMap(c => c.full ? [300] : c.sizes); };
  assert.ok(Math.min(...sizes(best.job)) > Math.min(...sizes(job)) + 20, `${sizes(job)} -> ${sizes(best.job)}`); near(Math.min(...sizes(best.job).map(s => Math.min(150, s))), best.now, 2);
});

test('the walls of a shower move together: rows still meet, no strip is left, and hexagons stay where they are', () => {
  const start = shower(), first = { ...start, layers: start.layers.map(l => l.type === 'field' && l.surface !== 'shower-floor' && l.surface !== 'shower-niche-back' ? { ...l, origin: [0, l.origin[1] + 40] as [number, number] } : l) };
  const best = largestCuts(first, first.layers.map(l => l.id))!; assert.ok(best.now > 2.5 * 25.4, String(best.now / 25.4)); assert.ok(best.was < 25.4);
  for (const s of best.job.surfaces) assert.deepEqual(courseProblems(best.job, s), []);
  assert.deepEqual(best.job.layers.find(l => l.surface === 'shower-floor'), first.layers.find(l => l.surface === 'shower-floor'));
  assert.equal(largestCuts(first, ['shower-floor-tile']), null);
  // One wall asked for: the others go up or down with it, but not sideways.
  const one = largestCuts(first, ['shower-back-wall-tile'])!, left = (j: Job) => (j.layers.find(l => l.surface === 'shower-left-wall') as FieldLayer).origin; assert.equal(left(one.job)[0], left(first)[0]); assert.notEqual(left(one.job)[1], left(first)[1]);
});
