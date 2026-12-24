import test from 'node:test';
import assert from 'node:assert/strict';
import type { Job, Layer } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';
import { isNarrow, suggestStarts } from '../src/core/checks.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { takeoff } from '../src/core/takeoff.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const near = (a: number, b: number, tolerance: number) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
function grid(w: number, h: number, tile: [number, number], more: Partial<Layer> = {}): Job {
  const j = newJob('t', 'T', 'mm'), m = j.materials[0];
  m.size = tile; m.thickness = 8;
  j.rules = { minPiece: 25, wastePercent: 10 };
  j.surfaces = [newSurface('s', 'S', 'wall', w, h)];
  j.layers = [{ ...newField('l', 'L', 's'), pattern: { type: 'grid' }, joint: 0, edgeJoint: 0, ...more }];
  return j;
}
const narrow = (j: Job) => layoutSurface(j, 's').layers[0].pieces.filter(p => isNarrow(p, j.rules.minPiece)).length;

test('tile and grout match a hand-worked wall', () => {
  // 1000 x 700, 97 mm tiles, 3 mm joints: 10 x 7 = 70 tiles; 70 + 10% = 77.
  // Joints: 1000 x 700 - 70 x 97 x 97 = 41370 mm2, 8 mm deep = 330.96 cm3.
  const [t] = takeoff(grid(1000, 700, [97, 97], { joint: 3 }), 's');
  assert.equal(t.tiles, 70);
  assert.equal(t.order, 77);
  near(t.jointArea, 41370, 0.01);
  near(t.groutCm3, 330.96, 0.001);
});

test('every cut tile is bought whole, and the edge gap is not grout', () => {
  // 1050 x 500 with 100 mm tiles: 10 whole and one 50 mm cut in each of 5 rows.
  assert.equal(takeoff(grid(1050, 500, [100, 100]), 's')[0].tiles, 55);
  // A 5 mm gap all round leaves 490 x 490, which tiles with no joints cover completely.
  near(takeoff(grid(500, 500, [98, 98], { edgeJoint: 5, origin: [5, 5] }), 's')[0].groutCm3, 0, 0.01);
});

test('the joint around an inset layer is counted once, in the field', () => {
  // The inset is one 200 x 200 tile in a 600 x 600 field of 200 mm tiles laid tight, so the field is cut back 2 mm around it.
  const j = grid(600, 600, [200, 200], { joint: 2, origin: [0, 0] });
  j.layers.push({ ...j.layers[0], id: 'inset', region: rect(202, 202, 200, 200), origin: [202, 202] });
  const [field, inset] = takeoff(j, 's');
  // Field tiles start every 202 mm: columns of 200, 200 and 196. Nine tiles less the middle one, which the inset replaces.
  near(field.tileArea, 596 * 596 - 200 * 200, 0.01);
  assert.equal(field.tiles, 8);
  near(field.jointArea, 600 * 600 - 596 * 596, 0.01);
  assert.equal(inset.tiles, 1);
  near(inset.jointArea, 0, 0.01);
});

test('narrow pieces are found, including the leg beside an opening', () => {
  assert.equal(narrow(grid(1010, 500, [100, 100])), 5, 'a 10 mm strip in each row');
  assert.equal(narrow(grid(1030, 500, [100, 100])), 0, '30 mm strips are wide enough');
  const j = grid(500, 500, [100, 100]);
  j.surfaces[0].openings = [newOpening('o', 'O', 'outlet', 210, 210, 70, 60)];
  // The opening sits inside one tile, leaving a 10 mm leg on its left and bottom.
  assert.equal(narrow(j), 1);
  assert.equal(narrow({ ...j, rules: { ...j.rules, minPiece: 9 } }), 0);
});

test('the suggested start gets rid of the slivers', () => {
  // 1010 wide, 100 mm tiles: centring a tile leaves (1010 - 100) / 2 = 455, so 55 mm at each end. Centring a joint leaves 5 mm.
  const j = grid(1010, 500, [100, 100]), starts = suggestStarts(j, j.layers[0]);
  assert.equal(starts.length, 5);
  assert.deepEqual(starts[0].origin, [455, 200]);
  assert.equal(starts[0].narrow, 0);
  assert.equal(starts[0].cuts, 10);
  near(starts[0].smallest, 55 * 100, 0.01);
  assert.ok(starts.at(-1)!.narrow > 0);
});

test('suggestions work for a turned pattern, hexagons and the sample', () => {
  const j = grid(1010, 500, [100, 100], { rotationDeg: 90 });
  // Turned a quarter turn, the tile still has to end up centred: its corner is right of the middle.
  assert.deepEqual(suggestStarts(j, j.layers[0])[0].origin.map(Math.round), [555, 200]);
  const h = grid(600, 400, [50, 50], { pattern: { type: 'hexagon' } });
  assert.equal(suggestStarts(h, h.layers[0]).length, 3);
  const b = backsplash();
  for (const l of b.layers) assert.ok(suggestStarts(b, l)[0].narrow <= layoutSurface(b, l.surface).layers.find(x => x.layer === l)!.pieces.filter(p => isNarrow(p, b.rules.minPiece)).length);
});
