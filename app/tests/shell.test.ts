// The painted room round a job, measured without a browser: it fits the job, closes round it, and can be stood in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh } from 'three';
import { area, bounds } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { fromScene, toScene, wholeRoom } from '../src/view/camera.ts';
import { aim } from '../src/view/camera.ts';
import { buildScene, closedIn, openTowards } from '../src/view/scene.ts';
import { intoRoom, lookOf, shellOf, standingFrom, standsAt, walkTo } from '../src/view/shell.ts';
import { PerspectiveCamera, Vector3 } from 'three';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

test('a shower with nothing in front of it is a recess in the wall of a larger room', () => {
  // 1524 wide and open at the front, at y = -1181.1 (42 in and a curb of 4 1/2 in); its side walls end there.
  const job = sample('hill-country-shower'), shell = shellOf(job)!;
  assert.equal(shell.recess!.side, 'back'); near(shell.recess!.from, 0, 1); near(shell.recess!.to, 1524, 1);
  near(shell.box.q1, -1181.1, 1, 'the wall of the room is where the side walls end');
  near(shell.box.p1 - shell.box.p0, 3400, 1); near(shell.box.q1 - shell.box.q0, 3400, 1);
  const wall = shell.walls.find(w => w.name === 'back')!;
  near(area(wall.shapes), (3400 - 1524) * shell.ceiling, 3400, 'paint on both sides of the opening');
  assert.deepEqual(wall.baseboards.map(r => r.map(Math.round)), [[0, 938], [2462, 3400]]);
  assert.equal(shell.walls.length, 4); assert.equal(shell.walls.filter(w => w.window).length, 1); assert.equal(shell.walls.filter(w => w.door).length, 1);
  // The side walls of the shower are not carried on into the room.
  for (const id of ['shower-left-wall', 'shower-right-wall']) for (const p of shell.beside.get(id) ?? []) for (const at of p.outer) assert.ok(toRoom(job.surfaces.find(s => s.id === id)!, at)[1] > -1195, id);
});

test('a wall tiled from corner to corner has the side walls of its room at its ends', () => {
  const job: Job = { ...newJob('kitchen', 'Kitchen', 'in'), surfaces: [newSurface('back', 'Back wall', 'wall', 3658, 1829)], layers: [] }, wide = shellOf(job)!, snug: Job = { ...job, room: { ...lookOf(job), snug: true } }, shell = shellOf(snug)!;
  assert.ok(wide.box.p1 - wide.box.p0 > 3658 + 600); near(shell.box.p0, 0, 1); near(shell.box.p1, 3658, 1); near(shell.box.q1 - shell.box.q0, wide.box.q1 - wide.box.q0, 1);
  assert.deepEqual(shell.walls.map(w => w.name).sort(), ['front', 'left', 'right']); assert.equal(readJob(writeJob(snug)).room!.snug, true);
  assert.equal(readJob(JSON.stringify({ ...JSON.parse(writeJob(job)), schemaVersion: 57 })).room?.snug, undefined);
});

test('where the job goes on in front of the shower, its walls run on and the room is as wide as they stand', () => {
  const job = sample('walk-in-shower'), shell = shellOf(job)!; // its bathroom floor is as wide as the shower
  assert.equal(shell.recess, null); near(shell.box.p0, 0, 1); near(shell.box.p1, 1676.4, 1); assert.ok(shell.box.q0 < -2286 - 1500);
  // The floor of the room begins where that of the job ends.
  near(Math.max(...shell.floor.filter(p => area([p]) > 1e6).map(p => bounds([p.outer]).y1)), -2286, 1);
});

