import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatLength, inches, parseLength } from '../src/core/units.ts';
import { newId, readJob, writeJob, type Job } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { area, crossesItself } from '../src/core/geometry.ts';
import { outOfSquare, surfaceProblems, tileable, toRoom } from '../src/core/surface.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const SQIN = 25.4 ** 2;

test('lengths are read the way installers write them', () => {
  const cases: [string, 'in' | 'mm', number | null][] = [
    ['12', 'in', 304.8], ['12 3/8', 'in', 314.325], ['12-3/8', 'in', 314.325], ['12 3/8"', 'mm', 314.325], ['3/8', 'in', 9.525],
    [`5' 6 1/2"`, 'in', 1689.1], [`5'6`, 'in', 1676.4], ['5 ft', 'mm', 1524], ['120', 'mm', 120], ['120mm', 'in', 120], ['1.2 m', 'in', 1200],
    ['12.', 'mm', 12], ['.5', 'in', 12.7], ['-2', 'in', -50.8], ['1/64', 'in', 0.396875],
    ['', 'in', null], ['abc', 'in', null], ['3 4', 'in', null], ['1/0', 'in', null], ['3 in 2 ft', 'in', null], ['5 x', 'in', null],
  ];
  for (const [text, units, mm] of cases) assert.equal(parseLength(text, units), mm, `${text} (${units})`);
});

test('formatted inches read back to the same length, and rounding is shown', () => {
  for (let n = -100; n <= 4000; n += 7) {
    const mm = inches(n / 32);
    assert.equal(parseLength(formatLength(mm, 'in'), 'in'), mm, formatLength(mm, 'in'));
  }
  assert.equal(formatLength(314.325, 'in'), '12 3/8 in');
  assert.equal(formatLength(100, 'in'), '≈ 3 15/16 in');
  assert.equal(formatLength(100.25, 'mm'), '≈ 100.3 mm');
});

test('a saved job reopens identically', () => {
  const job = backsplash(), text = writeJob(job), again = readJob(text);
  assert.deepEqual(again, job);
  assert.equal(writeJob(again), text);
  assert.equal(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8'), text,
    'run: node samples/kitchen-backsplash.ts');
});

test('damaged or unknown data is refused with the place named, never dropped', () => {
  const broken = (change: (j: any) => void) => () => { const j = JSON.parse(writeJob(backsplash())); change(j); readJob(JSON.stringify(j)); };
  assert.throws(() => readJob('not json'), /not valid JSON/);
  assert.throws(broken(j => { j.surfaces[0].colour = 'red'; }), /surfaces\[0\]\.colour: is not a known field/);
  assert.throws(broken(j => { delete j.units; }), /units: is missing/);
  assert.throws(broken(j => { j.surfaces[0].outline[1][0] = null; }), /surfaces\[0\]\.outline\[1\]\[0\]: must be a number/);
  assert.throws(broken(j => { j.schemaVersion = 99; }), /newer version/);
  assert.throws(broken(j => { j.layers[0].surface = 'gone'; }), /no surface "gone"/);
  assert.throws(broken(j => { j.layers[0].grout = 'white-gloss-3x6'; }), /is not a grout/);
  assert.throws(broken(j => { j.surfaces[1].id = 'range-wall'; }), /used twice/);
  assert.throws(broken(j => { j.id = '../escape'; }), /id/);
  assert.throws(broken(j => { j.layers[0].pattern = { type: 'hexagon' }; }), /does not fit/);
});

test('ids are made from names and never repeat', () => {
  assert.equal(newId('Smith Kitchen!', []), 'smith-kitchen');
  assert.equal(newId('Smith Kitchen', ['smith-kitchen', 'smith-kitchen-2']), 'smith-kitchen-3');
  assert.equal(newId('***', []), 'item');
});

test('the backsplash with outlets has the area worked out by hand', () => {
  const [main, side] = backsplash().surfaces;
  // Left 42 x 18, middle 36 x 30, right 42 wide sloping from 18 1/8 to 18 1/4; two outlets.
  const byHand = 42 * 18 + 36 * 30 + 42 * (18.125 + 18.25) / 2 - 2.25 * 3.75 - 4.0625 * 3.75; // the boxes, not their plates
  near(area(tileable(main)) / SQIN, byHand, 0.001);
  near(area(tileable(side)) / SQIN, 48 * 18 - 30 * 12 - 2.25 * 3.75, 0.001);
  assert.deepEqual(surfaceProblems(main), []);
  assert.deepEqual(surfaceProblems(side), []);
});

test('surface mistakes are reported', () => {
  const s = newSurface('w', 'W', 'wall', 1000, 500);
  assert.equal(outOfSquare(s), 0);
  const cut = (x: number, y: number) => ({ id: `o${x}`, name: `Outlet ${x}`, type: 'outlet' as const, outline: [[x, y], [x + 70, y], [x + 70, y + 110], [x, y + 110]] as [number, number][] });
  s.openings = [cut(960, 100)];
  assert.match(surfaceProblems(s).join(), /runs past the edge/);
  s.openings = [cut(2000, 100)];
  assert.match(surfaceProblems(s).join(), /not on the surface/);
  s.openings = [cut(100, 100), cut(150, 100)];
  assert.match(surfaceProblems(s).join(), /overlap/);
  assert.ok(crossesItself([[0, 0], [10, 10], [10, 0], [0, 10]]));
  assert.ok(crossesItself([[0, 0], [10, 0], [5, 0], [5, 5]]), 'folds back on itself');
  assert.ok(!crossesItself([[0, 0], [10, 0], [10, 10], [0, 10]]));
});

test('surfaces sit in the room: the two backsplash walls meet at the corner', () => {
  const [main, side] = backsplash().surfaces;
  const close = (a: number[], b: number[]) => a.forEach((n, i) => near(n, b[i], 1e-6));
  close(toRoom(main, [0, 0]), [0, 0, inches(36)]);
  close(toRoom(side, [inches(48), 0]), toRoom(main, [0, 0]));
  close(toRoom(side, [inches(48), inches(18)]), toRoom(main, [0, inches(18)]));
  // Both faces look into the room, which is on the -y side of the range wall and the +x side of the window wall.
  close(toRoom(main, [0, 0], 10), [0, -10, inches(36)]);
  close(toRoom(side, [inches(48), 0], 10), [10, 0, inches(36)]);
  const floor = newSurface('f', 'F', 'floor', 100, 100);
  close(toRoom(floor, [30, 40], 5), [30, 40, 5]);
});

test('a new job is valid and keeps metric or inch units', () => {
  for (const units of ['in', 'mm'] as const) {
    const job: Job = newJob('a', 'A', units);
    job.surfaces.push(newSurface('s', 'S', 'floor', 1000, 1000));
    job.layers.push(newField('l', 'L', 's'));
    assert.equal(readJob(writeJob(job)).units, units);
  }
});
