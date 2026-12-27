// What designers who used the tools ran into on 2026-12-27: niches moved in composed walls, two origins for heights after the tile went to the tub, a composition over the wrong tile, mosaic taken off its sheets, and answers that left something out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { driftedFrom } from '../src/core/compose.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { sceneMark } from '../src/core/marks.ts';
import { findProducts, joinCatalog } from '../src/core/products.ts';
import { fromFoot } from '../src/core/refoot.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { onSurface } from '../src/core/things.ts';
import { tileToRim } from '../src/install/torim.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0, older: { version: string; at: string; by: string }[] = [];
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => older, version: async () => kept.get('j')!.text, setPicture: async () => {} } as unknown as Client;
const place = { x: 0, y: 0, z: 0 }, eyes = { look: async (text: string, ask: { keep?: boolean }) => ({ jpeg: Buffer.from('x'), failed: [], ...ask.keep ? { picture: { id: 'p', name: 'P', from: place, to: { ...place, y: 1 }, fovDeg: 50, width: 10, height: 10, surroundings: true, made: sceneMark(readJob(text)), jpeg: 'data:image/jpeg;base64,/9j/' } } : {} }) } as unknown as Eyes;
const tools = makeTools({ client, eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(name === 'find_products' ? args : { job: 'j', ...args }))).text; };
const space = async (more: Record<string, unknown>) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { width: '60 in', depth: '36 in', ...more } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], back = walls[1], IN = 25.4, wide = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });
const fieldOn = (surface: string, j = job()) => j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === surface)!, surfaceOf = (id: string, j = job()) => j.surfaces.find(s => s.id === id)!, inside = () => job().surfaces.map(s => s.id).filter(id => /niche/.test(id));
/** A shower whose tile is dark, with light tile composed over it below a line, so that whatever is not painted again shows dark. */
const composed = async (niche = true) => {
  await space({ kind: 'shower' }); await call('lay_tile', { surfaces: walls, tile: wide('Petrolio'), pattern: 'grid' }); if (niche) await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  await call('compose', { surfaces: walls, ...niche ? { with: inside() } : {}, tiles: { light: wide('Gesso'), dark: wide('Petrolio') }, paint: [{ tiles: ['light'] }, { tiles: ['dark'], where: 'y < 10' }] });
};
const colorsAbove = (surface: string) => { const j = job(), s = surfaceOf(surface); return new Set(layoutSurface(j, surface).layers.flatMap(l => l.pieces).filter(p => toRoom(s, [0, bounds([p.whole]).y0])[2] > 15 * IN).map(p => p.material.color)); };
/** How far the back of the niche is off the grid of its wall (mm). */
const offGrid = (wall: string) => { const [x, y] = onSurface(surfaceOf(wall), toRoom(surfaceOf('shower-niche-back'), fieldOn('shower-niche-back').origin)), o = fieldOn(wall).origin; return Math.hypot(x - o[0], y - o[1]); };

test('a niche moved, sized, taken out or added in a composed wall: its back stays on the grid, and the wall is painted again', async () => {
  await composed(); const good = (what: string, wall = back) => { assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null }, what); assert.equal(colorsAbove(back).size, 1, what); if (inside().length) { assert.ok(offGrid(wall) < 0.1, `${what}: ${offGrid(wall)}`); assert.equal(colorsAbove('shower-niche-back').size, 1, what); } };
  assert.match(await call('put_in_wall', { surface: back, opening: 'niche', left: '15 in', up: '50 in' }), /painted again by its own recipe/); good('moved');
  await call('put_in_wall', { surface: back, opening: 'niche', whole_tile: true }); good('whole tile');
  await call('move_tile', { layer: fieldOn(back).id, up: 'full-first', fit_niches: true }); await call('compose', { again: true }); good('fitted by move_tile');
  await call('put_in_wall', { surface: back, opening: 'niche', to_wall: walls[0], left: '10 in', up: '40 in' }); good('to the other wall', walls[0]); await call('put_in_wall', { surface: walls[0], opening: 'niche', remove: true }); good('taken out');
  await call('put_in_wall', { surface: back, add: 'niche', left: '21 in', up: '40 in', width: '14 in' }); good('added'); assert.deepEqual([...job().composed![0].along!].sort(), inside().sort());
});

