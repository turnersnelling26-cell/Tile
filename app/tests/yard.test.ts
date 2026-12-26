// The house and garden drawn round a job out of doors: where they stand, that they keep off the tile, and that a patio can be built with a fall.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Mesh, PerspectiveCamera, type DirectionalLight, type Object3D } from 'three';
import type { Job } from '../src/core/job.ts';
import { firstLight, newJob, newSurface, startedJob } from '../src/core/starter.ts';
import { buildSpace, newShape, type Room, type Steps } from '../src/core/spaces.ts';
import { toRoom } from '../src/core/surface.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { aim, toScene, wholeRoom } from '../src/view/camera.ts';
import { moodLight, moodOf } from '../src/view/moods.ts';
import { buildScene, openTowards } from '../src/view/scene.ts';
import { hiddenOf, yardOf } from '../src/view/yard.ts';

const near = (a: number, b: number, by = 1, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const AT = { x: 500, y: 700, z: 0, turnDeg: 0 };
function made(shape: Room | Steps, turnDeg = 0): Job { const j = startedJob('t', 'T', 'mm'), b = buildSpace({ name: 'Out', place: { ...AT, turnDeg }, shape }); assert.deepEqual(b.problems, []); return { ...j, surfaces: b.surfaces }; }
const patio = (more: Partial<Room> = {}, turnDeg = 0) => made({ ...newShape('room', 'mm') as Room, width: 4800, depth: 3600, outdoors: true, ...more }, turnDeg);
const porch = () => made({ ...newShape('steps', 'mm') as Steps, width: 1800, count: 4, rise: 175, tread: 300, landing: 1200 });
const parts = (job: Job, name: RegExp) => buildScene(job).scene.children.filter(o => name.test(o.name));
/** In millimetres of the room. */
const boxOf = (o: Object3D) => { o.updateMatrixWorld(true); const b = new Box3().setFromObject(o); return { x0: b.min.x * 1000, x1: b.max.x * 1000, y0: -b.max.z * 1000, y1: -b.min.z * 1000, z0: b.min.y * 1000, z1: b.max.y * 1000 }; };

test('a patio falls to the front, and a floor with tiled walls says why it cannot', () => {
  const [floor] = patio({ fall: 2 }).surfaces, z = floor.outline.map(p => toRoom(floor, p)); near(Math.max(...z.map(p => p[2])) - Math.min(...z.map(p => p[2])), 72, 0.01, '2% of 3600');
  near(Math.max(...z.map(p => p[1])) - Math.min(...z.map(p => p[1])), 3600, 0.01, 'its plan stays as entered'); assert.equal(z.reduce((a, b) => a[2] < b[2] ? a : b)[1], Math.min(...z.map(p => p[1])));
  const walled = buildSpace({ name: 'x', place: AT, shape: { ...newShape('room', 'mm') as Room, fall: 2, walls: { back: true, left: false, right: false, front: false } } }); assert.match(walled.problems[0], /only without tiled walls/);
});

test('a patio lies behind a house with a door to it; steps lead to a front door over a path', () => {
  const y = yardOf(patio({ fall: 2 }))!; near(y.house.q, AT.y); near(y.house.floor, 72); near(y.ground, 0); assert.equal(y.front, false); assert.equal(y.door!.entry, false); near(y.door!.at + y.door!.width / 2, AT.x + 2400);
  const s = yardOf(porch())!; near(s.house.q, AT.y + 3 * 300 + 1200); near(s.house.floor, 700); near(s.ground, 0); assert.ok(s.front && s.door!.entry); assert.ok(parts(porch(), /^yard-ground\/path/).length > 5); assert.equal(parts(porch(), /^yard-fence/).length, 0);
});

test('nothing of the yard lies on the tile, whichever way the job is turned', () => {
  for (const turnDeg of [0, 90, -37]) {
    const job = patio({ fall: 2 }, turnDeg), [floor] = job.surfaces, scene = buildScene(job).scene; let seen = 0;
    const [o, u, v] = [toRoom(floor, [0, 0]), toRoom(floor, [1, 0]), toRoom(floor, [0, 1])], inFloor = (x: number, y: number) => [u, v].map(a => (x - o[0]) * (a[0] - o[0]) + (y - o[1]) * (a[1] - o[1]));
    for (const m of scene.children) if (m instanceof Mesh && /^yard-(plants\/(blades|shrubs)|ground)/.test(m.name)) { m.updateMatrixWorld(true); const at = m.geometry.getAttribute('position'); for (let i = 0; i < at.count; i++) { const p = toScene([0, 0, 0]).fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld), [a, b] = inFloor(p.x * 1000, -p.z * 1000); seen++; assert.ok(!(a > 60 && a < 4740 && b > 60 && b < 3540), `${m.name} at ${a}, ${b}`); } }
    assert.ok(seen > 1000);
  }
});

