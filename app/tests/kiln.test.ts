// The user's kiln: loads worked out by hand for one with corners and a round one, cones against Orton's chart, and nothing assumed where a number is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coneCelsius, coneRange, CONES, firingCost, firingOrder, KILN_CARE, kilnDays, loadLine, loadPlan, newKiln, onCircle, onRect, reaches, type Kiln } from '../src/core/kiln.ts';

const square: Kiln = { ...newKiln('Front loader'), shape: 'rect', width: 460, depth: 460, height: 500, shelf: { width: 400, depth: 400, diameter: null, thick: 16 }, post: 60, shelves: 8, cone: '6' };
const drum: Kiln = { ...newKiln('Top loader'), shape: 'round', diameter: 600, height: 460, shelf: { width: null, depth: null, diameter: 540, thick: 20 }, post: 125, shelves: 3, cone: '10' };

test('Cones are those of the Orton chart, and get hotter one by one', () => {
  assert.equal(CONES.length, 34); // 022 to 01, 1 to 10, and the two half cones
  for (let i = 1; i < CONES.length; i++) assert.ok(CONES[i][1] > CONES[i - 1][1], CONES[i][0]);
  // The same chart in °F at 108 °F an hour, on theceramicshop.com: 022 is 1087, 018 1319, 06 1828, 04 1945, 6 2232, 10 2345.
  for (const [cone, f] of [['022', 1087], ['018', 1319], ['06', 1828], ['04', 1945], ['6', 2232], ['10', 2345]] as const) assert.ok(Math.abs(coneCelsius(cone)! - (f - 32) / 1.8) < 1, cone);
  assert.equal(coneCelsius('cone 06'), 998); assert.equal(coneCelsius('^6'), 1222); assert.equal(coneCelsius('05 1/2'), 1015); assert.equal(coneCelsius('14'), null); assert.equal(coneCelsius('hot'), null);
  assert.deepEqual(coneRange('05 to 10'), [1031, 1285]); assert.deepEqual(coneRange('019-018'), [678, 715]); assert.deepEqual(coneRange('06/05'), [998, 1031]); assert.equal(coneRange('06 to warm'), null);
  assert.equal(reaches(square, '06'), true); assert.equal(reaches(square, '10'), false); assert.equal(reaches(newKiln(), '06'), null);
});

test('A kiln with corners: worked out by hand', () => {
  // Three tiles of 125 and two gaps of 5 are 385 of 400, so 3 x 3 on a shelf. A layer is 16 + 60 = 76, over the 25.4 post on the floor: 474.6 / 76 leaves 6 of the 8 shelves. 100 tiles and a tenth are 110: 13 shelves, 3 loads.
  const p = loadPlan(square, [{ label: '5 x 5', width: 125, height: 125, count: 100 }], 0.1, { kind: 'flat' }, 5);
  assert.deepEqual([p.missing, p.problems, p.sizes, p.shelvesPerLoad, p.loads], [[], [], [{ label: '5 x 5', make: 110, perShelf: 9, shelves: 13 }], 6, 3]);
  assert.deepEqual(p.each.map(l => l.tiles), [54, 54, 2]); assert.ok(p.notes.some(n => n.startsWith('Only 6 of your 8 shelves')));
  assert.equal(loadLine(p), '110 tiles in 3 loads, 6 shelves at a time.');
  // Two sizes: each has its own shelves. 19 of the small ones are 3 shelves, 4 of 190 x 190 are one.
  const two = loadPlan(square, [{ label: 'a', width: 125, height: 125, count: 19 }, { label: 'b', width: 190, height: 190, count: 4 }], 0, { kind: 'flat' }, 5);
  assert.deepEqual([two.loads, two.each[0].shelves], [1, [{ label: 'a', tiles: 9 }, { label: 'a', tiles: 9 }, { label: 'a', tiles: 1 }, { label: 'b', tiles: 4 }]]);
});

test('What is left beside the rows takes tiles turned a quarter', () => {
  assert.equal(onRect(300, 200, 100, 200, 0), 3); assert.equal(onRect(400, 300, 150, 300, 0), 2); assert.equal(onRect(250, 200, 100, 150, 0), 3); // 1 upright of 100 x 150 and two lying in the 150 beside it, 100 high each
  assert.equal(onRect(210, 100, 100, 100, 10), 2); assert.equal(onRect(209, 100, 100, 100, 10), 1); assert.equal(onRect(90, 90, 100, 100, 0), 0);
});

test('A round kiln: worked out by hand', () => {
  // 6 in tile, 6 mm apart, on 540 mm: a row of three (469.2 wide) needs its far edge within 133.6 of the middle, one of two (310.8) within 220.8, one within 259. All three rows fit at once: 3 + 2 + 1.
  assert.equal(onCircle(540, 152.4, 152.4, 6), 6);
  assert.equal(onCircle(200, 100, 100, 0), 1); assert.equal(onCircle(283, 100, 100, 0), 4); assert.equal(onCircle(282, 100, 100, 0), 3); assert.equal(onCircle(141, 100, 100, 0), 0); assert.equal(onCircle(142, 100, 100, 0), 1); // two by two need 282.9 across; under that it is a row of two and one more
  // A layer is 20 + 125 = 145: 434.6 / 145 leaves 2 of the 3 shelves, so 12 tiles a load. 40 tiles are 7 shelves, 4 loads.
  const p = loadPlan(drum, [{ label: '6 x 6', width: 152.4, height: 152.4, count: 40 }], 0, { kind: 'flat' }, 6);
  assert.deepEqual([p.sizes[0].perShelf, p.shelvesPerLoad, p.loads, p.each.map(l => l.tiles)], [6, 2, 4, [12, 12, 12, 4]]);
});

