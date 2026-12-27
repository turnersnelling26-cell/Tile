// The search for a line along which a figure ends without narrow pieces in the tile that is cut round it (core/driftTidy.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { narrowPieces } from '../src/core/checks.ts';
import { drift, type Drift } from '../src/core/drift.ts';
import { movedDrift, movedFormula, tidied, tidyWords } from '../src/core/driftTidy.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

type Figure = { size: [number, number]; shape: Material['shape']; pattern: Pattern['type']; turned?: number };
const CUBES: Figure = { shape: 'diamond', size: [3 * Math.sqrt(3), 3], pattern: 'cubes' }, HEX: Figure = { shape: 'hexagon', size: [3, 3], pattern: 'hexagon', turned: 90 };
function wall(w: number, h: number, f: Figure, second: [number, number], walls = ['wall']): Job {
  let job: Job = { ...startedJob('t', 'T', 'in'), surfaces: walls.map((id, i) => { const s = newSurface(id, id, 'wall', inches(w), inches(h)); return { ...s, place: { ...s.place, x: inches(w) * i } }; }), layers: [] };
  const one = job.materials.find(m => m.id === 'sand-matte-12x12')!, make = (id: string, size: [number, number], shape: Material['shape']): Material => ({ ...one, id, name: id, size: [inches(size[0]), inches(size[1])], shape });
  job = { ...job, materials: [...job.materials, make('figure', f.size, f.shape), make('second', second, 'rectangle')] };
  for (const s of job.surfaces) job = cover(job, s, job.materials.find(m => m.id === 'figure')!, { pattern: f.pattern, turned: f.turned ?? 0, grout: job.materials.find(m => m.type === 'grout')!.id }).job;
  return job;
}
const narrow = (job: Job) => job.surfaces.reduce((n, s) => n + narrowPieces(job, layoutSurface(job, s.id)).length, 0);
const ask = (more: Partial<Drift>): Drift => ({ surfaces: ['wall'], unit: inches(1), where: 'y < 12', into: { tile: 'second', pattern: 'running-bond' }, ...more });
const SWEEP: Partial<Drift> = { where: 'above(e) < 0', shapes: { e: { line: [[20, 26], [50, 12], [100, 10]] } } };

test('a formula and its shapes move together, and mean the same a step further', () => {
  assert.equal(movedFormula('y < 10 + x / 4', [2, -1]), '(y + 1) < 10 + (x - 2) / 4'); assert.equal(movedFormula('18 - dist(30, 20 + 1)', [2, -1]), '18 - dist(32, 20 + 1 - 1)');
  assert.equal(movedFormula('max(above(x1) < 0, exp(-x))', [2, 0]), 'max(above(x1) < 0, exp(-(x - 2)))'); assert.equal(movedFormula('dist(max(3, x), 4)', [1, 0]), 'dist(max(3, (x - 1)) + 1, 4)', 'also inside the brackets of dist');
  const d = ask(SWEEP); assert.equal(movedDrift(d, [0, 0]), d); assert.deepEqual(movedDrift(d, [inches(1), inches(-0.5)]).shapes, { e: { line: [[21, 25.5], [51, 11.5], [101, 9.5]] } }); assert.equal(movedDrift(d, [inches(1), 0]).where, d.where);
});
test('cubes into upright tile: fewer narrow pieces, as check_job counts them, with a small move that is told, and the same again', () => {
  const job = wall(100, 24, CUBES, [8, 2]), d = ask({ ...SWEEP, into: { tile: 'second', pattern: 'running-bond', turned: 90 } }), plain = drift(job, d), t = tidied(job, d);
  assert.ok(narrow(plain.job) >= 3, `${narrow(plain.job)}`); assert.equal(t.before.narrow, narrow(plain.job)); assert.equal(t.left.length - t.tips, narrow(t.job)); assert.ok(narrow(t.job) <= 1, `${narrow(t.job)} left`);
  assert.ok(Math.hypot(...t.shift) <= t.within + 0.01); assert.ok(t.within > inches(3) && t.within < inches(6)); assert.deepEqual(readJob(writeJob(t.job)), t.job);
  assert.equal(JSON.stringify(tidied(job, d).job), JSON.stringify(t.job), 'nothing is left to chance'); const words = tidyWords(t, 'in').join('\n'); assert.match(words, new RegExp(`Tidy: ${t.before.narrow} narrow pieces`)); if (t.left.length) assert.match(words, /None of the places tried is clean\. Left: 1 /);
  const again = drift(t.job, { ...t.asked, into: undefined }); assert.equal(narrow(again.job), narrow(t.job), 'the same once more does not undo it'); assert.deepEqual(again.job.layers, t.job.layers);
  const small = tidied(job, d, inches(0.5)); assert.ok(Math.hypot(...small.shift) <= inches(0.5) + 0.01); assert.ok(narrow(small.job) <= narrow(plain.job), 'never worse');
});
test('what stands round a middle, a niche or a place of its own stays there, and that is said', () => {
  const job = wall(60, 60, HEX, [6, 3]), glow = tidied(job, ask({ where: '18 - dist(30, 30)' })); assert.deepEqual(glow.shift, [0, 0]); assert.ok(glow.held.across && glow.held.up); assert.ok(narrow(glow.job) < glow.before.narrow, 'the second tile still finds a better start'); assert.match(tidyWords(glow, 'in').join('\n'), /The line stays where it was asked for; only the start of the second tile and single tiles at the seam changed/); assert.match(tidyWords(glow, 'in').join('\n'), /So that the figure keeps its place, the line was not tried side to side/);
  const hill = tidied(job, ask({ where: 'above(e) < 0', shapes: { e: { line: [[0, 10], [30, 26], [60, 10]] } } })); assert.equal(hill.shift[0], 0); assert.match(hill.held.across ?? '', /both sides of the middle of wall/); assert.equal(hill.held.up, null);
  const s = job.surfaces[0], niche: Job = { ...job, surfaces: [{ ...s, openings: [{ id: 'niche', name: 'Niche', type: 'niche', outline: rect(inches(16), inches(30), inches(12), inches(12)) }] }] };
  const round = tidied(niche, ask({ where: 'max(9 - max(x - 22, 22 - x), y < 6)' })); assert.equal(round.shift[0], 0); assert.match(round.held.across ?? '', /both sides of Niche/);
  assert.match(tidied(job, ask({ where: 'col < 5' })).held.up ?? 'none', /“col” and “row”/);
});
test('one line runs on over two walls, and moves on both alike', () => {
  const job = wall(40, 30, HEX, [6, 3], ['wall', 'next']), t = tidied(job, ask({ surfaces: ['wall', 'next'], where: 'y < 8 + x / 6' })); assert.ok(narrow(t.job) <= t.before.narrow); assert.equal(t.layers.length, 2);
  const kept = t.job.layers.flatMap(l => l.type === 'field' && l.kept ? [l.kept.where] : []); assert.equal(kept.length, 2); assert.equal(kept[0], kept[1]); assert.equal(kept[0], t.asked.where);
});
test('without a second tile there is nothing to look for, and a clean line is left alone', () => {
  const job = wall(60, 40, HEX, [6, 3]), free = tidied(job, ask({ into: undefined })); assert.deepEqual(free.shift, [0, 0]); assert.match(tidyWords(free, 'in')[0], /no second tile is cut/); assert.deepEqual(free.job, drift(job, ask({ into: undefined })).job);
});
