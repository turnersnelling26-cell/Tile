// A whole wall composed from the tile that is laid there (core/compose.ts), and the sums it is asked with (core/formula.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, smoothLine, type Composition } from '../src/core/compose.ts';
import { FormulaError, readFormula } from '../src/core/formula.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { cover } from '../src/core/lay.ts';
import { inches } from '../src/core/units.ts';

const none = { names: { x: 3, y: 4, w: 10, h: 10, r: 0.5 }, shaped: { above: () => 7 } }, sum = (t: string) => readFormula(t, Object.keys(none.names), ['hill'], ['above'])(none);
test('formulas count as one expects, and nothing else can be called', () => {
  for (const [t, v] of [['1 + 2 * 3', 7], ['-2 ^ 2', -4], ['2 ^ 3 ^ 2', 512], ['(1 + 2) * 3', 9], ['dist(0, 0)', 5], ['x < 4 && y > 4 ? 1 : 2', 2], ['clamp(5)', 1], ['smooth(10, 0, 5)', 0.5], ['mod(-1, 4)', 3], ['above(hill) / 0', 0], ['1e-1 * 10', 1], ['!0 + .5', 1.5], ['min(3, 1, 2)', 1]] as const) assert.ok(Math.abs(sum(t) - v) < 1e-9, `${t}: ${sum(t)}`);
  for (const t of ['', '1 +', '(1', '1 2', 'process', 'constructor(1)', 'toString', 'sin()', 'above(lake)', 'x.y', '"a"', 'dist(1)']) assert.throws(() => sum(t), FormulaError, t);
  assert.throws(() => sum('('.repeat(100) + '1' + ')'.repeat(100)), /too many brackets/);
  for (let i = 0; i < 50; i++) { const v = readFormula(`cloud(${i} / 3, 2)`, [], [], [])({ names: {}, shaped: {} }); assert.ok(v >= 0 && v <= 1); }
});
test('a line runs through all of its points', () => { const p: [number, number][] = [[0, 0], [5, 9], [10, 0], [20, 4]], l = smoothLine(p); for (const q of p) assert.ok(l.some(x => Math.hypot(x[0] - q[0], x[1] - q[1]) < 1e-9)); });

/** A wall of small squares in white, with three more colors of the same tile in the job. */
function wall(): { job: Job; ids: string[] } {
  let job: Job = { ...startedJob('t', 'T', 'in'), surfaces: [newSurface('wall', 'Wall', 'wall', inches(60), inches(48))], layers: [] };
  const one = job.materials.find(m => m.id === 'sand-matte-12x12')!, all = ['#111111', '#555555', '#aaaaaa', '#ffffff'].map((color, i) => ({ ...one, id: `c${i}`, name: `C${i}`, color, size: [inches(4), inches(4)] as [number, number] })), odd = { ...one, id: 'odd', name: 'Odd' };
  job = { ...job, materials: [...job.materials, ...all, odd] };
  return { job: cover(job, job.surfaces[0], all[3], { pattern: 'grid', grout: job.materials.find(m => m.type === 'grout')!.id } as never).job, ids: all.map(m => m.id) };
}
const lay = (job: Job, more: Partial<Composition> & Pick<Composition, 'paint'>) => compose(job, { surfaces: ['wall'], unit: inches(1), ...more });
const at = (job: Job) => layoutSurface(job, 'wall').layers[0].pieces.map(p => ({ id: p.material.id, y: p.whole.reduce((n, q) => n + q[1], 0) / p.whole.length, x: p.whole.reduce((n, q) => n + q[0], 0) / p.whole.length }));

test('a shade runs from dark to light, the same each time, and is saved with the job', () => {
  const { job, ids } = wall(), paint = [{ tiles: ids, tone: 'y / h', spread: 0 }], a = lay(job, { paint }), b = lay(a.job, { paint }); assert.deepEqual(b.job, a.job, 'composed again it is the same');
  const rows = at(a.job).sort((p, q) => p.y - q.y); assert.equal(rows[0].id, 'c0'); assert.equal(rows.at(-1)!.id, 'c3'); for (let i = 1; i < rows.length; i++) assert.ok(rows[i].id >= rows[i - 1].id);
  assert.equal(a.tiles.reduce((n, t) => n + t.count, 0), new Set(layoutSurface(job, 'wall').layers[0].pieces.map(p => p.tile)).size); assert.deepEqual(readJob(writeJob(a.job)).layers, a.job.layers);
  assert.notDeepEqual(at(lay(job, { paint: [{ tiles: ids, tone: 'y / h', spread: 2 }] }).job), at(a.job));
});
test('shapes say where, a chance between 0 and 1 drifts, and a tile of another size is named', () => {
  const { job, ids: [dark, , , light] } = wall(), under = lay(job, { shapes: { hill: { line: [[0, 20], [60, 20]] } }, paint: [{ tiles: [light] }, { where: 'above(hill) < 0', tiles: [dark] }] });
  for (const p of at(under.job)) assert.equal(p.id, p.y < inches(20) ? dark : light);
  const disc = lay(job, { shapes: { sun: { area: [[20, 14], [40, 14], [40, 34], [20, 34]] } }, paint: [{ tiles: [light] }, { where: 'inside(sun)', tiles: [dark] }] }); assert.ok(at(disc.job).some(p => p.id === dark)); assert.ok(at(disc.job).filter(p => p.id === dark).every(p => Math.hypot(p.x - inches(30), p.y - inches(24)) < inches(17)));
  const half = at(lay(job, { paint: [{ tiles: [light] }, { where: '0.5', tiles: [dark] }] }).job), n = half.filter(p => p.id === dark).length / half.length; assert.ok(n > 0.35 && n < 0.65, `${n}`);
  assert.match(lay(job, { paint: [{ tiles: [light, 'odd'], tone: '1' }] }).said.join(), /Not used anywhere: Odd/);
  assert.throws(() => lay(job, { paint: [{ tiles: ['none'] }] }), /no tile “none”/); assert.throws(() => lay(job, { paint: [{ tiles: [light], tone: 'z' }] }), /there is no “z”/); assert.throws(() => compose({ ...job, layers: [] }, { surfaces: ['wall'], unit: 1, paint: [{ tiles: [light] }] }), /Lay it first/);
});
test('a picture runs on round the corner from wall to wall', () => {
  const { job, ids } = wall(), two: Job = { ...job, surfaces: [...job.surfaces, { ...job.surfaces[0], id: 'next', name: 'Next' }], layers: [...job.layers, { ...job.layers[0] as FieldLayer, id: 'n', surface: 'next' }] }, c = compose(two, { surfaces: ['wall', 'next'], unit: inches(1), paint: [{ tiles: ids, tone: 'x / w', spread: 0 }] });
  assert.ok(Math.abs(c.size[0] - inches(120)) < 0.01); const of = (id: string) => new Set(layoutSurface(c.job, id).layers[0].pieces.map(p => p.material.id)); assert.ok(of('wall').has('c0') && !of('wall').has('c3')); assert.ok(of('next').has('c3') && !of('next').has('c0'));
});
