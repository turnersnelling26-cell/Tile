// Cabinets, a hood and the like in the 3D view: where they stand, how large they are, and that they change nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, type Mesh } from 'three';
import { changesSince, approve, backTo } from '../src/core/approve.ts';
import { describeChanges } from '../src/core/changes.ts';
import { readJob, writeJob, type Job, type Thing } from '../src/core/job.ts';
import { jobMarks, sceneMark } from '../src/core/marks.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { newThing, PRESETS, type Preset } from '../src/core/things.ts';
import { buildScene, openTowards } from '../src/view/scene.ts';
import { partsOf } from '../src/view/things.ts';
import { packageHtml } from '../src/install/package.ts';
import { addThings } from './upgrade.ts';

const IN = 25.4;
/** Two walls and a floor: one wall along y = 0 facing the room at -y, one along x = 0 facing +x. */
function room(): Job {
  const job = newJob('r', 'R', 'in'), back = newSurface('back', 'Back', 'wall', 120 * IN, 96 * IN), left = newSurface('left', 'Left', 'wall', 48 * IN, 96 * IN), floor = newSurface('floor', 'Floor', 'floor', 120 * IN, 48 * IN);
  left.place = { x: 0, y: -48 * IN, z: 0, turnDeg: 90, tiltDeg: 90 };
  floor.place.y = -48 * IN;
  job.surfaces = [back, left, floor]; job.layers = [newField('tile', 'Tile', 'back')];
  return job;
}
/** The box round a thing in the room, in inches: x, y, z from and to. Handles stand out from it and are left out. */
function box(job: Job, id: string): number[] {
  const all = new Box3();
  for (const o of buildScene(job).scene.children as Mesh[]) if (o.name.startsWith(`thing:${id}/`) && !/handles|rose/.test(o.name)) all.union(new Box3().setFromObject(o, true));
  return [all.min.x, all.max.x, -all.max.z, -all.min.z, all.min.y, all.max.y].map(m => +(m * 1000 / IN).toFixed(3) + 0);
}

test('a thing is put in the middle of the wall chosen, with its back against it', () => {
  const job = room(), [back, left, floor] = job.surfaces;
  // 36 in wide on a wall of 120: from 42 to 78, 13 deep towards -y, from 54 to 84 up.
  job.things = [newThing(job, 'wall-cabinets', back)];
  assert.deepEqual(box(job, 'wall-cabinets'), [42, 78, -13, 0, 54, 84]);
  // The left wall runs from y = -48 to 0, so its middle is -24, and it faces +x.
  job.things.push(newThing(job, 'base-cabinets', left));
  assert.deepEqual(box(job, 'base-cabinets'), [0, 24, -42, -6, 0, 34.5]);
  // On a floor of 120 x 48 a box of 24 x 18 stands in the middle.
  job.things.push(newThing(job, 'box', floor));
  assert.deepEqual(box(job, 'plain-box'), [48, 72, -33, -15, 0, 18]);
  // A baseboard is as long as its wall. A second one gets a name of its own.
  job.things.push(newThing(job, 'baseboard', left), newThing({ ...job, things: [...job.things, newThing(job, 'baseboard', left)] }, 'baseboard', back));
  assert.deepEqual([box(job, 'baseboard'), box(job, 'baseboard-2')], [[0, 0.625, -48, 0, 0, 5.5], [0, 120, -0.625, 0, 0, 5.5]]);
  assert.deepEqual(readJob(writeJob(job)), job);
});

test('every kind fills the size entered, also a very small or odd one', () => {
  for (const kind of new Set(Object.values(PRESETS).map(p => p.kind))) for (const size of [[900, 600, 880], [2400, 330, 760], [300, 20, 2000], [40, 40, 40], [5, 1, 5], [3000, 10, 90]] as Thing['size'][]) {
    const all = new Box3();
    for (const { name, geometry } of partsOf({ kind, size })) {
      const p = geometry.getAttribute('position');
      assert.ok([...p.array, ...geometry.getAttribute('normal').array].every(Number.isFinite), `${kind} ${size}: ${name}`);
      if (!p.count || /handles|rose/.test(name)) continue;
      geometry.computeBoundingBox(); all.union(geometry.boundingBox!);
    }
    [all.min.x, all.min.y, all.min.z, all.max.x - size[0] / 1000, all.max.y - size[2] / 1000, all.max.z - size[1] / 1000].forEach(d => assert.ok(Math.abs(d) < 1e-6, `${kind} ${size}: off by ${d} m`));
  }
});

