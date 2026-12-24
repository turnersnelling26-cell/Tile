// Several shades of a stone in a mosaic: how many chips of each, where they lie, and what follows from them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bounds } from '../src/core/geometry.ts';
import { describeChanges } from '../src/core/changes.ts';
import { inShade } from '../src/core/companions.ts';
import { cutFrom, readJob, writeJob, type Job, type MosaicLayer } from '../src/core/job.ts';
import type { Piece } from '../src/core/layout.ts';
import { sceneMark } from '../src/core/marks.ts';
import type { Shading } from '../src/core/shades.ts';
import { redrawn } from '../src/core/starter.ts';
import { takeoff } from '../src/core/takeoff.ts';
import { patterns } from '../src/make/sections.ts';
import { chips, design, IN, plain, wall } from './mosaic.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';

/** A mosaic with shades of Carrara: a second and a third stone made from it. */
function shaded(job: Job, shades: (Omit<Shading, 'steps'> & { steps: [string, number][] })[]): Job {
  const base = job.materials.find(m => m.id === 'stone-carrara')!;
  return { ...job, materials: [...job.materials, { ...base, id: 'mid', name: 'Mid', color: '#999999' }, { ...base, id: 'dark', name: 'Dark', color: '#444444' }],
    layers: job.layers.map(l => ({ ...l, shades: shades.map(s => ({ ...s, steps: s.steps.map(([material, percent]) => ({ material, percent })) })) }) as MosaicLayer) };
}
const count = (list: Piece[]) => Object.fromEntries([...Map.groupBy(list, p => p.material.id)].map(([k, v]) => [k, v.length]).toSorted());
const at = (p: Piece) => { const b = bounds([p.whole]); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; };
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

test('shares come out to the chip, and the chips themselves stay where they were', () => {
  // 240 x 120 with 10 mm chips and 2 mm joints: 20 x 10 = 200 chips.
  const before = wall(plain(240, 120), { rows: 0 }), job = shaded(before, [{ code: 'A', run: 'scatter', seed: 1, steps: [['mid', 25], ['dark', 10]] }]), list = chips(job);
  assert.deepEqual(count(list), { 'stone-carrara': 130, mid: 50, dark: 20 });
  assert.deepEqual(list.map(p => p.shape), chips(before).map(p => p.shape));
  // Scattered: no half of the panel has much more than its share. The same again gives the same, another mix another.
  const left = list.filter(p => at(p)[0] < 1000 && p.material.id !== 'stone-carrara').length; assert.ok(left > 22 && left < 48, `${left} of 70`);
  const ids = (j: Job) => chips(j).map(p => p.material.id).join(); assert.equal(ids(job), ids(structuredClone(job)));
  assert.notEqual(ids(job), ids(shaded(before, [{ code: 'A', run: 'scatter', seed: 2, steps: [['mid', 25], ['dark', 10]] }])));
  assert.deepEqual(count(chips(shaded(before, [{ code: 'A', run: 'scatter', seed: 1, steps: [['mid', 100]] }]))), { mid: 200 });
});

test('a sky passes from one shade to the next, each way, with the drawing when it is turned', () => {
  const run = (run: Shading['run'], more: Partial<MosaicLayer> = {}) => { const list = chips(shaded(wall(plain(240, 240), { rows: 0, ...more }), [{ code: 'A', run, seed: 1, steps: [['mid', 30], ['dark', 30]] }])); assert.deepEqual(count(list), { 'stone-carrara': 160, mid: 120, dark: 120 });
    return (axis: 0 | 1) => ['stone-carrara', 'mid', 'dark'].map(id => mean(list.filter(p => p.material.id === id).map(p => at(p)[axis]))); };
  const rises = ([a, b, c]: number[]) => assert.ok(b - a > 40 && c - b > 40, `${[a, b, c]}`), level = (m: number[]) => assert.ok(Math.max(...m) - Math.min(...m) < 25, `${m}`);
  rises(run('up')(1)); level(run('up')(0)); rises(run('down')(1).reverse()); rises(run('right')(0)); rises(run('left')(0).reverse());
  rises(run('up', { rotationDeg: 90 })(0).reverse()); // a quarter turn to the left puts its top on the left
});

