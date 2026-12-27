// What fresh AI designers missed on 2026-12-27: patterned tile by its pattern, a tub that fits its alcove, and side by side pictures in which the design fills the frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { readCatalog, lengthMm, type Product } from '../src/core/catalog.ts';
import { sealCounter } from '../src/core/edges.ts';
import { chooseFixtures, FAMILY_COLORS, tubPlace, withHandles } from '../src/core/fixtures.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { findGrouts } from '../src/core/grouts.ts';
import { patterned } from '../src/core/patterned.ts';
import { findProducts, joinCatalog } from '../src/core/products.ts';
import { inFigure } from '../src/core/inFigure.ts';
import { inches } from '../src/core/units.ts';
import { newThing } from '../src/core/things.ts';
import { tileBack } from '../src/core/tileBack.ts';
import { trimFits } from '../src/core/trimFits.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { aim, photo, toScene } from '../src/view/camera.ts';
import { closest } from '../server/carryTool.ts';
import { facetsOf } from '../src/view/shaped.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(name === 'find_products' ? args : { job: 'j', ...args }))).text; };
const space = async (space: Record<string, unknown>) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space }); };

test('patterned tile is found by its pattern, and what is only our own choice comes last and is said', async () => {
  const all = findProducts(catalog, { kind: 'tile' }), waves = patterned(all, 'waves'), any = patterned(all, 'any'); assert.ok(waves.length && any.length > waves.length); assert.ok(waves.every(f => f.kind === 'waves' && f.items.length)); assert.ok(any.findLastIndex(f => f.named) < any.findIndex(f => !f.named));
  const halves = await call('find_products', { pattern: 'half-moon' }); assert.match(halves, /daltile-stencil-half-moon-matte/); assert.match(halves, /turned with compose: /); assert.match(halves, /our own, not the maker’s/);
  assert.match(await call('find_products', { pattern: 'star', most: 60 }), /Only drawn so by us/); assert.match(await call('find_products', { pattern: 'any', least_dcof: 0.42 }), /products? with a pattern/);
  assert.match(await call('find_products', { pattern: 'plaid', text: 'zellige' }), /Without that there are \d+, such as/); assert.match(await call('find_products', { pattern: 'stripes' }), /None in the catalog has it\. There are: .*waves/);
});

test('a tub is chosen by the place drawn for it, and one that does not fit is named', async () => {
  const plan = async (deep: number, more: Record<string, unknown> = {}, product = '') => { await space({ kind: 'tub', width: '60 in', depth: `${deep} in`, ...more }); assert.deepEqual(tubPlace(job())!.map(n => Math.round(n / 2.54) / 10), [60, deep]); return chooseFixtures(job(), catalog, { finish: 'chrome', maker: '', like: '', add: [], without: [], picks: product ? [{ slot: 'tub', product, item: '' }] : [], wall: '', holes: true }).lines.find(l => l.slot === 'tub')!; };
  const deepOf = (p: Product) => Math.round(lengthMm(p.fit!.body[1]!) / 25.4), tub = (deep: number) => catalog.products.find(p => p.kind === 'tub' && deepOf(p) === deep && Math.round(lengthMm(p.fit!.body[0]!) / 25.4) === 60)!.id;
  for (const [deep, more] of [[30, {}], [32, {}], [32, { past: '4 in' }]] as const) { const l = await plan(deep, more); assert.equal(deepOf(l.product!), deep); assert.doesNotMatch(l.check, /the place drawn for it|from front to back/); }
  assert.equal(deepOf((await plan(31.5)).product!), 30, 'tile that ends a little past the front is usual');
  assert.match((await plan(32, {}, tub(30))).check, /30 in from front to back, and the side walls are 32 in: they run 2 in on past its front/); assert.match((await plan(30, {}, tub(32))).check, /its front stands 2 in out past the tile/);
});

test('side by side, a shower fills its picture and nothing tiled in it is cut off', async () => {
  await space({ kind: 'shower', width: '60 in', depth: '36 in' }); await call('lay_tile', { surfaces: ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], tile: 'white-gloss-3x6' }); const j = job(), aspect = 600 / 885, l = photo(j, 'front', aspect)!, low = Math.min(...j.surfaces.map(s => s.place.z)), wide = { from: { ...l.from, z: low + 1650 }, to: { ...l.to, z: low + 850 }, fovDeg: 74 };
  const most = (fovDeg: number) => { const camera = new PerspectiveCamera(); aim(camera, { ...wide, fovDeg }, aspect); return Math.max(...j.surfaces.filter(s => s.type === 'wall' && j.layers.some(l => l.surface === s.id)).flatMap(s => s.outline.map(p => { const q = toScene(toRoom(s, p)).project(camera); return Math.max(Math.abs(q.x), Math.abs(q.y)); }))); };
  const near = closest(j, wide, aspect); assert.ok(near.fovDeg < 74 && most(near.fovDeg) < 0.97 && most(near.fovDeg) > 0.85, `${near.fovDeg}: ${most(near.fovDeg)}`); assert.ok(most(74) < most(near.fovDeg));
});

