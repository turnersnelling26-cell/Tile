// What made realistic pictures say something that is not so: a bath without a window that looked unlit, yellow and olive white tile, patches burnt out under a lamp, a mirror onto nothing, a niche that was not shown,
// a shop furnished like a home, and a firebox without a floor. Measured without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FrontSide, Mesh, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildSpace, newShape, type Fireplace, type Room, type Tub } from '../src/core/spaces.ts';
import { newField, newJob, newOpening } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { aim, photo, straightOn, toScene } from '../src/view/camera.ts';
import { brightest, develop, toScreen } from '../src/view/develop.ts';
import { litFor, moodLight, moodOf, unlit } from '../src/view/moods.ts';
import { buildScene, innerFace, openTowards } from '../src/view/scene.ts';
import { shellOf } from '../src/view/shell.ts';
import { furniture, roomKind } from '../src/view/stage.ts';

const all = { back: true, left: true, right: true, front: true };
function room(name: string, width: number, depth: number, walls = all, tiled = true): Job {
  const job = newJob('j', 'Job for Ann', 'in');
  job.surfaces = buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(width), depth: inches(depth), walls, height: inches(96), holes: [] } }).surfaces;
  job.layers = job.surfaces.filter(s => tiled || s.type === 'floor').map(s => newField(`t-${s.id}`, 'Tile', s.id)); return job;
}
const tub = (): Job => { const job = newJob('j', 'Job for Ann', 'in'); job.surfaces = buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape('tub', 'in') as Tub }).surfaces; job.layers = job.surfaces.map(s => newField(`t-${s.id}`, 'Tile', s.id)); return job; };

test('by day a bath without a window has its lights on, and the camera is set to their color', () => {
  const job = room('Bath', 96, 66); assert.ok(unlit(job));
  const day = moodLight(job, 'day'); assert.ok(day.lamps.length); assert.ok(day.lamps.every(l => l.kelvin === day.whiteBalance && l.beam! > 100), 'white light, thrown up the walls too');
  assert.deepEqual(litFor(job).lighting, day); assert.equal(moodOf(readJob(writeJob({ ...job, lighting: day }))), 'day', 'and the job file takes it');
  const window: Job = { ...job, surfaces: job.surfaces.map(s => s.id === 'bath-back-wall' ? { ...s, openings: [newOpening('w', 'Window', 'window', 600, 1100, 700, 900)] } : s) };
  assert.equal(moodLight(window, 'day').throughWindow, true, 'with a window daylight still comes from there');
});

test('white tile in white light comes out white, and warm light stays warm', () => {
  const seen = { level: 0.6, tint: [1.05, 1, 0.8] as [number, number, number] }, spread = (o = {}) => { const v = develop(seen, o).white.map((w, i) => w * seen.tint[i]); return Math.max(...v) / Math.min(...v); };
  assert.ok(spread({ plain: true }) < 1.09, `${spread({ plain: true })}`); assert.ok(spread() > 1.15); assert.ok(develop(seen, { plain: true }).longer > develop(seen).longer);
});

test('the brightest tile is not burnt out, and lamps and sparks do not count as tile', () => {
  const picture = (v: number, much: number) => { const px: number[] = [], own: number[] = []; for (let i = 0; i < 1000; i++) { const lit = i < 1000 * much; px.push(...Array(3).fill(Math.round(255 * toScreen(lit ? v : 0.3))), 255); own.push(...Array(3).fill(230), 255); } return brightest(px, own); };
  assert.ok(picture(0.97, 0.1) > 1.5); assert.ok(picture(0.97, 0.01) < 0.5, 'a spark');
  assert.equal(brightest([255, 255, 255, 255], [0, 0, 0, 255]), 0, 'a window has no color of its own');
  const light = { level: 0.7, tint: [1, 1, 1] as [number, number, number] }; assert.ok(develop(light, { bright: 1.5 }).longer < 0.8); assert.equal(develop(light, { bright: 0.8 }).longer, 1); assert.ok(develop(light, { bright: 9 }).longer > 0.5, 'but not dark either'); assert.equal(develop(light, { plain: true, bright: 9 }).longer, 1, 'by day the wall beside a window may go white'); assert.ok(develop(light, { plain: true, bright: 1.5, third: 1.1 }).longer < 0.9, 'but not the whole room');
});

