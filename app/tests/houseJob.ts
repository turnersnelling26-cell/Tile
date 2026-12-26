// The ground floor of a house in one tile, for the tests: a great room, a hall, a powder room and a laundry, with the doorways between them.
import assert from 'node:assert/strict';
import type { Job } from '../src/core/job.ts';
import { buildSpace, newShape, type Hole, type Room } from '../src/core/spaces.ts';
import { newJob } from '../src/core/starter.ts';
import { behindDoor, intoDoorways } from '../src/core/through.ts';
import { inches } from '../src/core/units.ts';
import { layTile } from '../server/tools.ts';

type Door = [wall: Hole['wall'], across: number, width: number, next: 'tile' | 'carpet' | 'wood'];
export function room(job: Job, name: string, width: number, depth: number, doors: Door[], behind?: [string, string]): Job {
  const holes = doors.map(([wall, across, width, next]) => ({ type: 'door' as const, wall, across: inches(across), width: inches(width), height: inches(80), up: 0, depth: 0, next, ...next === 'tile' ? {} : { lower: 0 } }));
  const made = buildSpace({ name, place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { ...newShape('room', 'in') as Room, width: inches(width), depth: inches(depth), holes } }, job.surfaces.map(s => s.id)); assert.deepEqual(made.problems, []);
  if (behind) { const by = behindDoor(job.surfaces.find(s => s.id === behind[0])!, behind[1], made.surfaces, inches(4.5)); assert.ok(typeof by !== 'string', String(by)); made.surfaces = made.surfaces.map(s => ({ ...s, place: { ...s.place, x: s.place.x + by[0], y: s.place.y + by[1] } })); }
  return intoDoorways({ ...job, surfaces: [...job.surfaces, ...made.surfaces] }, made.surfaces.map(s => s.id)).job;
}
/** A great room of 34 x 18 ft, a hall 42 in wide behind it, a powder room and a laundry to the right of the hall. */
export function house(): Job {
  let job = newJob('h', 'House', 'in');
  job.materials = job.materials.map(m => m.id === 'charcoal-matte-12x24' ? { ...m, id: 'plank', name: 'Plank', size: [inches(47), inches(7.75)] as [number, number] } : m);
  job = room(job, 'Great room', 408, 216, [['back', 60, 42, 'tile']]);
  job = room(job, 'Hall', 42, 144, [['front', 0, 42, 'tile'], ['right', 78, 30, 'tile'], ['right', 12, 32, 'tile'], ['back', 4, 32, 'carpet']], ['great-room-floor', 'door']);
  job = room(job, 'Powder', 60, 66, [['left', 20, 30, 'tile']], ['hall-floor', 'door-2']);
  return room(job, 'Laundry', 84, 74, [['left', 20, 32, 'tile']], ['hall-floor', 'door-3']);
}
export const laid = (job = house()) => layTile(job, { surfaces: 'floors', tile: 'plank', joint: '3/16 in' } as Parameters<typeof layTile>[1]).job;