test('petals go from rim to middle, each by itself', () => {
  // Two squares of 120 on a dark ground, far apart.
  const square = (x: number) => ({ t: 'shape', s: 'A', p: [[-60, -60], [60, -60], [60, 60], [-60, 60]].map(([u, v]) => [(u + x) / IN, v / IN]) });
  const d = inlayDesign({ id: 'two', canvas: { rect: [480 / IN, 200 / IN] }, ground: 'B', stones: { A: 'Carrara', B: 'Nero' }, parts: [square(-120), square(120)] }, 'two');
  for (const run of ['in', 'out'] as const) {
    const list = chips(shaded(wall(d), [{ code: 'A', run, seed: 1, steps: [['mid', 40]] }])), petals = [880, 1120].map(x => list.filter(p => p.material.id !== 'stone-nero' && Math.abs(at(p)[0] - x) < 70));
    for (const [k, own] of petals.entries()) {
      const mid = own.filter(p => p.material.id === 'mid'), rim = own.filter(p => p.material.id !== 'mid'), off = (p: Piece) => Math.max(Math.abs(at(p)[0] - [880, 1120][k]), Math.abs(at(p)[1] - 1000));
      assert.ok(Math.abs(mid.length / own.length - 0.4) < 0.01, `${mid.length} of ${own.length}`);
      assert.ok((run === 'in' ? 1 : -1) * (mean(rim.map(off)) - mean(mid.map(off))) > 12);
    }
  }
});

test('every shade is bought, lettered on the pattern, told in the history, and saved', () => {
  const before = wall(plain(240, 120), { rows: 0 }), job = shaded(before, [{ code: 'A', run: 'up', seed: 1, steps: [['mid', 25], ['dark', 10]] }]), layer = job.layers[0] as MosaicLayer;
  assert.deepEqual(readJob(writeJob(job)), job); assert.deepEqual(cutFrom(layer), ['stone-carrara', 'mid', 'dark']);
  assert.deepEqual(takeoff(job, 's')[0].kinds.map(k => [k.material.id, k.tiles]), [['stone-carrara', 1], ['mid', 1], ['dark', 1]]); // a 12 in tile gives 900 chips
  const [p] = patterns(job).patterns; assert.deepEqual([...p.keys].map(([m, k]) => [m.id, k]), [['stone-carrara', 'a'], ['mid', 'b'], ['dark', 'c']]);
  const sum = (id: string) => p.sections.reduce((n, s) => n + ([...s.counts].find(([m]) => m.id === id)?.[1] ?? 0), 0); assert.deepEqual(['stone-carrara', 'mid', 'dark'].map(sum), [130, 50, 20]);
  assert.match(describeChanges({ ...job, layers: [{ ...layer, shades: [] }] }, job).join(), /shades of stone none → A: 25% Mid, 10% Dark, from the bottom up/);
  assert.notEqual(sceneMark(job), sceneMark({ ...job, layers: [{ ...layer, shades: [] }] }));
  const bad = (shades: MosaicLayer['shades']) => () => writeJob({ ...job, layers: [{ ...layer, shades }] }), one = layer.shades[0];
  assert.throws(bad([one, one]), /used twice/); assert.throws(bad([{ ...one, code: 'Z' }]), /no stone "Z"/); assert.throws(bad([{ ...one, steps: [{ material: 'mid', percent: 60 }, { material: 'dark', percent: 60 }] }]), /more than 100 percent/);
  assert.throws(bad([{ ...one, steps: [{ material: 'none', percent: 10 }] }]), /no material "none"/); assert.throws(bad([{ ...one, steps: [{ material: 'grout-grey', percent: 10 }] }]), /not a tile/);
});

test('shades stay with their stone when the drawing is changed, and go when it does', () => {
  const job = wall(design('b6-camellia-sage-corner')), layer = job.layers[0] as MosaicLayer, [a, b] = layer.stones, shades: MosaicLayer['shades'] = [a, b].map(s => ({ code: s.code, run: 'in', seed: 1, steps: [{ material: s.material, percent: 20 }] }));
  const same = redrawn({ ...layer, shades }, { ...layer.design, id: 'mine' }, job.materials).patch; assert.deepEqual(same.shades, shades);
  const other = redrawn({ ...layer, shades }, { ...layer.design, stones: { ...layer.design.stones, [b.code]: 'verde' } }, job.materials).patch; assert.deepEqual(other.shades, [shades[0]]);
});

test('a new shade is a little darker or lighter, and has to be replaced by a real stone', () => {
  const m = { ...wall(plain(240, 120)).materials.find(m => m.id === 'stone-carrara')!, color: '#c8c8c8', price: { amount: 5, per: 'piece' as const }, verified: true }, one = inShade(m, [m]), two = inShade(m, [m, one]);
  assert.deepEqual([one.name, one.color, two.name, two.color], [`${m.name}, shade 1`, '#a8a8a8', `${m.name}, shade 2`, '#d1d1d1']); // 200 less 16%, and 55 short of white less 16%
  assert.deepEqual([one.verified, one.price, one.size], [false, null, m.size]); assert.notEqual(one.id, m.id);
});

test('a mosaic of the eighteenth version has one shade of each stone', () => {
  const old = JSON.parse(readFileSync(new URL('../samples/mosaic-panel.json', import.meta.url), 'utf8'));
  old.schemaVersion = 18; for (const l of old.layers) delete l.shades;
  assert.deepEqual((readJob(JSON.stringify(old)).layers[0] as MosaicLayer).shades, []);
});
