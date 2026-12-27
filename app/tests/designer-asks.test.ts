// What two AIs that designed ten rooms were missing (docs/REVIEWS.md, 2026-12-27): the colors of a series in order, a tile exactly in the middle, squares of what lies left of a point, and a word when another tile is laid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { moveTile } from '../server/tools.ts';
import { tonesText } from '../server/tones.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { compose, middle } from '../src/core/compose.ts';
import { readFormula } from '../src/core/formula.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { joinCatalog } from '../src/core/products.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';

const at = (text: string, x: number) => readFormula(text, ['x'], [], [])({ names: { x }, shaped: {} } as never);
test('the square of something below 0 is above 0, and an odd power keeps its sign', () => { assert.equal(at('pow(x, 2)', -3), 9); assert.equal(at('(x)^2', -3), 9); assert.equal(at('pow(x, 3)', -2), -8); assert.ok(at('pow(x, 0.5)', -4) === -2); });

test('one tile lies exactly in the middle, in any pattern, and compose counts from it', () => {
  const start = startedJob('t', 'T', 'in'), one = start.materials.find(m => m.id === 'white-hex-2')!, box = start.materials.find(m => m.id === 'white-gloss-3x6')!, dark: Material = { ...one, id: 'dark', color: '#222222' };
  for (const [tile, more] of [[one, {}], [box, { pattern: 'running-bond' }], [box, { pattern: 'herringbone', turned: 45 }], [one, { turned: 90 }]] as [Material, object][]) {
    let job: Job = { ...start, materials: [...start.materials, dark], surfaces: [newSurface('f', 'Floor', 'floor', 1000, 777)], layers: [] }; job = cover(job, job.surfaces[0], tile, { grout: 'grout-grey', ...more } as never).job;
    const mids = (j: Job) => layoutSurface(j, 'f').layers[0].pieces.map(p => middle(p.whole)), near = (j: Job, [x, y]: [number, number]) => Math.min(...mids(j).map(p => Math.hypot(p[0] - x, p[1] - y))), id = job.layers[0].id;
    assert.ok(near(moveTile(job, { layer: id, center_on: 'middle' }).job, [500, 388.5]) < 0.02); assert.ok(near(moveTile(job, { layer: id, center_on: ['10 in', '4 in'] }).job, [254, 101.6]) < 0.02);
  }
  let job: Job = { ...start, materials: [...start.materials, dark], surfaces: [newSurface('f', 'Floor', 'floor', 1000, 777)], layers: [] }; job = cover(job, job.surfaces[0], one, { grout: 'grout-grey' } as never).job; job = moveTile(job, { layer: job.layers[0].id, center_on: 'middle' }).job;
  const { center } = compose(job, { surfaces: ['f'], unit: 1, paint: [{ tiles: ['white-hex-2'] }] }); assert.ok(center && Math.abs(center.x - 500) < 0.1 && Math.abs(center.y - 388.5) < 0.1);
  const made = compose(job, { surfaces: ['f'], unit: 1, paint: [{ tiles: ['dark'], where: `col == ${center!.col} && row == ${center!.row}` }] }).job, l = made.layers[0] as FieldLayer; assert.equal(l.swaps.length, 1);
  assert.throws(() => moveTile(job, { layer: l.id, center_on: 'middle', up: 'full-first' }), /settles both directions/);
});

test('the colors of a series come from dark to light over all its products, each once, with wide steps named', () => {
  const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => /^(daltile|marazzi|msi)\.json$/.test(f)).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
  const text = tonesText(catalog, 'keystones 2 hexagon'), first = text.split('\n\n')[0], light = [...first.matchAll(/ light (\d+) /g)].map(m => Number(m[1])), colors = [...first.matchAll(/^ {2}(#\w{6})/gm)].map(m => m[1]);
  assert.ok(light.length > 12); assert.deepEqual(light, light.toSorted((a, b) => a - b)); assert.equal(new Set(colors).size, colors.length); assert.ok(new Set([...first.matchAll(/"product": "([^"]+)"/g)].map(m => m[1])).size > 1);
  // By the id of a product too, as every other tool names it.
  assert.match(tonesText(catalog, 'daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3'), /laid as cubes: 7 colors/); assert.match(tonesText(catalog, 'marazzi-cotto-revival-glossy-stacked-handcrafted'), /Pollen Crackle/);
  assert.match(tonesText(catalog, 'miramo fan'), /wide step/); assert.match(tonesText(catalog, 'nothing like it'), /No series with three or more/);
});
