// The rest of a dry room gets a floor whose shape is seen in one way at least, and the metal in the job follows the wall where its maker sells the very same thing in that finish (core/roomIdea.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, type FieldLayer, type Job, type Material } from '../src/core/job.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { candidates, suits, WIDE_FLOOR } from '../src/core/suggest.ts';
import { familyOf } from '../src/core/fixtures.ts';
import { carry, inMetal, leadOf, metalFor, tileWords, type Carry } from '../src/core/roomIdea.ts';
import { colorGap, shortName } from '../src/core/wear.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const sample = (file: string) => readJob(readFileSync(new URL(`../samples/${file}.json`, import.meta.url), 'utf8')), WAYS: Carry[] = ['deep', 'calm', 'light'];
const floorOf = (job: Job, id: string): Material => job.materials.find(m => m.id === (job.layers.find(l => l.surface === id) as FieldLayer).material)!;

for (const [file, floor] of [['curtain-powder-room', 'room-floor'], ['golden-string-bar', 'room-floor'], ['tree-ring-tub', 'bath-floor']] as const) test(`${file}: one way at least has small or shaped tile on the floor, allowed there and near in color`, () => {
  const job = sample(file), lead = leadOf(job), on = job.surfaces.filter(s => s.id === floor), all = WAYS.map(w => floorOf(carry(job, catalog, w, lead).job, floor)), find = (m: Material) => candidates(catalog).find(x => x.m.product === m.product && x.m.name === m.name)!;
  for (const m of all) assert.ok(suits(job, on, find(m)), `${m.name} may not lie there`);
  const seen = all.filter(m => !WIDE_FLOOR(find(m))); assert.ok(seen.length >= 1 && seen.length < 3, all.map(tileWords).join(' / ')); assert.ok(colorGap(all[0].color, lead.foot) < 24, `${all[0].name} ${all[0].color} beside ${lead.foot}`); assert.ok(!WIDE_FLOOR(find(all[0])));
});
test('trim and drain grate take the metal of the wall where the same is sold in it, and it is said where it is not', () => {
  const job = sample('herringbone-shower'), brass = inMetal(job, catalog, 'brass'), grate = (j: Job) => j.parts.find(p => p.role === 'grate')!, trim = (j: Job) => j.materials.find(m => m.name.startsWith('JOLLY'))!;
  assert.equal(familyOf(grate(brass.job).name), 'brass'); assert.equal(trim(brass.job).name, trim(job).name, 'it was brass already');
  const p = catalog.products.find(p => p.id === grate(brass.job).product)!; assert.ok(p.items.some(i => i.sku === grate(brass.job).sku)); assert.equal(grate(brass.job).count, grate(job).count); assert.equal(grate(brass.job).role, 'grate'); assert.match(brass.said.join(' '), /grate: .*gold, item/);
  // Worked out again, the build-up keeps the grate that was taken.
  const built = assemble(job, catalog, startBuild(job)).job, worn = inMetal(built, catalog, 'brass').job; assert.equal(familyOf(grate(built).name), 'nickel'); assert.equal(grate(assemble(worn, catalog, worn.build!).job).sku, grate(worn).sku);
  const black = inMetal(job, catalog, 'black'), was = trim(job), now = trim(black.job); assert.match(now.name, /black/i); assert.equal(now.id, was.id); assert.equal(now.thickness, was.thickness); assert.deepEqual(now.size, was.size); assert.notEqual(now.sku, was.sku); assert.deepEqual(black.job.surfaces, job.surfaces);
  assert.equal(grate(black.job).sku, grate(job).sku); assert.match(black.said.join(' '), /grate is not sold in black in this size, so it stays in stainless steel/);
  assert.deepEqual(inMetal(brass.job, catalog, 'brass'), { job: brass.job, said: [] });
  // Taken with a way, without fittings that decide it already.
  const free = { ...job, parts: job.parts.filter(p => !p.fixture) }, made = carry(free, catalog, 'calm'); assert.equal(made.metal.family, metalFor(leadOf(free)).family); assert.equal(familyOf(grate(made.job).name), made.metal.family);
});
test('names on the cards say each thing once', () => {
  const named = (product: string, item: RegExp) => { const p = catalog.products.find(p => p.id === product)!, made = useProduct(sample('curtain-powder-room'), catalog, p, p.items.find(i => item.test(i.name))!); return shortName(made.job.materials.find(m => m.id === made.id)!); };
  const all = candidates(catalog), at = (text: string) => shortName(all.find(x => x.m.name === text)!.m);
  assert.equal(at('Keystones, matte, straight joint mosaic, 2 x 2, Aegean, 2 x 2 mosaic'), 'Keystones, straight joint mosaic, Aegean, 2 x 2'); assert.equal(at('Keystones, matte, hexagon mosaic, 2, Artisan Brown, 2 in mosaic'), 'Keystones, hexagon mosaic, Artisan Brown, 2 in');
  assert.ok(!all.some(x => /for (dry )?floors/.test(shortName(x.m)))); assert.equal(named('marazzi-zellige-neo-handcrafted-glossy', /^Petrolio/), 'Zellige Neo, Petrolio, 3 x 12');
  for (const x of all.filter(x => x.small)) assert.match(tileWords(x.m), /\d|round|pebble|irregular|shape|mosaic/i, x.m.name);
});
