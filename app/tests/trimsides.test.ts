// Trim put on edges by where they are, one profile to an edge, and a drain that is not called a surface without tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setBehind } from '../server/tools.ts';
import { catalog } from '../server/catalog.ts';
import { bookNeeds } from '../src/core/issue.ts';
import type { Job, Material, Surface } from '../src/core/job.ts';
import { sidesOf, sideWhere } from '../src/core/sides.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { inches } from '../src/core/units.ts';

const strip = (id: string, name: string): Material => ({ ...newMaterial('strip'), id, name } as Material);
/** A wall 100 x 80 in the corner of which a piece 40 x 30 is missing, upper right: two tops and two right sides. */
const notched = (): Job => { const job = newJob('t', 'T', 'mm'), s = newSurface('w', 'Wall', 'wall', 1000, 800); s.outline = [[0, 0], [1000, 0], [1000, 500], [600, 500], [600, 800], [0, 800]]; return { ...job, surfaces: [s, newSurface('f', 'Floor', 'floor', 900, 900)], materials: [...job.materials, strip('jolly', 'JOLLY'), strip('quadec', 'QUADEC'), strip('band', 'KERDI-BAND')] }; };
const on = (job: Job, id = 'w'): Record<number, string[]> => { const s = job.surfaces.find(x => x.id === id) as Surface; return Object.fromEntries(s.edges.filter(e => e.strips.length).map(e => [e.side + 1, e.strips])); };
const trim = (job: Job, strip: string, sides: (number | 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back')[], more = {}) => setBehind(job, { corners: false, trim: { strip, shows: '3 mm', at: [{ surface: 'w', sides }], ...more } });

test('sides by where they are, on a wall with a notch and on a floor', () => {
  const job = notched(); assert.deepEqual(sidesOf(job.surfaces[0]).map(sideWhere), ['bottom', 'right', 'top', 'right', 'top', 'left']); assert.deepEqual(sidesOf(job.surfaces[1]).map(sideWhere), ['front', 'right', 'back', 'left']);
  assert.deepEqual(on(trim(job, 'jolly', ['top'])), { 3: ['jolly'], 5: ['jolly'] }); assert.deepEqual(on(trim(job, 'jolly', [5, 'left'])), { 5: ['jolly'], 6: ['jolly'] });
  const floor = (side: 'front' | 'bottom') => on(setBehind(job, { corners: false, trim: { strip: 'jolly', shows: 3, at: [{ surface: 'f', sides: [side] }] } }), 'f'); assert.deepEqual(floor('front'), { 1: ['jolly'] }); assert.deepEqual(floor('bottom'), { 1: ['jolly'] });
  assert.throws(() => trim(job, 'jolly', [7]), /w has no side 7\. Its sides are 1 \(bottom, 1000 mm\), 2 \(right, 500 mm\), 3 \(top, 400 mm\).*6 \(left, 800 mm\)/);
});
test('a new profile takes the place of the last one, but never of the band; “add” puts it beside', () => {
  const band = notched(); band.surfaces[0].edges = [{ ...trim(band, 'band', ['left']).surfaces[0].edges.find(e => e.side === 5)! }];
  const one = trim(band, 'jolly', ['left']); assert.deepEqual(on(one), { 6: ['band', 'jolly'] }); const two = trim(one, 'quadec', ['left']); assert.deepEqual(on(two), { 6: ['band', 'quadec'] });
  assert.deepEqual(on(trim(two, 'quadec', ['left'])), { 6: ['band', 'quadec'] }); assert.deepEqual(on(trim(two, 'jolly', ['left'], { add: true })), { 6: ['band', 'quadec', 'jolly'] });
});
test('a drain in the middle of four slopes needs no tile, and a floor beside it does', () => {
  const job = { ...newJob('t', 'T', 'in'), surfaces: buildShower({ ...newShower('in', 2), drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) } }).surfaces }, laid = { ...job, layers: job.surfaces.filter(s => !s.id.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Tile', s.id, 'sand-matte-12x12', job.materials.find(m => m.type === 'grout')!.id)) }, design = (j: Job) => bookNeeds(j, catalog()).find(n => n.step === 'Design')!;
  assert.ok(job.surfaces.some(s => s.id.endsWith('drain')), job.surfaces.map(s => s.id).join()); assert.equal(design(laid).state, 'done', design(laid).text);
  const less = { ...laid, layers: laid.layers.slice(1) }; assert.equal(design(less).state, 'open'); assert.doesNotMatch(design(less).text, /drain/i);
});
