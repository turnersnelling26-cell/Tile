// Furniture for the pictures: it stands in the room, on the floor or at a wall, before no tile, no door and no way in, and it is in no list, drawing or price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bounds } from '../src/core/geometry.ts';
import { toRoom } from '../src/core/surface.ts';
import { boundsOf } from './staged.ts';
import { chooseFixtures, COUNTER, keyOf, startWish, UNDER } from '../src/core/fixtures.ts';
import { newThing, sinksIn } from '../src/core/things.ts';
import { catalog } from '../server/catalog.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { joinCatalog } from '../src/core/products.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { wholeRoom } from '../src/view/camera.ts';
import { buildScene, openTowards } from '../src/view/scene.ts';
import { intoRoom, lookOf, shellOf } from '../src/view/shell.ts';
import { fitted, furniture, keptFurniture, standAtWall } from '../src/view/stage.ts';
import { sheets } from '../src/install/package.ts';
import { presentationHtml } from '../src/share/presentation.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const furnish = (job: Job): Job => ({ ...job, room: { ...lookOf(job), furnished: true } });
const kinds = (job: Job) => furniture(job, shellOf(job)!).map(t => t.kind);

test('a bathroom gets a vanity with its mirror over it, a toilet, a towel and bottles in the niche, none of them in the way', () => {
  for (const name of ['hill-country-shower', 'marble-bathroom']) {
    const job = sample(name), shell = shellOf(job)!, all = furniture(job, shell), { box } = shell, of = (kind: string) => all.find(t => t.kind === kind)!;
    for (const kind of ['vanity', 'mirror', 'toilet', 'towel', 'bottles', 'plant']) assert.ok(of(kind), `${name}: ${kind}`);
    // A mat only where the floor of the room is not tiled, so nothing covers the tile.
    assert.equal(all.some(t => t.kind === 'mat'), name === 'hill-country-shower');
    const feet = all.filter(t => t.kind !== 'bottles').map(t => ({ t, b: boundsOf(t, shell.turnDeg) })), wet = job.surfaces.find(s => s.type === 'floor' && s.wet)!;
    for (const { t, b } of feet) assert.ok(b.x0 > box.p0 - 1 && b.x1 < box.p1 + 1 && b.y0 > box.q0 - 1 && b.y1 < box.q1 + 1, `${name}: ${t.name} stands in the room`);
    for (const [i, a] of feet.entries()) for (const c of feet.slice(i + 1)) if (a.t.at.z < c.t.at.z + c.t.size[2] && c.t.at.z < a.t.at.z + a.t.size[2]) assert.ok(a.b.x0 >= c.b.x1 || c.b.x0 >= a.b.x1 || a.b.y0 >= c.b.y1 || c.b.y0 >= a.b.y1, `${name}: ${a.t.name} and ${c.t.name}`);
    // The mirror hangs over the vanity: same wall, and its middle within that of the vanity.
    const [v, m] = [of('vanity'), of('mirror')].map(t => boundsOf(t, v0(t))); function v0(_: unknown) { return of('vanity').turnDeg; }
    assert.equal(of('mirror').turnDeg, of('vanity').turnDeg); assert.ok(Math.abs((v.x0 + v.x1) / 2 - (m.x0 + m.x1) / 2) < 30); assert.ok(of('mirror').at.z > of('vanity').at.z + of('vanity').size[2] + 100);
    // Nobody has to climb over it on the way into the shower.
    const w = bounds([wet.outline.map(q => { const [x, y] = toRoom(wet, q); return intoRoom(shell.turnDeg).to([x, y]); })]); for (const { t, b } of feet) if (['vanity', 'toilet', 'plant'].includes(t.kind)) assert.ok(b.x1 <= w.x0 || b.x0 >= w.x1 || b.y1 < w.y0 - 700, `${name}: ${t.name}`);
  }
});

test('bottles stay under a shelf across the niche', () => {
  const job = sample('hill-country-shower'), before = furniture(job, shellOf(job)!).find(t => t.kind === 'bottles')!, shelf = (up: number) => ({ ...before, id: 'shelf', name: 'Niche shelf', kind: 'shelf' as const, at: { ...before.at, z: before.at.z + up }, size: [300, 85, 2] as [number, number, number] });
  const high = shelf(before.size[2] * 0.9 + 40), now = furniture({ ...job, things: [...job.things, high] }, shellOf(job)!).find(t => t.kind === 'bottles')!; assert.ok(now.at.z + now.size[2] < high.at.z); assert.ok(now.size[2] < before.size[2]);
  assert.ok(!furniture({ ...job, things: [...job.things, shelf(60)] }, shellOf(job)!).some(t => t.kind === 'bottles'));
});

