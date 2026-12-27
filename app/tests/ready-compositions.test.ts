// Compositions made with sliders (core/readyCompositions.ts): what they write is an ordinary recipe, and it is known again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { driftedFrom, recompose } from '../src/core/compose.ts';
import { readJob, writeJob, type FieldLayer, type Job, type Material } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { composeReady, firstTones, insidesOf, laidOf, READY, retoned, startValues, tonesOf, wallsBeside, wallsToCompose, whichReady } from '../src/core/readyCompositions.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const WALLS = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], TONES = ['t0', 't1', 't2', 't3'];
function shower(motif = false, floor = false): { job: Job; layer: FieldLayer } {
  let job: Job = { ...startedJob('t', 'T', 'in'), surfaces: floor ? [{ ...newSurface('floor', 'Floor', 'floor', inches(60), inches(80)) }] : buildShower(newShower('in', 2)).surfaces, layers: [] }; const one = job.materials.find(m => m.id === 'sand-matte-12x12')!;
  job = { ...job, materials: [...job.materials, ...['#223344', '#556677', '#99aabb', '#e5e8ea'].map((color, i): Material => ({ ...one, id: `t${i}`, name: `T${i}`, color, size: motif ? [inches(8), inches(8)] : [inches(2), inches(8)], ...motif ? { motif: { kind: 'half', colors: ['#ffffff', '#000000'] } } : {} })), { ...one, id: 'plain', name: 'Plain', size: [inches(8), inches(8)] }] };
  const on = floor ? ['floor'] : WALLS; for (const id of on) job = cover(job, job.surfaces.find(s => s.id === id)!, job.materials.find(m => m.id === 't2')!, { pattern: motif ? 'grid' : 'running-bond', turned: motif ? 0 : 90, grout: job.materials.find(m => m.type === 'grout')!.id }).job;
  return { job, layer: job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === (on[1] ?? on[0]))! };
}
test('every ready composition uses all tones without a word of trouble, is saved, worked out again, and its sliders are found again', () => {
  for (const [motif, floor] of [[false, false], [true, false], [false, true]]) {
    const { job, layer } = shower(motif, floor), l = laidOf(job, layer), walls = floor ? ['floor'] : WALLS, tones = motif ? ['t2', 'plain'] : TONES, list = READY.filter(r => r.suits(l)); assert.equal(list.length, motif ? 1 : 7);
    for (const r of list) for (const how of ['start', 'min', 'max', 'odd'] as const) {
      const v = startValues(r, l); if (how !== 'start') r.sliders(l).forEach((s, i) => { v[s.id] = how === 'min' ? s.min : how === 'max' ? s.max : Math.min(s.max, s.min + s.step * (3 + 2 * i)); });
      const made = composeReady(job, layer, { ready: r.id, values: v, walls, tones }), all = made.tiles.reduce((n, t) => n + t.count, 0), what = `${r.id} ${how}`;
      if (how === 'start' && !motif) { assert.deepEqual(made.said, [], what); assert.equal(made.tiles.length, 4, what); assert.ok(made.tiles[0].count < 0.8 * all, `${what}: one tone covers nearly all`); }
      if (motif && how === 'start') assert.ok(made.turned! > 10);
      const kept = readJob(writeJob(made.job)); assert.deepEqual(kept, made.job); assert.deepEqual(recompose(kept).job, made.job, what); assert.deepEqual(driftedFrom(kept), { surfaces: [], why: null });
      const again = whichReady(kept, layer, kept.composed![0]); assert.equal(again?.ready, r.id, what); assert.deepEqual(composeReady(job, layer, { ready: r.id, values: again!.values, walls, tones }).job.layers, made.job.layers, what); if (how !== 'max' || r.id !== 'border') for (const s of r.sliders(l)) if (s.id !== 'dice') assert.equal(again!.values[s.id], v[s.id], `${what} ${s.id}`);
    }
  }
});
test('a recipe somebody wrote is not taken for one of ours, and its tiles can be changed', () => {
  const { job, layer } = shower(), r = { surfaces: WALLS, unit: 25.4, tiles: { a: 't0' }, paint: [{ tiles: ['a', 't3'], tone: 'y / h' }] }; assert.equal(whichReady(job, layer, r), null); assert.deepEqual(tonesOf(r), ['t0', 't3']);
  const next = retoned(r, id => id === 't3' ? 't1' : 't2'); assert.deepEqual(next.tiles, { a: 't2' }); assert.deepEqual(next.paint, [{ tiles: ['a', 't1'], tone: 'y / h' }]);
});
test('the walls of a shower stand side by side from left to right, whichever one it begins with', () => {
  const { job } = shower(); for (const id of WALLS) assert.deepEqual(wallsBeside(job, id), WALLS); assert.deepEqual(insidesOf(job, WALLS), []);
  assert.deepEqual(wallsBeside({ ...job, layers: job.layers.filter(l => l.surface !== WALLS[2]) }, WALLS[1]), WALLS.slice(0, 2), 'a bare wall is left out'); assert.deepEqual(wallsBeside(shower(false, true).job, 'floor'), ['floor']);
});
test('walls of a shower that are still bare are laid with the same tile and come into the picture; bare walls of a dry room wait to be asked', () => {
  const { job } = shower(), one = { ...job, layers: job.layers.filter(l => l.surface === WALLS[1]) }, field = one.layers[0] as FieldLayer, made = wallsToCompose(one, field);
  assert.deepEqual([made.row, made.on, made.fresh], [WALLS, WALLS, [WALLS[0], WALLS[2]]]); assert.deepEqual(made.job.layers.map(l => l.surface).sort(), [...WALLS].sort()); assert.equal(new Set(made.job.layers.map(l => l.id)).size, 3);
  const dry = { ...one, surfaces: one.surfaces.map(s => ({ ...s, wet: false })) }, asked = wallsToCompose(dry, field); assert.deepEqual([asked.row, asked.on], [WALLS, [WALLS[1]]]);
  const all = wallsToCompose(job, job.layers.find(l => l.surface === WALLS[1]) as FieldLayer); assert.equal(all.job, job); assert.deepEqual(all.fresh, []);
});
test('the first tones are near in hue and go from dark to light', () => {
  const t = (name: string, color: string) => ({ name, color }), from = [t('black', '#171a19'), t('navy', '#36394b'), t('petrol', '#3d656d'), t('clay', '#b0583f'), t('mustard', '#c99a32'), t('sage', '#adbcab'), t('bone', '#eeebe2')];
  assert.deepEqual(firstTones(t('sky', '#7a8796'), from).map(x => x.name), ['petrol', 'sky', 'sage', 'bone']); assert.deepEqual(firstTones(t('sky', '#7a8796'), []).map(x => x.name), ['sky']);
});
