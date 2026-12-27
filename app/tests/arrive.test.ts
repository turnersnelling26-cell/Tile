// Someone who watches the AI never sees a bare wall while it is composed anew: the tile of before stays until the new is upon it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh } from 'three';
import { readJob, type Job } from '../src/core/job.ts';
import { Arrival, whatLies } from '../src/view/arrive.ts';
import { buildScene } from '../src/view/scene.ts';

const before = readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8')), field = before.layers.find(l => l.type === 'field')!, wall = field.surface;
const how = { order: 'up' as const, ms: 1000, surfaces: [wall] }, tiles = (m: Mesh) => m.name.startsWith(`${wall}/`), turns = (m: Mesh) => new Set(m.geometry.getAttribute('lands').array as Float32Array);
/** The room as it was and as it is, and what stands in the new one of the old. */
function change(after: Job) { const old = buildScene(before, false), next = buildScene(after, false); return new Arrival(next, after, whatLies(old, before), how, 0, { built: old, job: before }); }

test('a wall laid in another tile keeps the old one until it is covered', () => {
  const other = before.materials.find(m => m.id !== field.material && m.type === before.materials.find(x => x.id === field.material)!.type)!;
  const a = change({ ...before, layers: before.layers.map(l => l === field ? { ...field, material: other.id } : l) });
  assert.ok(a.tiles > 20); assert.ok(a.stays.length > 0 && a.stays.every(tiles)); assert.ok(a.stays.some(m => [...turns(m)].some(t => t > 0.5)), 'the last of it goes late');
});
test('where one tile changes its color only that one is covered, and nothing stays of a wall of another size', () => {
  const one = field as Extract<typeof field, { type: 'field' }>, blue = { ...before.materials.find(m => m.id === one.material)!, id: 'blue', color: '#335577' }, tile = buildScene(before, false).layouts.get(wall)!.layers.find(l => l.layer.id === one.id)!.pieces[20].tile;
  const a = change({ ...before, materials: [...before.materials, blue], layers: before.layers.map(l => l === field ? { ...one, swaps: [...one.swaps, { tile, material: blue.id }] } : l) });
  assert.equal(a.tiles, 1); const all = a.stays.flatMap(m => [...m.geometry.getAttribute('lands').array as Float32Array]); assert.ok(all.some(t => t >= 0)); assert.ok(all.filter(t => t < 0).length > all.length * 0.9);
  const b = change({ ...before, surfaces: before.surfaces.map(s => s.id === wall ? { ...s, outline: s.outline.map(([x, y]) => [x * 1.01, y] as [number, number]) } : s) }); assert.equal(b.stays.length, 0);
});