test('what stands against a wall seen from behind is left out with it', () => {
  const job = room(), [back, left] = job.surfaces;
  job.things = [newThing(job, 'hood', back), newThing(job, 'door', left)];
  const { scene } = buildScene(job), seen = (from: { x: number; y: number; z: number }) => {
    openTowards(scene, job, from);
    return ['thing:range-hood', 'thing:door'].filter(n => scene.children.some(o => o.visible && o.name.startsWith(n + '/')));
  };
  assert.deepEqual(seen({ x: 1500, y: -3000, z: 1500 }), ['thing:range-hood', 'thing:door']);
  assert.deepEqual(seen({ x: -2000, y: -500, z: 1500 }), ['thing:range-hood']);
  assert.deepEqual(seen({ x: 1500, y: 2000, z: 1500 }), ['thing:door']);
});

test('things change pictures and the history, and nothing that is cut, bought, approved or installed', () => {
  const job = room(), next = { ...job, things: [newThing(job, 'hood', job.surfaces[0])] };
  assert.notEqual(sceneMark(next), sceneMark(job));
  assert.equal(sceneMark({ ...next, things: [{ ...next.things[0], name: 'Other name' }] }), sceneMark(next));
  assert.deepEqual(jobMarks(next), jobMarks(job));
  assert.equal(packageHtml(next, 'today'), packageHtml(job, 'today'));
  assert.deepEqual(describeChanges(job, next), ['In the room, Range hood: added']);
  const wider = { ...next, things: [{ ...next.things[0], size: [36 * IN, 20 * IN, 42 * IN] as Thing['size'] }] };
  assert.deepEqual(describeChanges(next, wider), ['In the room, Range hood: size 30 in × 20 in × 42 in → 36 in × 20 in × 42 in']);
  const agreed = approve(job, { by: 'A', role: 'client', on: '2026-12-24', note: '', total: null, surfaces: ['back'] });
  assert.deepEqual(changesSince(next, agreed), []);
  assert.deepEqual({ ...next, ...backTo(next, agreed) }.things, next.things);
});

test('a job of the fifteenth version opens with nothing lost, and wrong things are refused', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v15.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 15); assert.deepEqual(readJob(JSON.stringify(old)), addThings(old));
  const job = room(), t = newThing(job, 'door' satisfies Preset);
  for (const [things, why] of [[[t, t], /things: "door" is used twice/], [[{ ...t, size: [1, 2] }], /things\[0\]\.size: must be three numbers/], [[{ ...t, kind: 'sofa' }], /kind: must be one of/]] as const) assert.throws(() => writeJob({ ...job, things } as unknown as Job), why);
});

test('a bar gets as many bottles as its shelf holds, the same ones every time, and a pendant keeps its dome on a longer cord', () => {
  // The glass of a bottle and its cap are two parts each. In a row 13 in high a bottle has about 4.4 in.
  const row = (wide: number) => partsOf({ kind: 'bar-bottles', size: [wide * IN, 4 * IN, 13 * IN] }), count = (wide: number) => row(wide).length / 2;
  assert.deepEqual([count(4), count(22), count(44)], [1, 5, 10]);
  assert.deepEqual(row(44).map(p => [p.tint, ...p.geometry.getAttribute('position').array.slice(0, 9)]), row(44).map(p => [p.tint, ...p.geometry.getAttribute('position').array.slice(0, 9)]));
  assert.ok(new Set(row(44).filter((_, i) => i % 2 === 0).map(p => { p.geometry.computeBoundingBox(); return Math.round(p.geometry.boundingBox!.max.y * 1000); })).size >= 4, 'several heights');
  const dome = (high: number) => { const [g] = partsOf({ kind: 'pendant', size: [14 * IN, 14 * IN, high * IN] }).map(p => p.geometry); g.computeBoundingBox(); return +(g.boundingBox!.max.y * 1000 / IN).toFixed(2); };
  assert.equal(dome(25), dome(60));
  const job = room(); job.things = (['bar-stool', 'pendant', 'bar-bottles'] as const).map(p => newThing(job, p, job.surfaces[p === 'bar-stool' ? 2 : 0]));
  assert.deepEqual(readJob(writeJob(job)), job);
});
