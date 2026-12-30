// The standard picture: each room alone, in the same light and from the same place, and the job itself left as it is.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { oneRoom, roomsOf, STANDARD, standardJob, standardLook } from '../src/view/standard.ts';

const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), FAR = 5080;
/** The same bath twice in one job, the second 200 in to the right. */
const two = (): Job => {
  const as = (id: string) => `second-${id}`;
  return { ...tub, surfaces: [...tub.surfaces, ...tub.surfaces.map(s => ({ ...s, id: as(s.id), place: { ...s.place, x: s.place.x + FAR } }))], layers: [...tub.layers, ...tub.layers.map(l => ({ ...l, id: as(l.id), surface: as(l.surface) }))],
    things: [...tub.things, ...tub.things.map(t => ({ ...t, id: as(t.id), at: { ...t.at, x: t.at.x + FAR } }))] };
};

test('two baths side by side in one job are two rooms, and each is shown alone', () => {
  assert.equal(roomsOf(tub).length, 1); assert.equal(oneRoom(tub), tub);
  const job = two(), before = JSON.stringify(job); assert.equal(roomsOf(job).length, 2);
  const second = oneRoom(job, `second-${tub.surfaces[0].id}`);
  assert.equal(second.surfaces.length, tub.surfaces.length); assert.ok(second.surfaces.every(s => s.id.startsWith('second-')));
  assert.ok(second.layers.every(l => l.surface.startsWith('second-'))); assert.equal(second.materials.length, job.materials.length);
  assert.deepEqual(second.things.map(t => t.id), tub.things.map(t => `second-${t.id}`));
  readJob(writeJob(standardJob(job, second.surfaces[0].id))); // still a whole job
  assert.equal(JSON.stringify(job), before);
});

test('two like rooms get the same light and the same frame', () => {
  const job = two(), [a, b] = roomsOf(job).map(r => standardJob(job, r[0].id)), [la, lb] = [a, b].map(j => standardLook(j));
  assert.equal(a.room?.furnished, true); assert.ok(a.lighting.lamps.length > 0, 'a bath without a window has its lights on');
  assert.deepEqual(a.lighting.lamps.map(l => l.lumens), b.lighting.lamps.map(l => l.lumens)); assert.equal(a.lighting.brightness, b.lighting.brightness);
  for (const k of ['from', 'to'] as const) { assert.ok(Math.abs(lb[k].x - la[k].x - FAR) < 0.01); assert.ok(Math.abs(lb[k].y - la[k].y) < 0.01); assert.equal(lb[k].z, la[k].z); }
  assert.ok(STANDARD.height > STANDARD.width);
});
