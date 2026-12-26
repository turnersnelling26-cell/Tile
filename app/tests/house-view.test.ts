// A job with the floors of several rooms is drawn as a house: walls between the rooms, open at the doorways, and no other floor between them. The trial: the picture showed the tiled rooms as
// islands in one large room with a wood floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh } from 'three';
import { area, bounds } from '../src/core/geometry.ts';
import type { Job } from '../src/core/job.ts';
import { buildSpace, newShape, type Hole, type Room } from '../src/core/spaces.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { behindDoor, intoDoorways } from '../src/core/through.ts';
import { inches } from '../src/core/units.ts';
import { wholeRoom } from '../src/view/camera.ts';
import { roomAt } from '../src/view/house.ts';
import { buildScene, openTowards } from '../src/view/scene.ts';
import { shellOf, standsAt } from '../src/view/shell.ts';

type Door = [wall: Hole['wall'], across: number, width: number, next: 'tile' | 'carpet'];
function room(job: Job, name: string, width: number, depth: number, doors: Door[], behind?: [string, string], under = true): Job {
  const holes = doors.map(([wall, across, width, next]) => ({ type: 'door' as const, wall, across: inches(across), width: inches(width), height: inches(80), up: 0, depth: 0, next, ...next === 'tile' ? {} : { lower: 0 } }));
  const made = buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(width), depth: inches(depth), holes } }, job.surfaces.map(s => s.id)); assert.deepEqual(made.problems, []);
  if (behind) { const by = behindDoor(job.surfaces.find(s => s.id === behind[0])!, behind[1], made.surfaces, inches(4.5)); assert.ok(typeof by !== 'string', String(by)); made.surfaces = made.surfaces.map(s => ({ ...s, place: { ...s.place, x: s.place.x + by[0], y: s.place.y + by[1] } })); }
  const next = { ...job, surfaces: [...job.surfaces, ...made.surfaces] }; return under ? intoDoorways(next, made.surfaces.map(s => s.id)).job : next;
}
const great = () => room(newJob('h', 'House', 'in'), 'Great room', 408, 216, [['back', 60, 42, 'tile']]);
function house(under = true): Job {
  const job = room(great(), 'Hall', 42, 144, [['front', 0, 42, 'tile'], ['right', 78, 30, 'tile'], ['back', 4, 32, 'carpet']], ['great-room-floor', 'door'], under);
  return room(job, 'Powder', 60, 66, [['left', 20, 30, 'tile']], ['hall-floor', 'door-2'], under);
}

test('floors joined by doorways are rooms with walls between them, open where the tile goes on', () => {
  for (const under of [true, false]) {
    const job = house(under), shell = shellOf(job)!, h = shell.house!; assert.ok(h, `a house, tile in the doorways: ${under}`); assert.equal(h.rooms.length, 3); assert.equal(h.main.floor.id, 'great-room-floor');
    // Each room has its true size again, without the tile that lies under the walls.
    assert.deepEqual(h.rooms.map(r => { const b = bounds([r.ring]); return [b.x1 - b.x0, b.y1 - b.y0].map(v => Math.round(v / 2.54) / 10); }), [[408, 216], [42, 144], [60, 66]]);
    assert.equal(shell.walls.length, 12);
    // Both sides of a wall have the hole, and a wall between two rooms is as thick as the space there.
    const holes = shell.walls.filter(w => w.through!.length); assert.equal(holes.length, 4); assert.ok(holes.every(w => Math.abs(w.thick! - inches(4.5) / 2) < 0.1), holes.map(w => w.thick).join());
    // Nothing is laid by the room itself but in doorways that the tile leaves bare.
    const bare = area(shell.floor), ways = inches(4.5) * inches(42 + 30); assert.ok(Math.abs(bare - (under ? 0 : ways)) < 500, `${bare}`);
    // One walks from room to room through the doorways, and not through the walls.
    const mid = (id: string) => { const s = job.surfaces.find(x => x.id === id)!, b = bounds([s.outline]); return toRoom(s, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); }, hall = mid('hall-floor'), wall = Math.max(...h.main.ring.map(p => p[1])) + 57;
    assert.ok(standsAt(job, shell, [hall[0], hall[1]])); assert.ok(standsAt(job, shell, [hall[0], wall]), 'in the doorway'); assert.ok(!standsAt(job, shell, [hall[0] + 2500, wall]), 'in the wall');
  }
});

test('the first view stands in or behind the largest room, and walls seen from behind are left out', () => {
  const job = house(), look = wholeRoom(job, 1.5), built = buildScene(job), h = shellOf(job)!.house!, at = roomAt(h, [look.from.x, look.from.y]);
  assert.ok(!at || at === h.main); assert.ok(look.from.z < 2440);
  openTowards(built.scene, job, look.from);
  const walls = built.scene.children.filter(o => o instanceof Mesh && /^room-\d+-\d+\/wall$/.test(o.name)); assert.equal(walls.length, 12); assert.ok(walls.some(w => w.visible) && walls.some(w => !w.visible));
  assert.equal(new Set(walls.map(w => w.name)).size, 12); built.dispose();
});

test('one floor, a shower, or floors that lie far apart are drawn as before', () => {
  assert.equal(shellOf(great())!.house, undefined);
  const job = house(); assert.equal(shellOf({ ...job, surfaces: job.surfaces.map((s, i) => i ? s : { ...s, wet: true }) })!.house, undefined);
  assert.equal(shellOf({ ...job, surfaces: job.surfaces.map(s => s.id === 'powder-floor' ? { ...s, place: { ...s.place, x: s.place.x + 3000 } } : s) })!.house, undefined);
});
