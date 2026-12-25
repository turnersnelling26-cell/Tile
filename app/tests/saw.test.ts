// Straight cuts sorted for the saw, against walls worked out by hand (mm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { angledCuts, sawCuts } from '../src/install/saw.ts';
import { speak } from '../src/install/spanish.ts';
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

test('herringbone on the diagonal is cut in batches: every angled piece stands in one line, with marks that make it', () => {
  const plain = make([300, 75], [[1500, 1100]]), job = readJob(JSON.stringify({ ...plain, layers: plain.layers.map(l => ({ ...l, pattern: { type: 'herringbone' }, rotationDeg: 45, origin: [40, 20] })) })), list = sheets(job).map(s => ({ cuts: s.cuts, miters: [] })), rows = angledCuts(list), cuts = list[0].cuts.cuts;
  assert.ok(rows.length > 5); let seen = 0;
  for (const r of rows) {
    assert.ok(Math.abs(r.angle - 45) < 0.1); const [a, b] = r.marks; if (r.way === 'across') assert.ok(Math.abs(Math.abs(a - b) - 75) < 0.9, 'at 45 degrees one side is longer by the width of the tile'); else assert.ok(Math.abs(a - b) < 0.9);
    // What the two marks leave of the tile is the piece on the drawing.
    const kept = r.way === 'across' ? 75 * (a + b) / 2 : r.way.startsWith('off') ? 300 * 75 - a * b / 2 : a * b / 2;
    for (const p of r.pieces) { const c = cuts.find(x => x.label === p.label)!; seen += p.count; assert.equal(p.count, c.pieces.length); assert.ok(Math.abs(c.pieces[0].area - kept) < 90, `${r.way} ${r.marks}: ${kept} is not ${c.pieces[0].area}`); }
  }
  // A corner that is cut off is named by the side it is on, the tile lying face up with its long side across: that corner is bare on the drawing of the cut, or, turned half round, the opposite one.
  for (const r of rows.filter(r => r.way.startsWith('off'))) for (const p of r.pieces) { const { shape } = cuts.find(x => x.label === p.label)!, has = (x: number, y: number) => shape.outer.some(q => Math.hypot(q[0] - x, q[1] - y) < 0.5), left = !has(0, 75) || !has(300, 0); assert.equal(r.way, left ? 'off-left' : 'off-right'); }
  assert.ok(rows.some(r => r.way === 'off-left' || r.way === 'off-right'));
  const one = cuts.filter(c => c.kind === 'angled').reduce((n, c) => n + c.pieces.length, 0); assert.ok(seen > 0.85 * one && seen <= one, `${seen} of ${one}`); // the rest, in the corners of the room, has two cuts
  const paper = packageHtml(job, 'today'); assert.match(paper, /Cuts at an angle/); assert.match(paper, /45°/); assert.doesNotMatch(packageHtml(make([300, 300], [[500, 300]]), 'today'), /data-angled/);
  const es = speak(paper, job, 'es'); assert.match(es.html, /Cortes en ángulo/); assert.match(es.html, / arriba, .* abajo/); assert.deepEqual(es.left.filter(x => /angle|along|mark|corner|guide|keep/i.test(x)), []);
});

test('a wall out of square gives lengthwise and slanted cuts with a longer and a shorter side', () => {
  // 600 x 300 tile, one row, on a wall that is 800 wide at the bottom and 830 at the top: 800 - 603 = 197 below; at 300 up it is 227.
  const plain = make([600, 300], [[800, 300]]), job = readJob(JSON.stringify({ ...plain, surfaces: plain.surfaces.map(s => ({ ...s, outline: [[0, 0], [800, 0], [830, 300], [0, 300]] })) })), rows = angledCuts(sheets(job).map(s => ({ cuts: s.cuts, miters: [] })));
  assert.equal(rows.length, 1); const [r] = rows; assert.equal(r.way, 'across'); assert.ok(Math.abs(r.marks[0] - 227) < 0.1 && Math.abs(r.marks[1] - 197) < 0.1, String(r.marks)); assert.ok(Math.abs(r.angle - 5.71) < 0.01);
});
