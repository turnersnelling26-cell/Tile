// The whole space on the card of a job: everything is in the picture, seen from the tiled side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera } from 'three';
import { readJob } from '../src/core/job.ts';
import { toRoom } from '../src/core/surface.ts';
import { CARD, inFront, lookIn, shade } from '../src/ui/spacePicture.ts';
import { aim, toScene } from '../src/view/camera.ts';

for (const name of ['marble-bathroom', 'hill-country-shower', 'walk-in-shower', 'kitchen-backsplash', 'entryway', 'mural-wall', 'rose-wall-bath', 'mosaic-panel', 'restaurant-bar']) test(`all of ${name} is on its card, and it fills it`, () => {
  const job = readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), look = lookIn(job), camera = new PerspectiveCamera(); aim(camera, look, CARD.width / CARD.height);
  const at = job.surfaces.flatMap(s => s.outline.map(p => toScene(toRoom(s, p)).project(camera))), x = at.map(p => p.x), y = at.map(p => p.y);
  assert.ok(at.every(p => Math.abs(p.x) <= 0.97 && Math.abs(p.y) <= 0.97 && p.z < 1));
  assert.ok(Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) > 1.4, 'it is not lost in the middle');
  // The largest tiled surface is seen from its tiled side.
  const [big] = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)).map(s => { const xs = s.outline.map(p => p[0]), ys = s.outline.map(p => p[1]); return { s, size: (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) }; }).sort((a, b) => b.size - a.size), o = toRoom(big.s, [0, 0]), n = toRoom(big.s, [0, 0], 1).map((v, i) => v - o[i]);
  assert.ok(n[0] * (look.from.x - o[0]) + n[1] * (look.from.y - o[1]) + n[2] * (look.from.z - o[2]) > 0);
});
test('what lies behind the camera is cut away, and floors are lighter than walls and undersides', () => {
  assert.equal(inFront([[0, 0, -1], [1, 0, -1], [1, 0, 1], [0, 0, 1]]).length, 4); assert.ok(inFront([[0, 0, -1], [1, 0, -1], [1, 0, 1], [0, 0, 1]]).every(p => p[2] <= -0.049)); assert.deepEqual(inFront([[0, 0, 1], [1, 0, 1], [1, 1, 2]]), []);
  assert.ok(shade([0, 0, 1]) > shade([0, -1, 0]) && shade([0, -1, 0]) > shade([0, 0, -1]));
});
