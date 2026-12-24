import test from 'node:test';
import assert from 'node:assert/strict';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';
import { allStarts, isNarrow, suggestStarts } from '../src/core/checks.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const near = (a: number, b: number, tolerance: number) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** A job with field tile only. */
type FieldJob = Job & { layers: FieldLayer[] };
function grid(w: number, h: number, tile: [number, number], more: Partial<FieldLayer> = {}): FieldJob {
  const j = newJob('t', 'T', 'mm') as FieldJob, m = j.materials[0];
  m.size = tile; m.thickness = 8;
  j.rules = { ...j.rules, minPiece: 25, wastePercent: 10, minFall: 2 };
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

test('small hexagons move off the centre when centred rows end in slivers, and large tile stays centred', () => {
  // 1548 mm of 50 mm hexagons with 3 mm joints: one of two centred rows ends in slivers on both sides.
  const h = grid(1548, 1000, [50, 50], { pattern: { type: 'hexagon' }, joint: 3 }), centred = suggestStarts(h, h.layers[0])[0], [best] = allStarts(h, h.layers[0]);
  assert.ok(centred.slivers > 10 && best.slivers === 0, `${best.slivers} instead of ${centred.slivers}`);
  const wide = grid(1010, 500, [100, 100]); assert.deepEqual(allStarts(wide, wide.layers[0]), suggestStarts(wide, wide.layers[0]));
});

test('suggestions work for a turned pattern, hexagons and the sample', () => {
  const j = grid(1010, 500, [100, 100], { rotationDeg: 90 });
  // Turned a quarter turn, the tile still has to end up centred: its corner is right of the middle.
  assert.deepEqual(suggestStarts(j, j.layers[0])[0].origin.map(Math.round), [555, 200]);
  const h = grid(600, 400, [50, 50], { pattern: { type: 'hexagon' } });
  assert.equal(suggestStarts(h, h.layers[0]).length, 3);
  const b = backsplash();
  for (const l of b.layers as FieldLayer[]) assert.ok(suggestStarts(b, l)[0].narrow <= layoutSurface(b, l.surface).layers.find(x => x.layer === l)!.pieces.filter(p => isNarrow(p, b.rules.minPiece)).length);
});

/** `grid` with the tile and its grout sold a certain way. */
const priced = (pack: Partial<Material['pack']>, price: Material['price'], j = grid(1000, 700, [97, 97], { joint: 3 })) => {
  j.materials = j.materials.map(m => m.id === j.layers[0].material ? { ...m, pack: { ...m.pack, ...pack }, price } : m);
  return j;
};

test('boxes and cost match hand-worked numbers', () => {
  // The wall above: 70 tiles, 77 with waste.
  // 12 in a box: 77 / 12 = 6.4, so 7 boxes, 84 tiles. By the box 7 x 31.50 = 220.50; by the piece 84 x 2.75 = 231.
  const one = (j: Job) => jobTakeoff(j).items[0];
  let i = one(priced({ pieces: 12 }, { amount: 31.5, per: 'pack' }));
  assert.deepEqual([i.used, i.need, i.packs, i.cost], [70, 77, 7, 220.5]);
  assert.equal(one(priced({ pieces: 12 }, { amount: 2.75, per: 'piece' })).cost, 231);
  // Tile and joint are 100 x 100 mm, so 77 tiles are 0.77 m2. At 0.25 m2 a box that is 4 boxes, 1 m2, at 48 per m2.
  i = one(priced({ area: 250000 }, { amount: 48, per: 'm2' }));
  assert.deepEqual([i.packs, i.cost], [4, 48]);
  // 1 m2 is 10.7639 sq ft: at 5 per sq ft, 53.82.
  assert.equal(one(priced({ area: 250000 }, { amount: 5, per: 'sqft' })).cost, 53.82);
  // Sold loose: 0.77 m2 x 48 = 36.96, and 77 x 2.
  assert.equal(one(priced({}, { amount: 48, per: 'm2' })).cost, 36.96);
  assert.equal(one(priced({}, { amount: 2, per: 'piece' })).cost, 154);
});

test('the whole job is counted by material, and what is missing is said', () => {
  // The same wall twice: 140 tiles, 154 with waste. Counted per wall and per box, it would be 14 boxes, not 13.
  const j = priced({ pieces: 12 }, { amount: 10, per: 'pack' });
  j.surfaces.push({ ...j.surfaces[0], id: 's2', name: 'S2' });
  j.layers.push({ ...j.layers[0], id: 'l2', surface: 's2' });
  let t = jobTakeoff(j);
  assert.deepEqual(t.items.map(i => [i.used, i.packs, i.cost]).at(0), [140, 13, 130]);
  assert.deepEqual([t.total, t.unpriced], [130, 1]); // the grout has no price
  assert.equal(t.items[0].layers.length, 2);
  // Grout: 2 x 330.96 cm3 + 10% = 0.728 litres. From 0.5 litre bags, two, at 9 each.
  j.materials = j.materials.map(m => m.id === 'grout-white' ? { ...m, pack: { ...m.pack, litres: 0.5 }, price: { amount: 9, per: 'pack' } } : m);
  t = jobTakeoff(j);
  near(t.items[1].need, 0.728112, 1e-6);
  assert.deepEqual([t.items[1].packs, t.items[1].cost, t.total, t.unpriced], [2, 18, 148, 0]);
  // A price for a box says nothing until it is known what a box holds.
  t = jobTakeoff(priced({}, { amount: 10, per: 'pack' }));
  assert.equal(t.items[0].cost, null);
  assert.match(t.items[0].notes.join(), /what one box holds/);
  // A surface that cannot be laid out is named, not left out in silence.
  j.surfaces[1].outline = [[0, 0], [10, 10], [10, 0], [0, 10]];
  t = jobTakeoff(j);
  assert.deepEqual([t.failed, t.items[0].used], [['S2'], 70]);
});

test('a mosaic sheet is counted by what it covers, joints included', () => {
  // 50 mm hexagons with 2 mm joints: each takes 52 x 52 x 0.866 = 2341.7 mm2 of sheet, so a 0.09 m2 sheet is 38.4 of them.
  const j = priced({ kind: 'sheet', area: 90000 }, { amount: 12, per: 'pack' }, grid(900, 600, [50, 50], { pattern: { type: 'hexagon' }, joint: 2 }));
  j.materials[0].shape = 'hexagon';
  const [i] = jobTakeoff(j).items;
  assert.equal(i.packs, Math.ceil(i.need * 2341.7 / 90000));
  assert.ok(i.packs! * 90000 > 900 * 600, 'enough sheets to cover the wall');
});
