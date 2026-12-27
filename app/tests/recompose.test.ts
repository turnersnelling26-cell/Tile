// A composed design worked out again after the job has changed, from the recipe that is kept in it (core/compose.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, driftedFrom, recompose } from '../src/core/compose.ts';
import { describeChanges } from '../src/core/changes.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';

function start(): Job {
  let job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: ['a', 'b'].map(id => newSurface(id, id.toUpperCase(), 'wall', 1000, 800)), layers: [] }; const one = job.materials.find(m => m.id === 'sand-matte-12x12')!;
  job = { ...job, materials: [...job.materials, ...['dark', 'mid', 'pale'].map((id, i): Material => ({ ...one, id, name: id, color: ['#222222', '#777777', '#dddddd'][i], size: [100, 100], motif: { kind: 'half', colors: ['#ffffff', '#000000'] } }))] };
  for (const s of job.surfaces) job = lay(job, s.id); return job;
}
const lay = (job: Job, id: string, pattern = 'grid') => cover(job, job.surfaces.find(s => s.id === id)!, job.materials.find(m => m.id === 'pale')!, { pattern, grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
const at = (job: Job, id: string) => layoutSurface(job, id).layers[0].pieces.map(p => ({ id: p.material.id, turn: p.turn ?? 0, y: p.whole.reduce((n, q) => n + q[1], 0) / p.whole.length })), layer = (job: Job, id: string) => job.layers.find(l => l.surface === id) as FieldLayer;
const both = (job: Job) => compose(job, { surfaces: ['a', 'b'], unit: 1, tiles: { low: 'dark', high: 'pale' }, paint: [{ tiles: ['low', 'high'], tone: 'y > 400', spread: 0 }], turn: [{ turn: 'circles' }] }).job;

test('the recipe is saved with the job, and working it out again on the same job changes nothing', () => {
  const job = both(start()); assert.deepEqual(readJob(writeJob(job)), job); assert.equal(job.composed!.length, 1); assert.deepEqual(job.composed![0].tiles, { low: 'dark', high: 'pale' }); assert.deepEqual(recompose(job).job, job);
});
test('after tile is moved, a wall grows, a niche comes in or the pattern changes, the picture is right again', () => {
  const right = (job: Job) => { for (const id of ['a', 'b']) for (const p of at(job, id)) assert.equal(p.id, p.y > 400 ? 'pale' : 'dark', `${id} ${p.y}`); }, job = both(start()); right(job);
  const moved: Job = { ...job, layers: job.layers.map(l => ({ ...l, origin: [20, 230] }) as FieldLayer) }; assert.throws(() => right(moved)); right(recompose(moved).job);
  const grown: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: [[0, 0], [1500, 0], [1500, 1300], [0, 1300]] })) }; right(recompose(grown).job); assert.ok(recompose(grown).tiles.reduce((n, t) => n + t.count, 0) > 300);
  const niche: Job = { ...job, surfaces: job.surfaces.map((s, i) => i ? s : { ...s, openings: [{ id: 'n', name: 'Niche', type: 'niche', outline: [[300, 300], [600, 300], [600, 600], [300, 600]] }] }) }; right(recompose(niche).job);
  const again = lay(lay(job, 'a'), 'b'); assert.equal(layer(again, 'a').turns, undefined); const back = recompose(again).job; right(back); assert.ok(at(back, 'a').some(p => p.turn)); 
  assert.throws(() => recompose(lay(job, 'a', 'running-bond').layers.length ? lay(lay(job, 'a', 'running-bond'), 'b', 'running-bond') : job), /composition over a, b: “circles” is for square tile in straight rows/);
});
test('one part can change while the rest stays', () => {
  const job = both(start()), turned = recompose(job, { turn: [{ turn: 'pinwheel' }] }).job; assert.deepEqual(layer(turned, 'a').swaps, layer(job, 'a').swaps); assert.notDeepEqual(layer(turned, 'a').turns, layer(job, 'a').turns); assert.deepEqual(turned.composed![0].paint, job.composed![0].paint);
  const paint = recompose(job, { surfaces: ['b', 'a'], paint: [{ tiles: ['high'] }] }).job; assert.ok(at(paint, 'a').every(p => p.id === 'pale')); assert.deepEqual(layer(paint, 'a').turns, layer(job, 'a').turns);
  const mid = recompose(job, { tiles: { low: 'mid' } }).job; assert.deepEqual(new Set(at(mid, 'b').map(p => p.id)), new Set(['mid', 'pale'])); assert.deepEqual(mid.composed![0].tiles, { low: 'mid', high: 'pale' });
});
test('a later composition of one wall stays on top, and one that is wholly covered goes', () => {
  const job = compose(both(start()), { surfaces: ['b'], unit: 1, paint: [{ tiles: ['mid'] }] }).job; assert.equal(job.composed!.length, 2); assert.deepEqual(recompose(job).job, job);
  const first = recompose(job, { surfaces: ['a', 'b'], tiles: { low: 'mid' } }).job; assert.ok(at(first, 'b').every(p => p.id === 'mid')); assert.ok(at(first, 'a').some(p => p.id === 'pale')); assert.equal(first.composed!.length, 2); assert.deepEqual(first.composed!.map(r => r.surfaces.length), [2, 1]);
  assert.equal(both(job).composed!.length, 1); assert.throws(() => recompose(job, { paint: [{ tiles: ['mid'] }] }), /More than one composition is kept.*a, b; b/); assert.throws(() => recompose(job, { surfaces: ['a'] }), /Nothing was composed over a together/);
});
test('what is gone is named, and the job still opens', () => {
  const job = both(start()), less: Job = { ...job, surfaces: job.surfaces.filter(s => s.id === 'a'), layers: job.layers.filter(l => l.surface === 'a') }; readJob(writeJob(less)); assert.throws(() => recompose(less), /names “b”, which is no longer in the job. Compose again with the surfaces there are: a\./);
  const bare = lay(lay(job, 'a'), 'b'), none: Job = { ...bare, materials: bare.materials.filter(m => m.id !== 'dark') }; readJob(writeJob(none)); assert.throws(() => recompose(none), /no tile “dark” in this job. It was called “low”: give another with “tiles”/); assert.ok(recompose(none, { tiles: { low: 'mid' } }).job); assert.throws(() => recompose(start()), /Nothing is composed/);
  assert.deepEqual(describeChanges(job, { ...job, composed: undefined }), ['Recipe of the composed walls: removed']);
});
test('the app knows when a composed wall no longer lies as its recipe says', () => {
  const job = both(start()); assert.equal(driftedFrom(start()), null); assert.deepEqual(driftedFrom(job), { surfaces: [], why: null });
  const moved: Job = { ...job, layers: job.layers.map(l => l.surface === 'a' ? { ...l, origin: [20, 230] } as FieldLayer : l) }; assert.deepEqual(driftedFrom(moved)!.surfaces, ['a']); assert.deepEqual(driftedFrom(recompose(moved).job)!.surfaces, []);
  const byHand: Job = { ...job, layers: job.layers.map(l => l.surface === 'b' && l.type === 'field' ? { ...l, swaps: l.swaps.slice(1) } : l) }; assert.deepEqual(driftedFrom(byHand)!.surfaces, ['b']);
  assert.match(driftedFrom({ ...job, surfaces: job.surfaces.filter(s => s.id === 'a'), layers: job.layers.filter(l => l.surface === 'a') })!.why!, /no longer in the job/);
});
