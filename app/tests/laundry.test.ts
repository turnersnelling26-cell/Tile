// Rooms other than baths: each is furnished with what belongs there, never with a vanity, clear of doors and paths, and the tile runs on under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, type Box } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildSpace, newShape, type Room } from '../src/core/spaces.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { MOVED_IN, newThing, STAGING } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { applyChanges } from '../server/tools.ts';
import { boundsOf } from './staged.ts';
import { shellOf } from '../src/view/shell.ts';
import { furniture, keptFurniture, roomKind } from '../src/view/stage.ts';
import { yardOf } from '../src/view/yard.ts';

const ft = (n: number) => inches(12 * n), hits = (a: Box, b: Box) => a.x0 < b.x1 - 0.1 && b.x0 < a.x1 - 0.1 && a.y0 < b.y1 - 0.1 && b.y0 < a.y1 - 0.1;
/** A tiled floor with a door in its front wall. */
function floor(name: string, width: number, depth: number, more: Partial<Room> = {}): Job {
  const job = newJob('j', 'Job for Ann', 'in'), shape = { ...newShape('room', 'in') as Room, width: ft(width), depth: ft(depth), walls: { back: false, left: false, right: false, front: false }, ...more };
  job.surfaces = buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape }).surfaces; job.layers = job.surfaces.filter(s => s.type === 'floor').map(s => newField(`t-${s.id}`, 'Tile', s.id, 'sand-matte-12x12')); return job;
}
const door = { wall: 'front' as const, type: 'door' as const, across: ft(3), up: 0, width: inches(32), height: inches(80), depth: 0 }, kinds = (job: Job) => furniture(job, shellOf(job)!).map(t => t.kind);
/** Everything stands in the room, nothing in anything else, and not before a door. */
function clear(job: Job) {
  const shell = shellOf(job)!, { box } = shell, all = furniture(job, shell).map(t => ({ t, b: boundsOf(t, shell.turnDeg) }));
  for (const { t, b } of all) assert.ok(b.x0 > box.p0 - 1 && b.x1 < box.p1 + 1 && b.y0 > box.q0 - 1 && b.y1 < box.q1 + 1, `${t.name} stands in the room`);
  const over = (a: typeof all[number], b: typeof all[number]) => a.t.at.z < b.t.at.z + b.t.size[2] - 0.1 && b.t.at.z < a.t.at.z + a.t.size[2] - 0.1;
  for (const [i, a] of all.entries()) for (const c of all.slice(i + 1)) assert.ok(!(over(a, c) && hits(a.b, c.b)), `${a.t.name} and ${c.t.name}`);
  for (const w of shell.walls) for (const d of [...w.door ? [w.door] : [], ...w.more]) { const o = bounds([d]), before = boundsOf({ at: { x: w.surface.place.x, y: w.surface.place.y, z: 0 }, turnDeg: w.surface.place.turnDeg, size: [1, 1, 1] }, shell.turnDeg); if (w.name === 'front') assert.ok(!all.some(({ b }) => hits(b, { x0: before.x1 - o.x1, x1: before.x1 - o.x0, y0: box.q0, y1: box.q0 + 800 })), 'free before the door'); }
}

test('what a job says about its room', () => {
  const says: [string, string | null][] = [['Laundry floor', 'laundry'], ['Utility room', 'laundry'], ['Mud room', 'mudroom'], ['Kitchen floor', 'kitchen'], ['Foyer', 'entry'], ['Powder room', 'bath'], ['Room or entryway floor', null], ['Den', null]];
  for (const [name, kind] of says) assert.equal(roomKind(floor(name, 10, 9)), kind, name);
  assert.equal(roomKind({ ...floor('Floor', 10, 9), name: 'Smith laundry' }), 'laundry', 'the name of the job, when no surface says it'); assert.equal(roomKind(floor('Patio', 16, 12, { outdoors: true })), 'patio');
  const wet = floor('Floor', 10, 9); wet.surfaces[0].wet = true; assert.equal(roomKind(wet), 'bath');
  const den = floor('Laundry floor', 10, 9); den.things = [newThing(den, 'tub', den.surfaces[0])]; assert.equal(roomKind(den), 'bath', 'a tub says more than a name');
});

