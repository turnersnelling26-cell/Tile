// Tile to begin with: a shower that is bare becomes a composed one without a choice that needs an eye for color.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { driftedFrom } from '../src/core/compose.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { joinCatalog } from '../src/core/products.ts';
import { byLight, composeReady, cutsOf, laidOf, layFamily, movedTo, READY, startValues, TILE_FAMILIES, wallsToCompose, wallToStart, waresOf } from '../src/core/readyCompositions.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { startedJob } from '../src/core/starter.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const bareShower = (): Job => ({ ...startedJob('bare', 'Bare', 'in'), surfaces: buildShower(newShower('in', 2)).surfaces, layers: [] });
test('every family is sold in the catalog, goes from dark to light, and lays a bare shower with its own composition and grout one can buy', () => {
  for (const f of TILE_FAMILIES) {
    const wares = waresOf(catalog, f); assert.ok(wares, f.id); assert.deepEqual(wares.map(w => w.i.color), f.tones.map(t => t[1]), `${f.id}: colors as the catalog has them`); assert.deepEqual(byLight(f.tones.map(([, color]) => ({ color }))).map(t => t.color), f.tones.map(t => t[1]), f.id);
    const job = bareShower(), wall = wallToStart(job, 'shower-floor')!; assert.equal(wall, 'shower-back-wall', 'the widest wall, when a floor is looked at'); assert.equal(wallToStart(job, 'shower-left-wall'), 'shower-left-wall');
    const laid = layFamily(job, catalog, f, wall), all = wallsToCompose(laid.job, laid.layer); assert.equal(all.on.length, 3); const at = movedTo(all.job, cutsOf(all.job, all.on)!.to), layer = at.layers.find((l): l is FieldLayer => l.id === laid.layer.id && l.type === 'field')!;
    assert.equal(cutsOf(at, all.on)!.narrow, false, `${f.id}: no narrow cut in the usual shower`);
    for (const id of laid.tones) assert.notEqual(at.materials.find(m => m.id === id)!.wetAreas, 'no'); const grout = at.materials.find(m => m.id === layer.grout)!; assert.ok(grout.product && grout.wetAreas !== 'no', `${f.id}: ${grout.name}`);
    const r = READY.find(r => r.id === f.ready)!, l = laidOf(at, layer); assert.ok(r.suits(l), f.id); const made = composeReady(at, layer, { ready: f.ready, values: startValues(r, l), walls: all.on, tones: laid.tones }); assert.ok(made.tiles.length >= Math.min(3, f.tones.length), f.id);
  }
});
test('narrow cuts are found, and the tile moved once leaves the widest there are; the composition is worked out on it anew', () => {
  const f = TILE_FAMILIES.find(f => f.id === 'lagoon')!, laid = layFamily(bareShower(), catalog, f, 'shower-back-wall'), { job, on } = wallsToCompose(laid.job, laid.layer), off = { ...job, layers: job.layers.map(l => l.type === 'field' ? { ...l, origin: [l.origin[0], l.origin[1] + 40] as [number, number] } : l) };
  const was = cutsOf(off, on)!; assert.ok(was.narrow); assert.ok(was.now > was.was + 3); const now = cutsOf(movedTo(off, was.to), on)!; assert.ok(!now.narrow); assert.ok(Math.abs(now.was - was.now) < 0.2);
  const at = movedTo(off, was.to), layer = at.layers.find((l): l is FieldLayer => l.id === laid.layer.id && l.type === 'field')!, l = laidOf(at, layer); assert.deepEqual(driftedFrom(composeReady(at, layer, { ready: 'waves', values: startValues(READY.find(r => r.id === 'waves')!, l), walls: on, tones: laid.tones }).job), { surfaces: [], why: null });
});
test('waves on tile that lies long keep whole bands', () => {
  const f = { ...TILE_FAMILIES.find(f => f.id === 'forest')!, turned: 0 as const }, laid = layFamily(bareShower(), catalog, f, 'shower-back-wall'), { job, on } = wallsToCompose(laid.job, laid.layer), l = laidOf(job, laid.layer), waves = READY.find(r => r.id === 'waves')!;
  const made = composeReady(job, laid.layer, { ready: 'waves', values: startValues(waves, l), walls: on, tones: laid.tones }).job, on1 = made.layers.find((x): x is FieldLayer => x.id === laid.layer.id && x.type === 'field')!, tone = new Map(on1.swaps.map(s => [s.tile, s.material]));
  let alone = 0, all = 0; const there = new Set(layoutSurface(made, 'shower-back-wall').layers[0].pieces.map(p => p.tile)), of = (t: string) => tone.get(t) ?? on1.material;
  for (const t of there) { const [a, b] = t.split(':').map(Number), round = [`${a - 1}:${b}`, `${a + 1}:${b}`, `${a}:${b - 1}`, `${a}:${b + 1}`].filter(x => there.has(x)); all++; if (round.filter(x => of(x) === of(t)).length < 2) alone++; }
  // 0.38 before the waves were drawn out like the tile, 0.19 since.
  assert.ok(all > 100); assert.ok(alone / all < 0.25, `${alone} of ${all} hang on by less than two sides`);
});
