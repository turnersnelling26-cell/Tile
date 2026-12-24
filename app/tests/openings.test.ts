// Openings moved with their insides, and to the joints of the tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bounds, type Point } from '../src/core/geometry.ts';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { insideOf, movedBy, moveOpening, toJoint } from '../src/core/openings.ts';
import { edgeCuts } from '../src/core/place.ts';
import { pairOf } from '../src/install/refit.ts';
import { meetings } from '../src/core/sides.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';

const shower = () => readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8'));
const wallOf = (job: Job) => job.surfaces.find(s => s.openings.some(o => o.type === 'niche'))!;
const nicheOf = (job: Job) => wallOf(job).openings.find(o => o.type === 'niche')!;

test('a niche moves with its back, sill, top and sides, and nothing else does', () => {
  const job = shower(), wall = wallOf(job), o = nicheOf(job), touching = meetings(job).map(pairOf).sort();
  const inside = insideOf(wall, o, meetings(job)); assert.equal(inside.length, 5);
  const next = { ...job, ...moveOpening(job, wall.id, o.id, [-40, 25]) };
  assert.deepEqual(movedBy(o.outline, nicheOf(next).outline)!.map(n => Math.round(n * 100) / 100), [-40, 25]);
  for (const s of next.surfaces) { const was = job.surfaces.find(x => x.id === s.id)!; if (inside.includes(s.id)) { assert.ok(Math.abs(s.place.z - was.place.z - 25) < 0.01); assert.deepEqual(s.outline, was.outline); } else if (s.id !== wall.id) assert.equal(s, was); }
  assert.deepEqual(meetings(next).map(pairOf).sort(), touching, 'it is as closed as before');
  assert.equal(movedBy(o.outline, o.outline.map(([x, y]): Point => [x * 2, y])), null, 'another size is no move');
});

test('a niche goes the shortest way to a joint, worked out by hand', () => {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 1000, 700), openings: [newOpening('n', 'Niche', 'niche', 300, 200, 350, 260)] }];
  const l: FieldLayer = { ...newField('f', 'Field', 'w', 't'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 5, origin: [105, 5] }; job.layers = [l];
  // Tiles end at 303 and 503 across; the area ends at 295, so 8 to the right. They begin at 505 and 705; it goes on from 655: 50. Rows end at 203 (the area at 195) and begin at 405 and 505 (it goes on from 465).
  assert.equal(toJoint(job, l, 'n', 0), 8); assert.equal(toJoint(job, l, 'n', 1), 8);
  const next = { ...job, ...moveOpening(job, 'w', 'n', [8, 8]) }; assert.equal(toJoint(next, l, 'n', 0), 0); assert.equal(toJoint(next, l, 'n', 1), 0);
  // Tile 20 further on: 28 to the right, or 70, but an outlet is in the way there. Then 130 to the left, where a tile begins at 525.
  const on: FieldLayer = { ...l, origin: [125, 5] }, there = { ...job, layers: [on] }; assert.equal(toJoint(there, on, 'n', 0), 28);
  job.surfaces[0].openings.push(newOpening('o', 'Outlet', 'outlet', 670, 300, 70, 100)); assert.equal(toJoint(there, on, 'n', 0), -130);
  assert.equal(toJoint({ ...job, layers: [{ ...l, rotationDeg: 45 }] }, { ...l, rotationDeg: 45 }, 'n', 0), null);
});

test('in the shower whole tile ends at the niche once it is moved up or down', () => {
  const job = shower(), wall = wallOf(job), o = nicheOf(job), l = job.layers.find((x): x is FieldLayer => x.type === 'field' && x.surface === wall.id)!, by = toJoint(job, l, o.id, 1)!;
  assert.ok(by && Math.abs(by) < 160);
  const next = { ...job, ...moveOpening(job, wall.id, o.id, [0, by]) }, laid = layoutSurface(next, wall.id).layers.find(x => x.layer.id === l.id)!;
  assert.ok(edgeCuts(next, l, laid.room, laid.pieces).some(c => c.opening && c.full && (c.end === 'top' || c.end === 'bottom')));
  assert.ok(bounds([nicheOf(next).outline]).y0 > 0);
});