test('a laundry gets a washer and a dryer, also when its floor is marked wet, and never a vanity', () => {
  const job = floor('Laundry floor', 9, 8, { holes: [door] }); clear(job); assert.deepEqual(kinds(job), ['washer', 'dryer', 'wall-cabinets', 'plant']);
  const wet = structuredClone(job); wet.surfaces[0].wet = true; clear(wet); assert.deepEqual(kinds(wet).slice(0, 2), ['washer', 'dryer']); for (const k of ['vanity', 'toilet', 'towel', 'mat']) assert.ok(!kinds(wet).includes(k as never), k);
  const [washer, dryer] = furniture(job, shellOf(job)!); assert.equal(washer.turnDeg, dryer.turnDeg); assert.ok(Math.abs(Math.hypot(washer.at.x - dryer.at.x, washer.at.y - dryer.at.y) - washer.size[0] - 25) < 0.5, 'side by side'); assert.ok(washer.at.z > 0, 'on the tile, not in it');
  const own = { ...job, things: [newThing(job, 'washer', job.surfaces[0])] }; assert.ok(!kinds(own).includes('washer') && !kinds(own).includes('dryer'), 'none beside those of the job');
  assert.deepEqual(kinds({ ...job, ...keptFurniture(job) }), [], 'put into the job they are not added again');
});

test('a mudroom gets a bench with hooks, a kitchen cabinets round a range, a powder room its vanity, and an entry stays as it was', () => {
  const mud = floor('Mudroom floor', 9, 8, { holes: [door] }); clear(mud); assert.deepEqual(kinds(mud), ['mud-bench', 'plant']);
  const kitchen = floor('Kitchen floor', 13, 11, { holes: [door] }); clear(kitchen); const all = kinds(kitchen); for (const k of ['base-cabinets', 'range', 'hood', 'wall-cabinets', 'bowl', 'vase'] as const) assert.ok(all.includes(k), k); for (const k of ['vanity', 'plant', 'bench', 'mirror'] as const) assert.ok(!all.includes(k), k);
  assert.ok(!kinds(floor('Kitchen floor', 8, 8)).includes('vanity'));
  const powder = floor('Powder room', 9, 8, { holes: [door] }); clear(powder); assert.ok(['vanity', 'toilet'].every(k => kinds(powder).includes(k as never)));
  assert.deepEqual(kinds(floor('Foyer', 10, 10, { holes: [door] })).sort(), ['bench', 'mirror', 'plant']);
});

test('a patio gets a table beside the path and pots beside the door, down on a floor that falls, and steps only the pots', () => {
  const job = floor('Patio', 18, 13, { outdoors: true, fall: 2 }), yard = yardOf(job)!, all = keptFurniture(job).things, b = (i: number) => boundsOf(all[i], yard.turnDeg), d = yard.door!; assert.deepEqual(all.map(t => t.kind), ['patio-table', 'planter', 'planter']);
  const reach = bounds([job.surfaces[0].outline]), wide = reach.x1 - reach.x0; for (const i of [0, 1, 2]) { assert.ok(b(i).x0 > yard.held.p0 && b(i).x1 < yard.held.p0 + wide && b(i).y1 < yard.house.q); assert.ok(!hits(b(i), { x0: d.at, x1: d.at + d.width, y0: yard.house.q - 800, y1: yard.house.q }), 'the door is free'); for (const k of [0, 1, 2]) if (k !== i) assert.ok(!hits(b(i), b(k))); }
  const mid = d.at + d.width / 2; assert.ok(b(0).x1 < mid - 300 || b(0).x0 > mid + 300, 'one walks straight out'); assert.ok(all[0].at.z < all[1].at.z, 'lower where the floor is lower');
  assert.deepEqual(keptFurniture({ ...job, things: all }).things, all);
  const steps = newJob('s', 'S', 'in'); steps.surfaces = buildSpace({ name: 'Front steps', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('steps', 'in'), width: ft(7), landing: ft(5), outdoors: true } as never }).surfaces; assert.deepEqual(keptFurniture(steps).things.map(t => t.kind), ['planter', 'planter']);
});

test('they are added through edit_job, open again, and change no tile that is counted', () => {
  const job = floor('Laundry floor', 9, 8), add = (preset: string) => ({ at: 'things', add: { preset, surface: job.surfaces[0].id } }), more = applyChanges(job, ['washer', 'dryer', 'mud-bench', 'patio-table', 'planter', 'bar-stool'].map(add));
  assert.deepEqual(more.things.map(t => t.kind), [...MOVED_IN]); assert.deepEqual(readJob(writeJob(more)), more); assert.ok(more.things.every(t => STAGING.has(t.kind) && t.at.z > 0));
  assert.deepEqual(jobTakeoff(more), jobTakeoff(job)); assert.ok(jobTakeoff(job).items.length > 0);
});
