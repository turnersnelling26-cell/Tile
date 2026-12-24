// Straight cuts sorted for the saw, against walls worked out by hand (mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { sawCuts } from '../src/install/saw.ts';
import { shower } from '../samples/walk-in-shower.ts';

const make = (size: [number, number], walls: [number, number][], hole = false) => {
  const job = newJob('t', 'T', 'mm'), tile = { ...newMaterial('tile'), id: 'tile', name: 'White', shape: 'rectangle' as const, size, thickness: 8 }, grout = { ...newMaterial('grout'), id: 'grout' };
  const surfaces = walls.map(([w, h], i) => ({ ...newSurface(`w${i}`, `Wall ${i + 1}`, 'wall', w, h), openings: hole ? [{ id: 'o', name: 'Outlet', type: 'outlet' as const, outline: rect(100, 100, 50, 50) }] : [] }));
  return readJob(JSON.stringify({ ...job, materials: [tile, grout], surfaces, layers: surfaces.map(s => ({ ...newField(`${s.id}-tile`, 'Tile', s.id, 'tile', 'grout'), pattern: { type: 'grid' }, joint: 3, edgeJoint: 0, origin: [0, 0] })) }));
};
const saw = (job: ReturnType<typeof make>) => sawCuts(sheets(job).map(s => ({ cuts: s.cuts, miters: [] }))).map(c => [c.way, +c.size.toFixed(1), c.count, c.pieces.map(p => `${p.label}x${p.count}${p.twice ? '+' : ''}`).sort().join(' ')]);

test('one line for every size, over all walls, and a corner piece stands in two', () => {
  // 600 x 300 tile. Wall 1, 1000 x 503: a whole tile and 1000 - 603 = 397 across; a whole row and 503 - 303 = 200 above.
  // Wall 2, 1000 x 300: one row, so one more piece of 397.
  const rows = saw(make([600, 300], [[1000, 503], [1000, 300]]));
  assert.deepEqual(rows.map(r => r.slice(0, 3)), [['length', 397, 3], ['width', 200, 2]]);
  assert.equal((rows[0][3] as string).split(' ').length, 3); assert.equal((rows[0][3] as string).match(/\+/g)!.length, 1); assert.match(rows[0][3] as string, /2-1x1/);
});

test('sizes a blade cannot tell apart share a line, others do not', () => {
  assert.deepEqual(saw(make([600, 300], [[1000, 300], [1000.7, 300], [1002, 300]])).map(r => r.slice(0, 3)), [['length', 399, 1], ['length', 397.4, 2]]);
});

test('square tile has one way to cut, and a tile with a hole in it is left to its sheet', () => {
  assert.deepEqual(saw(make([300, 300], [[500, 300]], true)).map(r => r.slice(0, 3)), [['length', 197, 1]]);
  assert.match(packageHtml(make([300, 300], [[500, 300]], true), 'today'), /One other piece needs a notch/);
  assert.doesNotMatch(packageHtml(make([300, 300], [[603, 300]]), 'today'), /data-saw/);
});

test('every straight cut of the shower is on the list, once for each way it is cut', () => {
  const job = shower(), all = sheets(job), rows = sawCuts(all.map(s => ({ cuts: s.cuts, miters: [] })));
  const straight = all.flatMap(s => s.cuts.cuts).filter(c => c.kind === 'straight' && !c.material.sheet && c.tile.length === 4);
  assert.ok(straight.length > 10); assert.deepEqual([...new Set(rows.flatMap(r => r.pieces.map(p => p.label)))].sort(), straight.map(c => c.label).sort());
  for (const r of rows) for (const p of r.pieces) { const c = straight.find(x => x.label === p.label)!; assert.ok(Math.abs(c.size[r.way === 'length' ? 0 : 1] - r.size) <= 0.41, `${p.label} ${c.size} ${r.size}`); assert.equal(p.count, c.pieces.length); }
  assert.match(packageHtml(job, 'today'), /At the saw/);
});