test('a wall that is left out before the camera still stands for a mirror', () => {
  const job = room('Bath', 96, 66), { scene } = buildScene(job), eye = { x: 1200, y: -4000, z: 1300 }; openTowards(scene, job, eye);
  const gone = scene.children.filter((o): o is Mesh<any, any> => o instanceof Mesh && !o.visible && /^bath-front-wall\//.test(o.name)); assert.ok(gone.length > 1);
  const faces = gone.map(innerFace).filter(f => f !== null); assert.ok(faces.length); assert.ok(faces.every(f => f.material.side === FrontSide));
  const meets = (from: [number, number, number], way: [number, number, number]) => { const a = toScene(from), b = toScene([from[0] + way[0], from[1] + way[1], from[2] + way[2]]); return new Raycaster(a, b.sub(a).normalize()).intersectObjects(faces).length; };
  assert.equal(meets([400, -4000, 1300], [0, 1000, 0]), 0, 'the camera behind it looks through'); assert.ok(meets([400, -800, 1300], [0, -1000, 0]) > 0, 'from the room it is there');
});

test('close up shows the niche, whichever wall it is in, and a wall can be looked at before it is tiled', () => {
  const job = tub(), side = job.surfaces.find(s => s.id === 'tub-left-wall')!; side.openings = [newOpening('n', 'Niche', 'niche', 250, 700, 300, 500)];
  const camera = new PerspectiveCamera(), look = photo(job, 'close', 1.4)!; aim(camera, look, 1.4);
  for (const p of side.openings[0].outline) { const q = toScene(toRoom(side, p)).project(camera); assert.ok(q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1); }
  const bare = { ...tub(), layers: [] }; assert.deepEqual(photo(bare, 'front', 1.4), photo(tub(), 'front', 1.4)); assert.equal(photo(bare, 'floor', 1.4), null);
});

test('a shop or restaurant is not furnished like a home', () => {
  const kinds = (name: string) => { const job = room(name, 216, 168, { ...all, front: false }); return furniture(job, shellOf(job)!).map(t => t.kind); };
  for (const name of ['Coffee shop', 'Restaurant dining room', 'Hotel lobby']) { assert.equal(roomKind(room(name, 216, 168)), 'shop'); assert.ok(kinds(name).every(k => k === 'plant'), `${name}: ${kinds(name)}`); }
  assert.equal(roomKind(room('Restaurant restroom', 60, 72)), 'bath'); assert.equal(roomKind(room('Entry', 60, 72)), 'entry');
});

test('a firebox with tiled sides has a floor', () => {
  const job = newJob('j', 'Job for Ann', 'in'), shape = newShape('fireplace', 'in') as Fireplace; job.surfaces = buildSpace({ name: 'Fire', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...shape, opening: { ...shape.opening, depth: inches(16) } } }).surfaces;
  job.layers = job.surfaces.map(s => newField(`t-${s.id}`, 'Tile', s.id));
  const { scene } = buildScene(job), front = job.surfaces.find(s => s.id === 'fire-front')!, o = front.openings[0], xs = o.outline.map(p => p[0]), mid: [number, number] = [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...o.outline.map(p => p[1])) + 200];
  const hit = new Raycaster(toScene(toRoom(front, mid, -200)), new Vector3(0, -1, 0)).intersectObjects(scene.children.filter(o => o.visible))[0]; assert.match(hit.object.name, /firebox\/floor$/); assert.ok(hit.distance < 0.21);
});

test('a wide floor fills an upright picture, and tile seen from afar is told apart from its grout', () => {
  const floor = room('Shop floor', 216, 168).surfaces.find(s => s.type === 'floor')!, camera = new PerspectiveCamera(), wide = (aspect: number) => { aim(camera, straightOn(floor, aspect), aspect); const q = floor.outline.map(p => toScene(toRoom(floor, p)).project(camera)), span = (k: 'x' | 'y') => Math.max(...q.map(p => p[k])) - Math.min(...q.map(p => p[k])); assert.ok(Math.max(span('x'), span('y')) <= 2.001); return span('x') * span('y') / 4; };
  assert.ok(wide(2 / 3) > 0.7, `${wide(2 / 3)}`); assert.ok(wide(1.5) > 0.7);
  // The least step a depth of 24 bits tells apart at this distance, in mm.
  aim(camera, straightOn(floor, 2 / 3), 2 / 3); const far = camera.position.y; assert.ok(far > 8 && far ** 2 / camera.near / 2 ** 24 * 1000 < 0.05);
  aim(camera, photo(tub(), 'close', 1)!, 1); assert.equal(camera.near, 0.02);
});
