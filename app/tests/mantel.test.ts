// A fireplace with a mantel, what stands in for the floor of its room, starts on a backsplash, and a picture of a room without a window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Frustum, Matrix4, Mesh, PerspectiveCamera } from 'three';
import { readCatalog } from '../src/core/catalog.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type FieldLayer, type Job, type Opening } from '../src/core/job.ts';
import { startsFor } from '../src/core/outlets.ts';
import { cutAt, repeatOf, roomBox } from '../src/core/place.ts';
import { layerAreas } from '../src/core/layout.ts';
import { findProducts, joinCatalog, nearest } from '../src/core/products.ts';
import { buildSpace, newShape, type Fireplace } from '../src/core/spaces.ts';
import { placeIn, standIn } from '../src/core/stand.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { withThings } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { buildScene, inPicture, openTowards } from '../src/view/scene.ts';
import { aim, wholeRoom } from '../src/view/camera.ts';
import { shellOf } from '../src/view/shell.ts';

const near = (a: number, b: number, e = 0.05) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const fire = (more: Partial<Fireplace> = {}): Fireplace => ({ ...newShape('fireplace', 'in') as Fireplace, width: inches(60), height: inches(50), ...more });
const mantel = { width: inches(74), height: inches(7), up: inches(50), depth: inches(9) };
const at = (turnDeg = 0) => ({ x: 100, y: 200, z: 0, turnDeg });
function living(): Job {
  const job = startedJob('t', 'T', 'in'), floor = buildSpace({ name: 'Room', place: at(), shape: { ...newShape('room', 'in') as never as Extract<Parameters<typeof buildSpace>[0]['shape'], { kind: 'room' }>, width: inches(168), depth: inches(144) } }).surfaces, bare = { ...job, surfaces: floor };
  const s = fire({ mantel }), stand = { floor: 'room-floor', wall: 'back' as const, across: null }, { place } = placeIn(bare, stand, s), built = buildSpace({ name: 'Fire', place: place!, shape: s }, ['room-floor']);
  const r = standIn(bare, stand, s, place!, built.surfaces, true, built.things); assert.deepEqual(r.problems, []);
  return { ...bare, surfaces: r.surfaces, things: r.things };
}

test('a mantel may be wider than the tile and sit on top of it; within the tile it takes its place', () => {
  const top = buildSpace({ name: 'F', place: at(), shape: fire({ mantel }) }); assert.deepEqual(top.problems, []); assert.match(top.notes.join(), /sits on top of the tile/);
  assert.deepEqual(top.surfaces[0].openings.map(o => o.id), ['firebox'], 'it takes no tile away');
  const [t] = top.things!; assert.equal(t.kind, 'mantel'); assert.deepEqual(t.size, [mantel.width, mantel.depth, mantel.height]); near(t.at.x, 100 - inches(7)); near(t.at.y, 200); near(t.at.z, inches(50));
  const inside = buildSpace({ name: 'F', place: at(), shape: fire({ mantel: { width: inches(74), height: inches(6), up: inches(40) } }) }); assert.deepEqual(inside.surfaces[0].openings.map(o => o.id), ['firebox', 'mantel']); near(inside.things![0].size[1], inches(8));
  // On a chimney breast that stands out, the shelf on top reaches back to the wall. Turned a quarter, its back is along x.
  const breast = buildSpace({ name: 'F', place: at(90), shape: fire({ projection: inches(12), mantel }) }).things![0]; near(breast.size[1], inches(21)); near(breast.at.x, 100 - inches(12)); near(breast.at.y, 200 - inches(7));
  assert.match(buildSpace({ name: 'F', place: at(), shape: fire({ mantel: { ...mantel, depth: 0 } }) }).problems.join(), /mantel/i);
  assert.equal(buildSpace({ name: 'F', place: at(), shape: fire() }).things, undefined);
  assert.deepEqual(withThings([t], [t]).map(x => x.id), ['mantel', 'f-mantel']);
});

test('in a room it is drawn as wood on the wall, the firebox is hollow, and the floor nobody tiles is the floor of the room', () => {
  const job = living(), wall = job.surfaces.find(s => s.id === 'fire-front')!, tile = job.materials.find(m => m.type === 'tile')!, grout = job.materials.find(m => m.type === 'grout')!;
  assert.deepEqual(shellOf(job)!.plain, [], 'nothing is tiled yet, so the floor is shown as a surface to lay on');
  const laid = readJob(writeJob({ ...job, layers: [newField('t', 'Tile', wall.id, tile.id, grout.id)] })); assert.deepEqual(shellOf(laid)!.plain.map(p => p.id), ['room-floor']);
  const { scene, failed } = buildScene(laid), names = scene.children.map(o => o.name); assert.deepEqual(failed, []);
  for (const n of ['thing:fire-mantel/shelf', 'thing:fire-mantel/beam', 'fire-front/opening-firebox/sides', 'room-floor/bare-boards']) assert.ok(names.includes(n), n); assert.ok(!names.includes('room-floor/bare'));
  const beam = scene.getObjectByName('thing:fire-mantel/beam') as Mesh; assert.ok(beam.geometry.getAttribute('uv') && (beam.material as { map?: unknown }).map, 'with a grain');
  const back = new Box3().setFromObject(scene.getObjectByName('fire-front/opening-firebox')!), face = new Box3().setFromObject(scene.getObjectByName('fire-front/bare')!); assert.ok(back.max.z < face.max.z - 0.4);
});