test('the bottles stand on the sill, inside the niche', () => {
  const job = sample('hill-country-shower'), b = furniture(job, shellOf(job)!).find(t => t.kind === 'bottles')!, wall = job.surfaces.find(s => s.openings.some(o => o.type === 'niche'))!, o = wall.openings.find(o => o.type === 'niche')!, [x0, y0] = o.outline[0];
  const xs = o.outline.map(p => p[0]), ys = o.outline.map(p => p[1]); assert.ok(b.at.x > wall.place.x + Math.min(...xs) && b.at.x + b.size[0] < wall.place.x + Math.max(...xs)); assert.ok(x0 !== undefined && y0 !== undefined);
  assert.ok(b.at.z >= wall.place.z + Math.min(...ys) - 0.01 && b.at.z < wall.place.z + Math.min(...ys) + 25 && b.at.z + b.size[2] < wall.place.z + Math.max(...ys)); assert.ok(b.at.y > wall.place.y && b.at.y - b.size[1] > wall.place.y - 1, 'behind the face of the wall');
});

test('other rooms get what belongs there, and never before their tile', () => {
  assert.deepEqual(kinds(sample('kitchen-backsplash')), ['bowl', 'vase']);
  const mural = sample('mural-wall'), at = furniture(mural, shellOf(mural)!), wall = mural.surfaces[0]; assert.deepEqual(at.map(t => t.kind).sort(), ['bench', 'mirror', 'plant']);
  const w = boundsOf({ at: wall.place, turnDeg: 0, size: [Math.max(...wall.outline.map(p => p[0])), 700, 1] }, 0); for (const t of at) { const b = boundsOf(t, 0); assert.ok(b.x0 >= w.x1 || b.x1 <= w.x0 || b.y1 <= w.y0, t.name); }
  const out = newJob('o', 'O', 'in'); out.surfaces = [{ ...newSurface('p', 'Patio', 'floor', 3000, 3000), outdoors: true }]; assert.equal(shellOf(out), null); assert.ok(buildScene(furnish(out)));
});

test('furniture is drawn only when asked, and changes no sheet, list or price', () => {
  const job = sample('marble-bathroom'), { furnished: _, ...room } = lookOf(job), bare = { ...job, room }, full = furnish(job), names = (j: Job) => buildScene(j).scene.children.map(o => o.name).filter(n => n.startsWith('thing:stood-'));
  assert.deepEqual(names(bare), []); assert.ok(names(full).length > 20); assert.equal(buildScene(full, false).scene.children.filter(o => o.name.startsWith('thing:stood-')).length, 0, 'not without the room');
  assert.deepEqual(shellOf(full), shellOf(bare)); assert.deepEqual(wholeRoom(full, 1.5), wholeRoom(bare, 1.5)); assert.deepEqual(sheets(full).map(s => s.surface), sheets(bare).map(s => s.surface));
  // Seen from outside through a wall, what hangs on that wall goes with it.
  const { scene } = buildScene(full), box = shellOf(full)!.box; openTowards(scene, full, { x: (box.p0 + box.p1) / 2, y: box.q0 - 3000, z: 1500 }); assert.ok(scene.children.filter(o => o.name.startsWith('thing:stood-toilet')).every(o => !o.visible)); assert.ok(scene.children.filter(o => o.name.startsWith('thing:stood-vanity')).every(o => o.visible));
  const picture = { id: 'p', name: 'P', from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 0 }, fovDeg: 40, width: 1, height: 1, surroundings: true, made: '0'.repeat(16), jpeg: 'data:image/jpeg;base64,/9j/' };
  assert.match(presentationHtml({ ...full, pictures: [picture] }, 'today'), /not part of the work or the price/); assert.doesNotMatch(presentationHtml({ ...bare, pictures: [picture] }, 'today'), /not part of the work or the price/);
});

test('put into the job, it stands where it stood and the room stays as large', () => {
  for (const name of ['hill-country-shower', 'marble-bathroom', 'walk-in-shower', 'mural-wall']) {
    const job = furnish(sample(name)), was = furniture(job, shellOf(job)!), own = { ...job, ...keptFurniture(job) }; assert.deepEqual(readJob(writeJob(own)), own); assert.equal(own.room!.furnished, undefined);
    assert.deepEqual(own.things.slice(job.things.length).map(t => [t.at, t.size, t.turnDeg]), was.map(t => [t.at, t.size, t.turnDeg])); assert.deepEqual(shellOf(own)!.box, shellOf(job)!.box, name); assert.deepEqual(shellOf(own)!.recess, shellOf(job)!.recess, name);
    const again = kinds(own); for (const k of ['vanity', 'toilet', 'towel', 'bench', 'plant']) assert.ok(!again.includes(k as never), `${name}: no second ${k}`);
  }
});