test('a shower beside a bathroom floor: the wall behind both runs on past the side of the shower, but not into the corner an L-shaped room leaves out', () => {
  const j = newJob('t', 'T', 'mm'), wall = (id: string, w: number, x: number, y: number, turnDeg: number) => { const s = newSurface(id, id, 'wall', w, 2100); return { ...s, wet: true, place: { ...s.place, x, y, turnDeg, tiltDeg: 90 } }; }, floor = (id: string, w: number, d: number, x: number, y: number) => { const s = newSurface(id, id, 'floor', w, d); return { ...s, place: { ...s.place, x, y } }; };
  const shower = [wall('back', 1200, 3000, 0, 0), wall('left', 900, 3000, -900, 90), wall('right', 900, 4200, 0, -90)], paint = (job: Job) => bounds(shellOf(job)!.beside.get('back')!.map(p => p.outer));
  j.surfaces = [...shower, floor('pan', 1200, 900, 3000, -900), floor('bath', 2700, 2100, 0, -2100)];
  assert.ok(paint(j).x0 < -2900, `${paint(j).x0}`); near(paint(j).x1, 1200, 1);
  // Seen from the bathroom floor the left side of the shower is left out, but the room is still shut: its window stays the only daylight. From outside a wall of the room goes.
  const from = (x: number, y: number) => { const { scene } = buildScene(j); openTowards(scene, j, { x, y, z: 1500 }); return scene; };
  const beside = from(1500, -1800), outside = from(1500, -9000);
  assert.ok(beside.children.some(o => !o.visible && o.name.startsWith('left/')), 'the side of the shower'); assert.ok(closedIn(beside));
  assert.ok(outside.children.some(o => !o.visible && o.name.startsWith('room-'))); assert.ok(!closedIn(outside));
  const l = newSurface('l', 'L', 'floor', 4200, 2400), ell = { ...l, outline: [[0, 0], [4200, 0], [4200, 2400], [3000, 2400], [3000, 1500], [0, 1500]] as [number, number][], place: { ...l.place, x: 0, y: -2400 } };
  j.surfaces = [...shower, ell]; assert.ok(paint(j).x0 > -5, `${paint(j).x0}`);
});

test('a room with walls all round gets no walls of its own, only a ceiling; a job out of doors gets no room', () => {
  const entry = shellOf(sample('entryway'))!; assert.deepEqual(entry.walls, []); near(area(entry.floor), (42 * 25.4) ** 2, 2e4, 'only the closet behind its corner, 42 in square, is left to floor');
  const j = newJob('t', 'T', 'mm'), patio = { ...newSurface('p', 'Patio', 'floor', 4000, 3000), outdoors: true }; j.surfaces = [patio];
  assert.equal(shellOf(j), null); assert.ok(!buildScene(j).scene.children.some(o => /^room-/.test(o.name)));
  assert.equal(shellOf(newJob('e', 'E', 'mm')), null);
});

test('the ceiling is at the top of tall tile, at 8 ft over a backsplash, and where the job says, but never below what is there', () => {
  assert.equal(Math.round(shellOf(sample('hill-country-shower'))!.ceiling), Math.round(-21.336 + 2459.736));
  const j = newJob('t', 'T', 'mm'); j.surfaces = [newSurface('w', 'W', 'wall', 2000, 500)]; assert.equal(shellOf(j)!.ceiling, 2440);
  j.room = { ...lookOf(j), ceiling: 3000 }; assert.equal(shellOf(j)!.ceiling, 3000);
  j.surfaces = [newSurface('w', 'W', 'wall', 2000, 3500)]; assert.equal(shellOf(j)!.ceiling, 3500);
});

test('the first view stands in the room, sees every tiled wall whole, and no paint is in the way', () => {
  for (const name of ['hill-country-shower', 'walk-in-shower', 'kitchen-backsplash', 'mural-wall', 'mosaic-panel']) for (const aspect of [1.5, 1]) {
    const job = sample(name), shell = shellOf(job)!, look = wholeRoom(job, aspect), camera = new PerspectiveCamera(); aim(camera, look, aspect);
    assert.equal(look.from.z, look.to.z, 'level');
    assert.ok(look.from.z < shell.ceiling && standingFrom(job, shell, [look.from.x, look.from.y], [look.to.x, look.to.y]).every((v, i) => Math.abs(v - [look.from.x, look.from.y][i]) < 700), name);
    if (aspect === 1.5) for (const s of job.surfaces.filter(s => s.type === 'wall')) for (const p of s.outline) { const q = toScene(toRoom(s, p)).project(camera); assert.ok(Math.abs(q.x) < 1 && Math.abs(q.y) < 1, `${name}: ${s.id} runs out of the picture`); }
    const { scene } = buildScene(job); openTowards(scene, job, look.from);
    for (const s of job.surfaces.filter(s => s.type === 'wall')) assert.ok((scene.children.filter(o => o instanceof Mesh && o.name.startsWith(`${s.id}/`))).every(o => o.visible), `${name}: ${s.id}`);
  }
});