test('the house makes room for a tiled wall of the job, and a panel that stands alone gets no yard', () => {
  const job = patio(), wall = { ...newSurface('w', 'Wall', 'wall', 2400, 1300), outdoors: true, place: { x: AT.x + 1200, y: AT.y, z: 900, turnDeg: 0, tiltDeg: 90 } }, y = yardOf({ ...job, surfaces: [...job.surfaces, wall] })!;
  near(y.house.q, AT.y); assert.equal(y.house.taken.length, 1); assert.equal(y.door, null, 'the wall is where the door would be');
  const panel = newJob('p', 'P', 'mm'); panel.surfaces = [{ ...newSurface('p', 'Panel', 'panel', 1000, 2000), outdoors: true, place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: 90 } }]; assert.equal(yardOf(panel), null);
  assert.equal(yardOf({ ...job, surfaces: job.surfaces.map(s => ({ ...s, outdoors: false })) }), null, 'indoors');
});

test('the sun shines on a new job out of doors, from where daylight comes; even light has none', () => {
  const job = patio(), blank = startedJob('b', 'B', 'mm'), lit = { ...job, ...firstLight(blank, job.surfaces) }; assert.equal(moodOf(lit), 'day');
  const sun = buildScene(lit).scene.getObjectByName('sun') as DirectionalLight, d = sun.position.clone().sub(sun.target.position).normalize(), a = lit.lighting.daylightFromDeg * Math.PI / 180;
  near(Math.atan2(-d.z, d.x), a, 1e-6); assert.ok(d.y > 0.5);
  assert.equal(buildScene({ ...job, lighting: moodLight(job, 'even') }).scene.getObjectByName('sun'), undefined);
  assert.deepEqual(firstLight({ ...blank, lighting: { ...blank.lighting, daylight: 300 } }, job.surfaces), {}, 'light set by hand stays'); assert.deepEqual(firstLight(job, job.surfaces), {}); assert.deepEqual(firstLight(blank, [newSurface('f', 'F', 'floor', 900, 900)]), {});
});

test('the client is told that house and garden in the pictures are not theirs', () => {
  const picture = { id: 'a', name: 'Patio', from: { x: 0, y: -4000, z: 1600 }, to: { x: 0, y: 0, z: 0 }, fovDeg: 40, width: 2, height: 1, surroundings: true, made: '', jpeg: 'data:image/jpeg;base64,AAAA' } as Job['pictures'][number], out = (j: Job) => presentationHtml({ ...j, pictures: [picture] }, '2026-01-01');
  assert.match(out(patio()), /House, garden and planting in the pictures are drawn by the app/); const inside = patio(); inside.surfaces.forEach(s => { s.outdoors = false; }); assert.doesNotMatch(out(inside), /House, garden/);
});

test('the first view stands in the garden, sees all of the job, and nothing stands before it', () => {
  for (const job of [patio({ fall: 2 }), patio({}, 90), patio({ width: 12000, depth: 2000 }), porch()]) for (const aspect of [1.5, 0.7]) {
    const look = wholeRoom(job, aspect), camera = new PerspectiveCamera(); aim(camera, look, aspect);
    for (const s of job.surfaces) for (const p of s.outline) { const q = toScene(toRoom(s, p)).project(camera); assert.ok(q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1, s.name); }
    assert.ok(look.from.z > 1500 && look.from.z < (aspect < 1 ? 6000 : 3000), `${look.from.z}`); /* at eye height; in an upright picture a patio is seen from as high as an upper window */ assert.ok(!hiddenOf(yardOf(job)!, [look.from.x, look.from.y]).includes('yard-house'));
  }
  // From behind the house, the house gives way; from outside a fence, the fence.
  const job = patio(), { scene } = buildScene(job), shown = (name: RegExp) => scene.children.filter(o => name.test(o.name)).every(o => o.visible);
  openTowards(scene, job, { x: 2900, y: 6000, z: 1600 }); assert.ok(!shown(/^yard-house\/body/) && !shown(/^yard-roof/) && shown(/^yard-fence-front/));
  openTowards(scene, job, { x: 2900, y: -14000, z: 1600 }); assert.ok(shown(/^yard-house\/body/) && !shown(/^yard-fence-front/) && shown(/^yard-fence-left/));
  const lawn = boxOf(scene.children.find(o => o.name === 'yard-ground/lawn')!); near(lawn.z1, -12, 0.5, 'the lawn lies below the tile');
});
