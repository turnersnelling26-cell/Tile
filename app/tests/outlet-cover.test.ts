// The cover plate over an outlet has the color it is given in pictures, white where nobody gave one, and the job keeps it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Mesh, MeshPhysicalMaterial } from 'three';
import { readJob, writeJob } from '../src/core/job.ts';
import { buildScene } from '../src/view/scene.ts';

test('a cover plate is drawn in its own color, as paint or as metal', () => {
  const job = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), wall = job.surfaces.find(s => s.openings.filter(o => o.type === 'outlet').length > 1)!, [a, b] = wall.openings.filter(o => o.type === 'outlet');
  const look = (id: string) => { const built = buildScene(again); return (built.scene.getObjectByName(`${wall.id}/opening-${id}`) as Mesh).material as MeshPhysicalMaterial; };
  let again = job; assert.equal(look(a.id).color.getHexString(), 'f4f3ef');
  a.cover = { color: '#1c1c1c' }; b.cover = { color: '#a98549', metal: true }; again = readJob(writeJob(job)); assert.deepEqual(again.surfaces.find(s => s.id === wall.id)!.openings.find(o => o.id === b.id)!.cover, b.cover);
  assert.equal(look(a.id).color.getHexString(), '1c1c1c'); assert.equal(look(a.id).metalness, 0); assert.ok(look(b.id).metalness > 0);
  assert.throws(() => readJob(writeJob(job).replace('#a98549', 'brass')));
});