test('a real toilet and basin that were only asked for get a place at a wall, and a room without space says so', () => {
  const file = readFileSync(new URL('../src/catalog/fixtures-bath.json', import.meta.url), 'utf8'), all = joinCatalog([readCatalog(JSON.parse(file))]), job = { ...sample('hill-country-shower'), parts: [] }, wish = { ...startWish(job), add: ['toilet', 'basin'] as const };
  const plan = chooseFixtures(job, all, { ...wish, add: [...wish.add] }, standAtWall), thing = (kind: string) => plan.job.things.filter(t => t.kind === kind), line = (slot: string) => plan.lines.find(l => l.slot === slot)!;
  assert.deepEqual(readJob(writeJob(plan.job)), plan.job); assert.equal(thing('toilet').length, 1); assert.equal(thing('toilet')[0].part, line('toilet').part); assert.match(line('toilet').check, /move it to where its drain is/);
  const [basin] = thing('basin'), under = plan.job.things.find(t => t.name === UNDER)!; assert.equal(basin.part, line('basin').part); assert.match(line('basin').product!.name, /under-mount/); const over = plan.job.things.find(t => t.name === COUNTER)!; assert.ok(Math.abs(basin.at.z + basin.size[2] - over.at.z) < 0.1, 'its rim is at the underside of the counter'); assert.ok(Math.abs(under.at.z + under.size[2] - over.at.z) < 0.1); assert.equal(sinksIn(over, plan.job.things).length, 1, 'and the counter is open over it');
  const full = chooseFixtures(job, catalog(), { ...wish, add: [...wish.add], picks: [{ slot: 'basin', product: line('basin').product!.id, item: keyOf(line('basin').item!) }] }, standAtWall).job.things, tap = full.find(t => t.kind === 'faucet')!, slab = full.find(t => t.name === COUNTER)!; assert.ok(Math.abs(tap.at.z - slab.at.z - slab.size[2]) < 0.1, 'the faucet stands on the counter');
  const vessel = all.products.find(p => /vessel/.test(p.name))!, stood = chooseFixtures(job, all, { ...wish, add: [...wish.add], picks: [{ slot: 'basin', product: vessel.id, item: keyOf(vessel.items[0]) }] }, standAtWall).job.things, bowl = stood.find(t => t.kind === 'basin')!, below = stood.find(t => t.name === UNDER)!; assert.ok(Math.abs(below.at.z + below.size[2] - bowl.at.z) < 0.1, 'one made to stand stands on the cabinet'); assert.equal(sinksIn(below, stood).length, 0);
  assert.ok(line('faucet'), 'a basin needs a faucet');
  assert.deepEqual(shellOf(plan.job)!.box, shellOf(job)!.box);
  // Choosing again finds them drawn, and draws no second one.
  const twice = chooseFixtures(plan.job, all, startWish(plan.job), standAtWall).job; assert.equal(twice.things.length, plan.job.things.length);
  const tight = newJob('c', 'C', 'in'), size = [inches(36), inches(96)] as const; tight.surfaces = [newSurface('f', 'Floor', 'floor', size[0], size[0]), ...[[0, size[0], 0], [size[0], size[0], -90], [size[0], 0, 180], [0, 0, 90]].map(([x, y, turnDeg], i) => ({ ...newSurface(`w${i}`, `Wall ${i}`, 'wall', ...size), place: { x, y, z: 0, turnDeg, tiltDeg: 90 } }))];
  const none = chooseFixtures(tight, all, { ...startWish(tight), add: ['toilet'] }, standAtWall); assert.equal(none.job.things.length, 0); assert.match(none.lines.find(l => l.slot === 'toilet')!.check, /not drawn/); assert.equal(none.job.parts.length, 1);
});

test('a job of version 42 opens as it was', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v42.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 42); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('a backsplash with nothing below it gets cabinets and a counter under its tile', () => {
  const job = newJob('k', 'K', 'in'); job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', inches(96), inches(18)), place: { x: 0, y: 0, z: inches(36), turnDeg: 0, tiltDeg: 90 } }]; job.layers = [newField('t', 'Tile', 'w')];
  const all = furniture(job, shellOf(job)!), [cabinets, top, over, bowl] = all; assert.deepEqual(all.map(t => t.kind), ['base-cabinets', 'box', 'wall-cabinets', 'bowl', 'vase']);
  assert.ok(Math.abs(over.at.z - inches(54)) < 0.1, 'the wall cabinets begin where the tile ends');
  assert.ok(Math.abs(cabinets.size[0] - inches(96)) < 0.1 && Math.abs(top.at.z + top.size[2] - inches(36)) < 0.1 && cabinets.at.z === 0); assert.ok(Math.abs(bowl.at.z - inches(36)) < 0.1);
  // Its counter and cabinets are there without the furniture, and before a tile is chosen; a job with its own gets none.
  for (const layers of [job.layers, []]) assert.deepEqual(fitted({ ...job, layers }, shellOf(job)!).map(t => t.kind), ['base-cabinets', 'box', 'wall-cabinets']);
  assert.deepEqual(fitted({ ...job, things: [newThing(job, 'range')] }, shellOf(job)!), []);
  const tall = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: s.outline.map(([x, y]): [number, number] => [x, y * 2.5]) })) }; assert.deepEqual(fitted(tall, shellOf(tall)!).map(t => t.kind), ['base-cabinets', 'box'], 'tile up to the ceiling has no cabinets over it');
});