test('Tile setters hold more, and want posts of their own height', () => {
  // Setters of 10 that stand 200 high: a layer is 216, 474.6 / 216 leaves 2 shelves. With a footprint of 190 there are 4 on a shelf, 40 tiles, 80 a load.
  const p = loadPlan(square, [{ label: 't', width: 150, height: 150, count: 100 }], 0, { kind: 'setters', tiles: 10, height: 200, footprint: [190, 190] }, 5);
  assert.deepEqual([p.sizes[0].perShelf, p.shelvesPerLoad, p.loads], [40, 2, 2]); assert.ok(p.notes.some(n => n.includes('posts of at least 200 mm')));
  assert.ok(loadPlan(square, [{ label: 't', width: 150, height: 150, count: 1 }], 0, { kind: 'setters', tiles: 10, height: 200 }, 5).notes.some(n => n.includes('its own size is not filled in')));
});

test('What is not filled in is asked for, and nothing is assumed', () => {
  const one = [{ label: 't', width: 100, height: 100, count: 1 }], blank = loadPlan(newKiln(), one, 0, { kind: 'flat' }, 5);
  assert.deepEqual(blank.missing, ['whether the kiln is round or has corners', 'the height inside the kiln', 'how thick a shelf is', 'the shortest posts you have', 'how many shelves you have']); assert.deepEqual([blank.loads, blank.shelvesPerLoad, blank.each], [null, null, []]);
  assert.match(loadLine(blank), /^Still needed: whether the kiln/);
  assert.deepEqual(loadPlan({ ...drum, diameter: null, shelf: { ...drum.shelf, diameter: null } }, one, 0, { kind: 'flat' }, 5).missing, ['the diameter inside the kiln', 'the diameter of a shelf']);
  assert.deepEqual(loadPlan({ ...square, width: null, depth: null, shelf: { ...square.shelf, width: null, depth: null } }, one, 0, { kind: 'flat' }, 5).missing, ['the width inside the kiln', 'the depth inside the kiln', 'the width of a shelf', 'the depth of a shelf']);
  assert.deepEqual(loadPlan(square, one, 0, { kind: 'setters', tiles: null, height: null }, 5).missing, ['how many tiles one setter holds', 'how high a setter stands with its tiles in it']);
  assert.deepEqual(loadPlan(square, [], 0, { kind: 'flat' }, 5).missing, ['which tiles are to be fired, and how many']);
});

test('What cannot work is said', () => {
  const plan = (k: Kiln, w = 100, gap = 5) => loadPlan(k, [{ label: 'The tile', width: w, height: w, count: 1 }], 0, { kind: 'flat' }, gap);
  assert.deepEqual(plan(square, 500).problems, ['The tile does not fit on the shelf.']); assert.deepEqual(plan({ ...square, height: 90 }).problems, ['Not even one shelf with its tiles fits under the lid.']);
  assert.deepEqual(plan({ ...square, width: 300 }).problems, ['The shelf is larger than the inside of the kiln.']); assert.equal(plan({ ...square, shelves: 0 }).problems.length, 1); assert.equal(plan(square, 100, -1).problems.length, 1);
  assert.ok(plan({ ...square, width: 440 }).notes.some(n => n.includes('1 in Skutt advises'))); assert.equal(plan(square, 500).loads, null);
});

test('Firings go from hottest to coolest', () => {
  const gold = { what: 'Gold', cone: '019-018' }, glaze = { what: 'Glaze', cone: '06' }, decal = { what: 'Decal', cone: null, celsius: [800, 800] as const }, mystery = { what: 'Red', cone: null };
  const right = firingOrder([glaze, decal, gold]); assert.deepEqual([right.order.map(f => f.what), right.warnings], [['Glaze', 'Decal', 'Gold'], []]);
  const wrong = firingOrder([gold, mystery, glaze]); assert.deepEqual(wrong.order.map(f => f.what), ['Glaze', 'Gold', 'Red']); assert.equal(wrong.warnings.length, 2);
  assert.match(wrong.warnings[0], /^Glaze \(998 °C\) is fired after Gold \(715 °C\)/); assert.match(wrong.warnings[1], /^Red has no cone/);
});

test('Days and cost only from numbers the user typed', () => {
  assert.equal(kilnDays(4, 2, 9, 15), 8); assert.equal(kilnDays(4, 2, null, 15), null); assert.equal(kilnDays(4, 2, 9, null), null); assert.equal(kilnDays(null, 2, 9, 15), null);
  assert.equal(firingCost(4, 2, 7.5), 60); assert.equal(firingCost(4, 2, null), null); assert.equal(firingCost(null, 2, 7.5), null);
  for (const c of KILN_CARE) assert.match(c.source, /^https:\/\//);
});