const Z = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });
test('a valve that stands in the drawn figure of a composed wall is said, with the way out of it', async () => {
  const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], shower = async (paint: string) => { await space({ kind: 'shower', width: '60 in', depth: '36 in' }); await call('lay_tile', { surfaces: walls, tile: Z('Gesso') }); await call('compose', { surfaces: walls, tiles: { band: Z('Petrolio') }, paint: [{ tiles: ['band'], where: paint }] }); return call('choose_fixtures', { finish: 'brass' }); };
  const mixed = await shower('abs(y - 48) < 6'); assert.match(mixed, /IN THE FIGURE/); assert.match(mixed, /valve.* on Shower left wall stands on .*Petrolio.*% of that wall\. Clear of it .* in (higher|lower)\./i); assert.equal(inFigure(job()).filter(f => /head/i.test(f.name)).length, 0);
  assert.doesNotMatch(await shower('y < 12'), /IN THE FIGURE/);
});

test('one surface gets its earlier tile back, and all the rest stays', async () => {
  const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], floor = 'shower-floor', on = (j: Job, id: string) => j.layers.filter(l => l.surface === id), tiles = (j: Job, id: string) => { const l = on(j, id)[0]; assert.ok(l.type === 'field'); return j.materials.find(m => m.id === l.material)!; };
  await space({ kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'linear' } }); const floors = job().surfaces.filter(s => s.type === 'floor' && s.wet).map(s => s.id); assert.ok(floors.includes(floor) || floors.length); const pan = floors[0];
  await call('lay_tile', { surfaces: [pan], tile: 'white-hex-2', pattern: 'hexagon' }); await call('lay_tile', { surfaces: walls, tile: Z('Gesso') }); await call('compose', { surfaces: walls, tiles: { band: Z('Petrolio') }, paint: [{ tiles: ['band'], where: 'y < 24' }] }); const old = job();
  await call('lay_tile', { surfaces: [pan], tile: 'sand-matte-12x12' }); await call('compose', { surfaces: walls, tiles: { band: Z('Petrolio') }, paint: [{ tiles: [Object.keys({ band: 1 })[0]], where: 'y > 60' }] }); const now = job(); assert.notDeepEqual(on(now, pan), on(old, pan));
  // The floor alone: the new walls, their recipe and everything else stay.
  const a = tileBack(now, old, [pan]).job; assert.equal(tiles(a, pan).id, 'white-hex-2'); for (const w of walls) assert.deepEqual(on(a, w), on(now, w)); assert.deepEqual(a.composed, now.composed); assert.deepEqual(a.surfaces, now.surfaces); assert.equal(writeJob(readJob(writeJob(a))), writeJob(a));
  // All walls together bring their recipe along; one of them comes without it, and that is said.
  const b = tileBack(now, old, walls).job; assert.deepEqual(b.composed, old.composed); for (const w of walls) assert.deepEqual(on(b, w), on(old, w)); assert.deepEqual(on(b, pan), on(now, pan));
  const c = tileBack(now, old, [walls[1]]); assert.match(c.said.join(' '), /without its recipe: name those surfaces too/); assert.deepEqual(c.job.composed!.map(r => r.surfaces), [[walls[0], walls[2]]]);
  // A tile that was changed since comes back beside the one other surfaces have.
  const changed = { ...now, materials: now.materials.map(m => m.id === 'white-hex-2' ? { ...m, color: '#000000' } : m) }, d = tileBack(changed, old, [pan]).job; assert.equal(tiles(d, pan).color, old.materials.find(m => m.id === 'white-hex-2')!.color); assert.notEqual(tiles(d, pan).id, 'white-hex-2');
  assert.throws(() => tileBack(now, now, [pan]), /is the same in that version/); assert.throws(() => tileBack(now, old, ['nowhere']), /There is no surface “nowhere”/);
});