test('the first view of a floor is a picture of the room: nothing of the void round it, and most of the floor', () => {
  const rooms: [string, Job][] = [['an entry', { ...newJob('e', 'E', 'mm'), surfaces: [newSurface('f', 'F', 'floor', 3048, 2438)] }], ['a hall', { ...newJob('h', 'H', 'mm'), surfaces: [newSurface('f', 'F', 'floor', 1200, 5200)] }], ['the entryway', sample('entryway')]];
  for (const [name, job] of rooms) for (const aspect of [1.5, 1, 0.7]) {
    const shell = shellOf(job)!, look = wholeRoom(job, aspect), camera = new PerspectiveCamera(), turn = intoRoom(shell.turnDeg), { box: b } = shell, floor = job.surfaces[0]; aim(camera, look, aspect);
    assert.ok(look.from.z > 1400 && look.from.z < shell.ceiling, `${name}: at the height of someone's eyes`);
    // Every corner of the picture meets the floor, a wall or the ceiling of the room, also where the camera stands a step behind a wall that is left out.
    const from = turn.to([look.from.x, look.from.y]), near = ([[0, 'p0', 'p1'], [1, 'q0', 'q1']] as const).flatMap(([i, low, high]) => from[i] < b[low] ? [[i, b[low]]] : from[i] > b[high] ? [[i, b[high]]] : []) as [0 | 1, number][];
    for (const u of [-1, 1]) for (const v of [-1, 1]) for (const [i, at] of near) {
      const e = fromScene(new Vector3(u, v, 0.5).unproject(camera)), to = turn.to([e.x, e.y]), t = (at - from[i]) / (to[i] - from[i]), z = look.from.z + (e.z - look.from.z) * t, along = from[1 - i] + (to[1 - i] - from[1 - i]) * t, [low, high] = i ? [b.p0, b.p1] : [b.q0, b.q1];
      assert.ok(t > 0 && z > -5 && z < shell.ceiling + 5 && along > low - 5 && along < high + 5, `${name} at ${aspect}: the void beside the room shows`);
    }
    const f = bounds([floor.outline]), spots = Array.from({ length: 100 }, (_, i): [number, number] => [f.x0 + (i % 10 + 0.5) / 10 * (f.x1 - f.x0), f.y0 + (Math.floor(i / 10) + 0.5) / 10 * (f.y1 - f.y0)]), seen = spots.filter(p => { const q = toScene(toRoom(floor, p)).project(camera); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; }).length;
    assert.ok(seen > 55, `${name} at ${aspect}: ${seen} of 100 places on the floor are in the picture`);
  }
});

test('low work is looked at from its own height, so the picture is not half bare wall', () => {
  const job: Job = { ...newJob('f', 'F', 'mm'), surfaces: [newSurface('w', 'W', 'wall', 1524, 1372)] }, look = wholeRoom(job, 1), camera = new PerspectiveCamera(); aim(camera, look, 1);
  const ys = job.surfaces[0].outline.map(p => toScene(toRoom(job.surfaces[0], p)).project(camera).y); assert.equal(look.from.z, look.to.z); assert.ok((Math.max(...ys) - Math.min(...ys)) / 2 > 0.6, `${ys}`);
});

test('one walks into the shower through its mouth, but not through walls, and slides along them', () => {
  const job = sample('hill-country-shower'), shell = shellOf(job)!;
  assert.ok(standsAt(job, shell, [762, -2500])); assert.ok(standsAt(job, shell, [762, -600]), 'in the shower'); assert.ok(standsAt(job, shell, [762, -1190]), 'in the opening');
  assert.ok(!standsAt(job, shell, [-400, -600]), 'behind the wall beside it'); assert.ok(!standsAt(job, shell, [762, -100]), 'nose to the tile'); assert.ok(!standsAt(job, shell, [762, 400])); assert.ok(!standsAt(job, shell, [762, -9000]));
  const [x, y] = walkTo(job, shell, [-400, -1430], [-300, -1300]); near(x, -300, 1); near(y, -1430, 1);
  assert.deepEqual(walkTo(job, shell, [762, -2500], [762, -2400]), [762, -2400]);
  // Cabinets are walked round.
  assert.ok(!standsAt(sample('kitchen-backsplash'), shellOf(sample('kitchen-backsplash'))!, [1500, -400])); assert.ok(standsAt(sample('kitchen-backsplash'), shellOf(sample('kitchen-backsplash'))!, [1800, -1600]));
});

test('version 31 opens unchanged, and the look of the room is kept in the job', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v31.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 31);
  const job = readJob(JSON.stringify(old)); assert.deepEqual(job, { ...old, schemaVersion: SCHEMA_VERSION });
  job.room = { paint: '#b4bda8', floor: 'walnut', ceiling: null }; assert.deepEqual(readJob(writeJob(job)).room, job.room);
  assert.throws(() => readJob(JSON.stringify({ ...job, room: { ...job.room, floor: 'lava' } })), /room\.floor/);
});
