// Powder rooms, laundries and mudrooms down to 3 ft wide: drawn as a room, looked at from the doorway and not down at the floor, and furnished with what fits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import type { Job, Thing } from '../src/core/job.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { backOf } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { aim, toScene, wholeRoom } from '../src/view/camera.ts';
import { litFor, unlit } from '../src/view/moods.ts';
import { shellOf } from '../src/view/shell.ts';
import { furniture } from '../src/view/stage.ts';

function room(name: string, width: number, depth: number, door: [across: number, width: number] | null): Job {
  const job = newJob('j', 'Job for Ann', 'in'), holes = door ? [{ wall: 'front' as const, type: 'door' as const, across: inches(door[0]), up: 0, width: inches(door[1]), height: inches(80), depth: 0 }] : [];
  job.surfaces = buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(width), depth: inches(depth), walls: { back: false, left: false, right: false, front: false }, holes } }).surfaces;
  job.layers = job.surfaces.map(s => newField(`t-${s.id}`, 'Tile', s.id, 'sand-matte-12x12')); return job;
}
const stood = (job: Job) => furniture(job, shellOf(job)!), sizeOf = (job: Job) => { const { box: b } = shellOf(job)!; return [b.p1 - b.p0, b.q1 - b.q0].map(n => Math.round(n / 25.4)); };
/** How much of the height of a thing is in the first picture, from its foot to its top. */
function shown(job: Job, t: Thing, aspect = 1.5): number {
  const camera = new PerspectiveCamera(); aim(camera, wholeRoom(job, aspect), aspect);
  const at = [0.05, 0.25, 0.5, 0.75, 0.95]; return at.filter(v => { const q = toScene(toRoom(backOf(t), [t.size[0] / 2, v * t.size[2]], t.size[1])).project(camera); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; }).length / at.length;
}

test('a small floor with a door, or named for a small room, is the whole room', () => {
  assert.deepEqual(sizeOf(room('Floor', 38, 80, [4, 28])), [38, 80]); assert.deepEqual(sizeOf(room('Powder room floor', 60, 72, null)), [60, 72]); assert.deepEqual(sizeOf(room('Laundry', 72, 66, null)), [72, 66]);
  const [w, d] = sizeOf(room('Bathroom floor', 60, 72, null)); assert.ok(w * d > 2 * 60 * 72, 'otherwise it may be part of a larger room');
});

test('a laundry of 7 x 5 1/2 ft gets washer, dryer and cabinets, and all of them are in the first picture', () => {
  const job = room('Laundry floor', 84, 66, [24, 30]), all = stood(job); assert.deepEqual(all.map(t => t.kind), ['washer', 'dryer', 'wall-cabinets']);
  for (const t of all.slice(0, 2)) assert.equal(shown(job, t), 1, t.name); assert.ok(shown(job, all[2]) >= 0.4, 'the cabinets at least in part');
  const door = -inches(66) + 850 - 95; for (const t of all) assert.ok(t.at.y - t.size[1] > door, 'clear of the door');
});

test('a powder room gets a vanity and a toilet beside each other, and one sees both with the mirror', () => {
  for (const [w, d] of [[60, 72], [60, 84]]) {
    const job = room('Powder room floor', w, d, [12, 28]), all = stood(job), kinds = all.map(t => t.kind); for (const k of ['vanity', 'toilet', 'mirror'] as const) assert.ok(kinds.includes(k), `${k} in ${w} x ${d}`);
    assert.ok(!kinds.includes('plant'), 'a plant would only stand in the way'); for (const t of all.filter(t => ['vanity', 'toilet', 'mirror'].includes(t.kind))) assert.ok(shown(job, t) >= 0.8, `${t.name} in ${w} x ${d}`);
  }
});

test('from the doorway one looks at the room, less than 25 degrees down', () => {
  for (const [name, w, d] of [['Powder room floor', 60, 72], ['Laundry floor', 72, 96], ['Mudroom floor', 72, 84]] as const) for (const aspect of [1.5, 1]) {
    const { from, to } = wholeRoom(room(name, w, d, [18, 30]), aspect), down = Math.atan2(from.z - to.z, Math.hypot(to.x - from.x, to.y - from.y)) * 180 / Math.PI; assert.ok(down > 3 && down < 25, `${name} at ${aspect}: ${down}`); assert.ok(from.y < to.y - 100, `${name}: from the side of the door`);
  }
});

test('a room without a window and without lamps has its light on in a picture; one with a window, a lamp or an open side keeps its own', () => {
  const box = (walls: object): Job => { const job = room('Bath', 60, 98, [15, 30]); job.surfaces = buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(60), depth: inches(98), height: inches(42), walls: { back: true, left: true, right: true, front: true, ...walls } } }).surfaces; return job; };
  const shut = box({}); assert.ok(unlit(shut)); assert.ok(litFor(shut).lighting.lamps.length); assert.deepEqual(litFor(shut).surfaces, shut.surfaces);
  assert.ok(!unlit(litFor(shut))); const plain = room('Powder room floor', 60, 72, [12, 28]); assert.equal(unlit(plain), !shellOf(plain)!.walls.some(w => w.window)); assert.equal(litFor(plain), plain);
});