test('the 1/4 in size of a profile, which is 6 mm, fits tile of 1/4 in', () => {
  const jolly = (thick: number) => new Set(trimFits(catalog, thick, false, 'jolly satin').map(f => f.high)); assert.ok(jolly(inches(1 / 4)).has(6)); assert.ok(!jolly(inches(9 / 32)).has(6));
  assert.ok(findProducts(catalog, { text: 'jolly satin', height: inches(1 / 4) }).some(f => f.items.some(i => i.thickness === '6 mm')));
});

test('handles of drawn cabinets go with the metal of the room, and a color somebody chose stays', () => {
  const start = startedJob('j', 'J', 'in'), things = [newThing(start, 'vanity'), { ...newThing(start, 'wall-cabinets'), id: 'own', metal: '#123456' }], brass = withHandles({ ...start, things }, 'brass'); assert.deepEqual(brass.things.map(t => t.metal), [FAMILY_COLORS.brass, '#123456']);
  assert.equal(withHandles(brass, 'black').things[0].metal, FAMILY_COLORS.black); assert.equal(withHandles(brass, 'brass'), brass); assert.equal(withHandles(start, 'brass'), start);
});

test('a sealant chosen for a kitchen also fills the joint along the counter, and no edge that ends in the open', async () => {
  await space({ kind: 'backsplash', width: '8 ft', height: '18 in' }); const id = 'backsplash-back-wall'; await call('lay_tile', { surfaces: [id], tile: 'white-gloss-3x6' }); const product = catalog.products.find(p => p.kind === 'sealant' && p.items.some(i => i.sku))!;
  await call('use_product', { product: product.id, item: product.items.find(i => i.sku)!.sku }); const seal = job().materials.find(m => m.type === 'sealant' && m.product === product.id)!; await call('set_behind_and_edges', { sealant: seal.id });
  const own = () => job().surfaces.find(s => s.id === id)!.edges.filter(e => e.sealant); assert.equal(own().length, 1); assert.equal(own()[0].side, 0); assert.match(await call('buying_list', {}), new RegExp(`${seal.id}, Sealant`));
  // A wall that stands on the floor of a room that is not drawn is not on a counter.
  const open = { ...job(), surfaces: job().surfaces.map(s => ({ ...s, edges: [] })) }; assert.deepEqual(sealCounter(open, seal.id).on, ['Backsplash back wall']); assert.deepEqual(sealCounter({ ...open, surfaces: open.surfaces.map(s => ({ ...s, place: { ...s.place, z: 0 } })) }, seal.id).on, []);
});

test('an accent on a part of a wall lies in the joints of the field round it, and compose leaves it alone', async () => {
  await space({ kind: 'shower', width: '60 in', depth: '36 in' }); const id = 'shower-back-wall', fields = () => job().layers.filter(l => l.type === 'field' && l.surface === id); await call('lay_tile', { surfaces: [id], tile: Z('Gesso'), pattern: 'grid' });
  await call('lay_tile', { surfaces: [id], tile: Z('Petrolio'), pattern: 'grid', area: { left: '12 in', up: 0, width: '36 in', height: '60 in' } }); const [field, accent] = fields(); assert.ok(field.type === 'field' && accent.type === 'field' && accent.region); assert.deepEqual(accent.origin, field.origin);
  const said = await call('compose', { surfaces: [id], tiles: { v: Z('Bosco') }, paint: [{ tiles: ['v'], where: 'y < 30' }] }); assert.match(said, /laid only on a part, in front of the rest, and keeps its own tile/); const [below, front] = fields(); assert.ok(below.type === 'field' && below.swaps.length > 0); assert.deepEqual(front, accent);
  assert.doesNotMatch(await call('check_job', {}), /is not as its recipe lays it/);
});

test('ribbed square tile laid in a weave is drawn with its ribs both ways', async () => {
  const flat: [number, number][] = [[0, 0], [100, 0], [100, 100], [0, 100]], ribs = { bumps: 'flutes' as const, thickness: 10, relief: { height: 4, spacing: 20 } }, way = (turn?: number) => { const [a, b] = facetsOf(ribs, flat, 'x', turn)[0].ring; return Math.abs(b[0] - a[0]) > 50 ? 'level' : Math.abs(b[1] - a[1]) > 50 ? 'upright' : 'none'; };
  assert.deepEqual([way(), way(90), way(180), way(270)], ['level', 'upright', 'level', 'upright']); assert.equal(facetsOf(ribs, flat, 'x', 90).length, facetsOf(ribs, flat, 'x').length);
});

test('golden brown is a color of grout, and the nearest real one answers', () => {
  for (const text of ['golden brown', 'amber', 'gold']) assert.ok(findGrouts(catalog, { text, joint: 3 }).length > 0, text);
});