test('a composed wall in which tiles were changed by hand is not painted over, and that is said', async () => {
  await composed(); const l = fieldOn(back); await call('edit_job', { changes: [{ at: `layers/${l.id}`, set: { swaps: l.swaps.slice(3) } }] }); const was = fieldOn(walls[0]);
  assert.match(await call('put_in_wall', { surface: back, opening: 'niche', left: '15 in' }), /NOT PAINTED AGAIN: shower-back-wall.*compose with "again": true/); assert.deepEqual(fieldOn(walls[0]), was);
});

test('a composition is not laid over tile it was not made for', async () => {
  await composed(false); await call('change_look', { surface: back, tile: 'white-gloss-3x6' }); const was = kept.get('j')!.text;
  await assert.rejects(call('compose', { again: true }), /made for other tile \(.*Gesso.*White gloss 3 x 6.*“tiles”: \{"light": …, "dark": …\}/); assert.equal(kept.get('j')!.text, was); assert.match(await call('check_job', {}), /made for other tile/);
  await composed(false); await call('change_look', { surface: back, tile: wide('Argilla') }); assert.match(await call('compose', { again: true }), /^LOOK AT THE TILE: .*Argilla/); assert.doesNotMatch(await call('compose', { again: true }), /LOOK AT THE TILE/);
});

test('after the tile went to the tub, heights count from the new foot everywhere, and nothing has moved', async () => {
  await space({ kind: 'room', depth: '8 ft' }); await call('add_space', { name: 'Tub', in: { floor: job().surfaces.find(s => s.type === 'floor')!.id, wall: 'back' }, space: { kind: 'tub', width: '60 in', depth: '30 in' } });
  const all = job().surfaces.filter(s => s.type === 'wall' && /^tub/.test(s.id)).map(s => s.id), wall = all[0];
  await call('lay_tile', { surfaces: all, tile: 'white-gloss-3x6' }); await call('put_in_wall', { surface: wall, add: 'niche', centered: true, up: '20 in', width: '12 in', height: '12 in' }); await call('compose', { surfaces: all, tiles: { a: 'white-gloss-3x6' }, paint: [{ tiles: ['a'], where: 'mod(col, 2)' }] });
  const swap = [{ place: 'tub', product: 'american-standard-princeton-pro-60x30' }]; await call('choose_fixtures', { finish: 'chrome', swap });
  const spots = (j: Job) => j.surfaces.flatMap(s => layoutSurface(j, s.id).layers.flatMap(l => l.pieces.map(p => [s.id, p.tile, ...toRoom(s, p.shape.outer[0]).map(v => Math.round(v * 10))].join(' ')))), old = tileToRim(job()), now = fromFoot(old, all);
  assert.ok(bounds([surfaceOf(wall, old).outline]).y0 < -1, 'otherwise this test shows nothing'); assert.deepEqual(spots(now), spots(old)); assert.deepEqual(readJob(writeJob(now)), now); assert.deepEqual(driftedFrom(now), driftedFrom(old));
  assert.match(await call('choose_fixtures', { swap, tile_to_tub: true }), /count from this new foot/); for (const id of all) assert.equal(bounds([surfaceOf(id).outline]).y0, 0);
  const said = await call('put_in_wall', { surface: wall, opening: 'niche', up: '30 in' }); assert.match(said, /bottom 30 in/); assert.match(said, /Heights here count from the foot of .* above the floor line/); assert.match(await call('read_job', {}), /opening niche .*, 30 in up[^]*Heights on a wall count from its foot.*tub-.*17 1\/2 in above it/);
});

test('a copy of another design is compared with the one it was copied from', async () => {
  await space({ kind: 'shower' }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('choices', { add: { name: 'Second' } }); await call('change_look', { surface: back, tile: 'sage-gloss-2x8' });
  const said = await call('choices', { add: { name: 'Third', from: job().choices![0].id } }); assert.match(said, /^Copied from “White gloss 3 x 6” \(choice-1\)/); assert.doesNotMatch(said.split('\n\n')[0], /Sage/); assert.equal(fieldOn(back).material, 'white-gloss-3x6');
});

test('a picture kept in another light leaves the light of the job, and is not out of date', async () => {
  await space({ kind: 'shower' }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const { lighting } = job();
  assert.match(await call('look', { what: 'picture', light: 'evening', keep: true }), /the job keeps its own/); assert.deepEqual(job().lighting, lighting); assert.equal(job().pictures.length, 1); assert.equal(job().pictures[0].made, sceneMark(job()));
  await call('look', { what: 'picture', light: 'evening', furnished: true, keep: true }); assert.deepEqual(job().lighting, lighting); assert.equal(job().room?.furnished, true); assert.equal(job().pictures.at(-1)!.made, sceneMark(job()));
});

test('mosaic that has to come off its sheets is named when it is laid and by check_job', async () => {
  await space({ kind: 'shower' }); const square = { product: 'daltile-exposition-matte-straight-joint-mosaic-2-x-2', item: 'Chalk, 2 x 2 mosaic' }, lay = (pattern?: string) => call('lay_tile', { surfaces: ['shower-floor'], tile: square, ...pattern ? { pattern } : {} });
  assert.match(await lay('running-bond'), /OFF ITS SHEETS: .*set one by one/); assert.match(await call('check_job', {}), /taken off the sheets/); assert.doesNotMatch(await lay('grid'), /OFF ITS SHEETS/); assert.doesNotMatch(await call('check_job', {}), /taken off the sheets/); assert.doesNotMatch(await lay(), /OFF ITS SHEETS/);
});

test('mosaic laid the way it is sold is never said to come off its sheets', async () => {
  await space({ kind: 'shower' });
  for (const [product, item] of [['daltile-perpetuo-matte-hexagon-mosaic-1-5', 'Brilliant White, 1.5 in mosaic'], ['daltile-famed-matte-penny-rounds-mosaic-3-4-x-3-4', 'Diamond, 3/4 x 3/4 mosaic'], ['daltile-divinium-matte-basketweave-mosaic-1-x-3', 'Nova, 1 x 3 mosaic'], ['daltile-octagon-dot-matte-octagon-black-dot-mosaic-2', 'Matte White, 2 in mosaic'], ['daltile-color-wheel-retro-glossy-3d-cube-mosaic-2-x-3', 'Black, 2 x 3 mosaic'], ['daltile-pebble-oasis-tumbled-flat-pebble-mosaic', 'Coal, Flat Pebble mosaic']]) { assert.doesNotMatch(await call('lay_tile', { surfaces: ['shower-floor'], tile: { product, item } }), /OFF ITS SHEETS/, product); }
});

test('use_product says which id a replaced material keeps', async () => {
  await space({ kind: 'shower' }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); assert.match(await call('use_product', { ...wide('Gesso'), replace: 'white-gloss-3x6' }), /took the place of the material “white-gloss-3x6” and keeps that id/); assert.doesNotMatch(await call('use_product', wide('Argilla')), /keeps that id/);
});

test('“arch” does not find “Architectural Gray”, and words may still be begun', () => {
  const dir = new URL('../src/catalog/', import.meta.url), all = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))))), names = (text: string) => findProducts(all, { text }).flatMap(f => f.items.map(i => `${f.product.name} ${i.name}`));
  assert.ok(names('arch').every(n => !/architect|archaia/i.test(n)), names('arch').join('; ')); assert.ok(names('architectural gray').length); assert.ok(names('archit').length); assert.ok(names('hex').length > 20); assert.ok(names('fan').length && names('cove').length && names('tub').length);
});

test('undo with list says how many older versions there are', async () => {
  await space({ kind: 'shower' }); older = Array.from({ length: 42 }, (_, i) => ({ version: `v${i}`, at: '2026-12-27T00:00:00Z', by: 'mcp' }));
  assert.match(await call('undo', { list: true }), /And 12 older versions, back to v41\./); older = older.slice(0, 30); assert.doesNotMatch(await call('undo', { list: true }), /older version/); older = [];
});

test('an item is known by the words its name begins with, and dark colors people say are understood', async () => {
  await space({ kind: 'shower' }); const hexagon = 'daltile-color-wheel-mosaic-glossy-hexagon-mosaic-1-5';
  assert.match(await call('use_product', { product: hexagon, item: 'Black, 1.5' }), /Black, 1\.5 in mosaic/); assert.ok(job().materials.some(m => /(^|\s)Black, 1\.5/.test(m.name) && !/Arctic/.test(m.name)));
  for (const color of ['aubergine', 'wine', 'oxblood', 'emerald', 'petrol', 'whisky']) assert.ok((await call('find_products', { color })).length > 200, color);
});