test('a job of version 39 opens as it was', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v39.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 39); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('on a backsplash whole tile starts at the counter, and moves sideways for the outlets', () => {
  const base = startedJob('t', 'T', 'in'), tile = { ...base.materials.find(m => m.type === 'tile')!, id: 'four', shape: 'rectangle' as const, size: [inches(4), inches(4)] as [number, number] }, grout = base.materials.find(m => m.type === 'grout')!;
  const box = (id: string, x: number, w: number): Opening => ({ id, name: id, type: 'outlet', outline: rect(inches(x), inches(4), inches(w), inches(4.5)) });
  const make = (openings: Opening[], up = 36, high = 18): [Job, FieldLayer] => {
    const { surfaces } = buildSpace({ name: 'B', place: at(), shape: { ...newShape('backsplash', 'in') as Extract<ReturnType<typeof newShape>, { kind: 'backsplash' }>, width: inches(96), height: inches(high), counter: inches(up) } });
    const l: FieldLayer = { ...newField('t', 'Tile', surfaces[0].id, tile.id, grout.id), pattern: { type: 'grid' } }; return [{ ...base, materials: [...base.materials, tile], surfaces: [{ ...surfaces[0], openings }], layers: [l] }, l];
  };
  const bottom = ([job, l]: [Job, FieldLayer], origin: readonly [number, number]) => cutAt(repeatOf(job, { ...l, origin: [...origin] })!, roomBox(layerAreas(job, l.surface).get(l)!.room)!, 'bottom');
  const plain = make([]), first = startsFor(...plain)[0]; assert.match(first.name, /whole tile at the counter/); near(bottom(plain, first.origin), inches(4));
  const two = make([box('a', 14, 2.75), box('b', 70, 4.625)]), best = startsFor(...two)[0]; near(bottom(two, best.origin), inches(4));
  assert.equal(best.narrow, 0, 'no thin leg is left beside either'); 
  // Where the row at the top would be a sliver, the rows are shared out as on any wall.
  const low = make([], 36, 12.75); assert.doesNotMatch(startsFor(...low)[0].name, /counter/);
  // A wall that stands on the floor is no backsplash.
  assert.doesNotMatch(startsFor(...make([], 0))[0].name, /counter/);
});

test('a search that fits nothing says what fits without a word', () => {
  const c = joinCatalog([readCatalog(JSON.parse(readFileSync(new URL('../src/catalog/daltile.json', import.meta.url), 'utf8')))]), q = { text: 'white handmade 4 x 4 wall', shelf: 'tile' };
  assert.equal(findProducts(c, q).length, 0); const [n] = nearest(c, q); assert.deepEqual(n.without, ['handmade']); assert.ok(n.found.length);
  for (const { product, items } of n.found) assert.ok(items.some(i => /4 x 4/.test(i.name)), product.id);
  const filler = nearest(c, { text: 'a white 4 x 4 for the wall', shelf: 'tile' }); assert.deepEqual(filler[0].without, []);
  assert.deepEqual(nearest(c, { text: 'xyzzy' }), []);
});

test('the wall behind a camera that looks down is out of the picture, so a bathroom without a window is not black', () => {
  const job = startedJob('t', 'T', 'in'), room = buildSpace({ name: 'Bath', place: at(), shape: { ...newShape('room', 'in') as Extract<ReturnType<typeof newShape>, { kind: 'room' }>, width: inches(60), depth: inches(96) } }).surfaces, bare = { ...job, surfaces: room };
  const tub = { ...newShape('tub', 'in') as Extract<ReturnType<typeof newShape>, { kind: 'tub' }>, width: inches(60) }, stand = { floor: 'bath-floor', wall: 'back' as const, across: null }, { place } = placeIn(bare, stand, tub), made = buildSpace({ name: 'Tub', place: place!, shape: tub }, ['bath-floor']).surfaces, r = standIn(bare, stand, tub, place!, made, true);
  const tile = job.materials.find(m => m.type === 'tile')!, grout = job.materials.find(m => m.type === 'grout')!, full: Job = { ...bare, surfaces: r.surfaces, things: r.things, layers: r.surfaces.map((s, i) => newField(`t${i}`, 'Tile', s.id, tile.id, grout.id)) };
  const look = wholeRoom(full, 1.5), { scene } = buildScene(full), shell = shellOf(full)!; assert.ok(!shell.walls.some(w => w.window));
  openTowards(scene, full, look.from); const camera = new PerspectiveCamera(); aim(camera, look, 1.5);
  const seen = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), mesh = (n: string) => scene.getObjectByName(n) as Mesh;
  assert.equal(inPicture(mesh('room-front/wall'), seen), false); assert.equal(inPicture(mesh('tub-back-wall/bare'), seen), true); assert.equal(inPicture(mesh('bath-floor/bare'), seen), true);
  // It stands well clear of both long walls.
  const middle = 100 + inches(30); assert.ok(Math.abs(look.from.x - middle) < inches(60) * 0.21, `${look.from.x} beside ${middle}`);
});
