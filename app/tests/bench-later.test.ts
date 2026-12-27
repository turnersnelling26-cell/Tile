// A bench put into a shower that is drawn, and taken out again. The measure is the shower that the form builds with that bench: over a drain along the back wall its floor is the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Surface } from '../src/core/job.ts';
import { addBench, benchesIn, resizeBench, takeBench } from '../src/core/seats.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { surfaceProblems, toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { resizeSpace } from '../src/install/resize.ts';

const IN = inches(1), base: Shower = { ...newShower('in', 2), height: 96 * IN }, point: Shower = { ...base, drain: { type: 'point', fromLeft: 30 * IN, fromBack: 18 * IN, size: 4 * IN } };
const jobOf = (s: Shower): Job => { const b = buildShower(s); assert.deepEqual(b.problems, []); return readJob(writeJob({ ...startedJob('t', 'T', 'in'), surfaces: b.surfaces, layers: b.surfaces.filter(x => x.type === 'wall').map(x => newField(`f-${x.id}`, 'Tile', x.id)) })); };
/** Every corner of the one lies on a corner of the other. */
function alike(got: Surface[], want: Surface[], off = 1.5) {
  assert.deepEqual(got.map(s => s.id).sort(), want.map(s => s.id).sort());
  for (const w of want) { const g = got.find(s => s.id === w.id)!, [a, b] = [w, g].map(s => s.outline.map(p => toRoom(s, p))), to = (p: number[], all: number[][]) => Math.min(...all.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))); for (const p of a) assert.ok(to(p, b) < off, `${w.id}: no corner at ${p.map(v => (v / 25.4).toFixed(2))}`); for (const p of b) assert.ok(to(p, a) < off, `${w.id}: a corner too many at ${p.map(v => (v / 25.4).toFixed(2))}`); }
}

test('it lies where the form would draw it, on either side', () => {
  for (const along of ['left', 'right'] as const) {
    const job = jobOf(base), want = buildShower({ ...base, bench: { along, depth: 14 * IN, height: 18 * IN } }), floor = want.surfaces.find(s => s.id.endsWith('bench-front'))!, feet = floor.outline.map(p => toRoom(floor, p)[2]).filter(z => z < 17 * IN), made = addBench(job, `shower-${along}-wall`, { depth: 14 * IN, up: 18 * IN - Math.max(...feet) });
    alike(made.job.surfaces, want.surfaces); assert.match(made.notes.join('\n'), /46 in long/); assert.ok(made.made.every(id => made.job.layers.some(l => l.surface === id)), 'tiled like the wall');
    alike(takeBench(made.job, made.made[1]).job.surfaces, job.surfaces); assert.deepEqual(takeBench(made.job, made.made[0]).job.layers.map(l => l.id), job.layers.map(l => l.id));
  }
});

test('on a pan of four slopes, along every wall, in and out again', () => {
  for (const wall of ['back', 'left', 'right']) {
    const job = jobOf(point), made = addBench(job, `shower-${wall}-wall`, { depth: 13 * IN }); for (const s of made.job.surfaces) assert.deepEqual(surfaceProblems(s), [], s.name);
    assert.equal(benchesIn(made.job).length, 1); alike(takeBench(made.job, made.made[0]).job.surfaces, job.surfaces);
    const deep = resizeBench(made.job, made.made[0], { depth: 11 * IN }), is = benchesIn(deep.job)[0]; assert.ok(Math.abs(is.depth - 11 * IN) < 0.1 && Math.abs(is.up - 18 * IN) < 0.1);
  }
});

test('the shower takes another size with its bench, which keeps its own', () => {
  const made = addBench(jobOf(point), 'shower-left-wall', { depth: 13 * IN }).job, { job, space } = resizeSpace(made, 'shower-floor-left', { depth: 42 * IN }), is = benchesIn(job)[0]; assert.ok(Math.abs(space.depth - 42 * IN) < 0.1); assert.ok(Math.abs(is.to - is.from - 42 * IN) < 0.2 && Math.abs(is.depth - 13 * IN) < 0.1); assert.deepEqual(job.surfaces.map(s => s.id), made.surfaces.map(s => s.id));
});

test('what cannot be is refused in words', () => {
  assert.throws(() => addBench(jobOf(base), 'shower-back-wall'), /stand on Linear drain/); assert.throws(() => addBench(jobOf(point), 'shower-left-wall', { depth: 30 * IN }), /stand on the drain/); assert.throws(() => addBench(jobOf(point), 'shower-left-wall', { up: 3 * IN }), /higher than the curb/);
  const niche = jobOf({ ...point, niches: [{ wall: 'left', across: 20 * IN, up: 14 * IN, width: 12 * IN, height: 12 * IN, depth: 3.5 * IN }] }); assert.throws(() => addBench(niche, 'shower-left-wall'), /cover Niche/); assert.ok(bounds([niche.surfaces[0].outline]));
  const one = addBench(jobOf(point), 'shower-left-wall', { depth: 12 * IN }).job; assert.throws(() => addBench(one, 'shower-left-wall'), /already/); assert.throws(() => addBench(one, 'shower-back-wall', { depth: 12 * IN }), /no floor under all of it|floor under all/);
});
