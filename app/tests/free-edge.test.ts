// The sides of tile that stay in view where a field stops, tile by tile (core/freeEdge.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { compose } from '../src/core/compose.ts';
import { drift } from '../src/core/drift.ts';
import { edgesInView } from '../src/core/freeEdge.ts';
import { readJob, type FieldLayer, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { buildScene } from '../src/view/scene.ts';

function wall(shape: Material['shape'], pattern: Pattern['type']): Job {
  let job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: [newSurface('wall', 'Wall', 'wall', 1208, 1000)], layers: [] }; const one = job.materials.find(m => m.id === 'sand-matte-12x12')!, make = (id: string): Material => ({ ...one, id, name: id, size: [100, 100], shape });
  job = { ...job, materials: [...job.materials, make('a'), make('b')] }; const laid = cover(job, job.surfaces[0], job.materials.find(m => m.id === 'a')!, { pattern, joint: 2, grout: job.materials.find(m => m.type === 'grout')!.id }).job;
  return { ...laid, layers: laid.layers.map(l => ({ ...l, edgeJoint: 0, origin: [0, 0] }) as FieldLayer) };
}
const two = (job: Job) => compose(job, { surfaces: ['wall'], unit: 1, paint: [{ tiles: ['a', 'b'], tone: 'x < 408 ? 0 : 1' }] }).job, view = (job: Job) => { const by = edgesInView(job, job.surfaces[0], layoutSurface(job, 'wall')); return Object.fromEntries([...by].map(([m, n]) => [m.id, Math.round(n)])); };

test('a field that stops at a straight line shows the sides of the tiles that lie there, each by its share', () => {
  const job = wall('rectangle', 'grid'), short = two({ ...job, layers: job.layers.map(l => ({ ...l, region: [[0, 0], [1208, 0], [1208, 510], [0, 510]] }) as FieldLayer) }), by = view(short);
  assert.ok(Math.abs(by.a + by.b - 1208) < 2, JSON.stringify(by)); assert.ok(Math.abs(by.b / by.a - 2) < 0.1, JSON.stringify(by)); assert.deepEqual(view(two(job)), {}, 'nothing where the tile fills the wall');
});
test('a free edge along hexagons is as long as their outlines, by color, and the buying list says so for each', () => {
  const free = drift(two(wall('hexagon', 'hexagon')), { surfaces: ['wall'], unit: 1, where: 'y < 500' }).job, by = view(free); // each tile of the top row shows two sides of 57.7 mm
  assert.ok(by.a > 300 && by.b > by.a * 1.6, JSON.stringify(by)); assert.ok(by.a + by.b > 1208 * 1.08 && by.a + by.b < 1208 * 1.3, JSON.stringify(by));
  const notes = jobTakeoff(free).items.filter(l => l.notes.some(n => /Its edge shows along/.test(n))).length; assert.equal(notes, 2);
});
test('behind a drift the second tile closes the edge, and none is in view', () => {
  const job = wall('hexagon', 'hexagon'), sub = { ...job.materials.find(m => m.id === 'a')!, id: 'sub', shape: 'rectangle' as const, size: [150, 75] as [number, number] }, by = view(drift({ ...job, materials: [...job.materials, sub] }, { surfaces: ['wall'], unit: 1, where: 'y < 500', into: { tile: 'sub', pattern: 'running-bond' } }).job);
  assert.ok(Object.values(by).reduce((n, v) => n + v, 0) < 60, JSON.stringify(by));
});

test('a trim chosen for an edge that ends in the open is drawn there in its own color, and the gap is no longer grout', () => {
  const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), { scene, failed } = buildScene(tub), trim = tub.materials.find(m => m.id === 'schluter-j-80-amgb')!; assert.equal(failed.length, 0);
  for (const [wall, side] of [['tub-surround-left-wall', 3], ['tub-surround-right-wall', 1]] as const) {
    const names: string[] = []; scene.traverse(o => { if (o.name.startsWith(`${wall}/`) && o.name.includes('/end-')) names.push(o.name); }); assert.equal(names.length, 1, names.join()); assert.match(names[0], new RegExp(`/end-edge-${side}$`));
    const mesh = scene.getObjectByName(names[0]) as Mesh<BufferGeometry, MeshStandardMaterial>; assert.equal(mesh.material.color.getHexString(), new Color(trim.color).getHexString());
  }
});
