// A straight strip of tile or of a repeating drawing across a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRow } from '../src/core/border.ts';
import { readBorders, type BorderDesign } from '../src/core/borderDesign.ts';
import { describeChanges } from '../src/core/changes.ts';
import { area, bounds, intersect, poly, rect, type Point, type Ring } from '../src/core/geometry.ts';
import { readJob, writeJob, type BorderLayer, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { newBorder, newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { packageHtml } from '../src/install/package.ts';
import { cutPlan } from '../src/make/nest.ts';
import { buildScene } from '../src/view/scene.ts';
import { addStrips } from './upgrade.ts';
import { app, save, shot, stored, type } from './browser.ts';

const near = (a: number, b: number, tolerance = 0.01, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const IN = 25.4, vine = readBorders(readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8')).find(d => d.id === 'flower-vine')!;
type Wall = Job & { layers: [FieldLayer, BorderLayer] };
/** A wall, 100 x 100 in unless told otherwise, of 12 in tile with 1/8 in joints, with a strip on it. */
function wall(of: BorderDesign | null, strip: BorderLayer['strip'], outline: Ring = rect(0, 0, 100 * IN, 100 * IN)): Wall {
  const job = newJob('t', 'T', 'in');
  job.surfaces = [{ ...newSurface('s', 'Wall', 'wall', 1, 1), outline }];
  const { layer, materials } = newBorder('b', 'Strip', 's', of ?? job.materials[0], job.materials, 'grout-grey');
  job.materials.push(...materials);
  job.layers = [{ ...newField('f', 'Field', 's', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' }, joint: IN / 8 }, { ...layer, strip }];
  return job as Wall;
}
const laid = (job: Job) => layoutSurface(job, 's').layers;
const boxOf = (p: Piece) => { const b = bounds([p.shape.outer]); return [b.x0, b.y0, b.x1, b.y1].map(v => v / IN); };

test('a strip of tile across a wall has the sizes worked out by hand', () => {
  // 3 x 6 in tile with 1/8 in joints, 30 in up a 100 in wall, 1/8 in clear of both ends: 99 3/4 in. Centred on a joint, 16 tiles and
  // 15 joints take 97 7/8 and leave 15/16 in at each end, less a joint: 13/16. Centred on a tile, 15 tiles and 14 joints take 91 3/4 and
  // leave 4 in, less a joint: 3 7/8. The longer ends win.
  const [field, strip] = laid(wall(null, { upright: false, at: 30 * IN, span: null })), boxes = strip.pieces.map(boxOf).sort((a, b) => a[0] - b[0]);
  assert.equal(boxes.length, 17);
  boxes.forEach(([x0, y0, x1, y1], i) => { near(x1 - x0, i === 0 || i === 16 ? 3.875 : 6); near(y0, 30); near(y1, 33); });
  near(boxes[0][0], 0.125); near(boxes[16][2], 99.875);
  // The field stops one joint above and below it.
  assert.equal(area(intersect(field.pieces.map(p => p.shape), [poly(rect(0, 29.88 * IN, 100 * IN, 3.24 * IN))])), 0);
  assert.ok(field.pieces.map(boxOf).some(b => Math.abs(b[3] - 29.875) < 0.001) && field.pieces.map(boxOf).some(b => Math.abs(b[1] - 33.125) < 0.001));
});

test('an upright strip is the same strip turned, and one of its own length keeps to it', () => {
  for (const made of [null, vine]) {
    const [, level] = laid(wall(made, { upright: false, at: 30 * IN, span: null })), [, up] = laid(wall(made, { upright: true, at: 30 * IN, span: null }));
    assert.equal(up.pieces.length, level.pieces.length);
    near(up.pieces.reduce((s, p) => s + p.area, 0), level.pieces.reduce((s, p) => s + p.area, 0), 1);
    const b = bounds(up.pieces.map(p => p.shape.outer)), a = bounds(level.pieces.map(p => p.shape.outer));
    // Turned a quarter to the left: up the wall is along the strip, and its left edge is where it was asked for.
    near(b.y0, a.x0); near(b.y1, a.x1); near(b.x0, a.y0, 0.05); near(b.x1, a.y1, 0.05);
  }
  const [, part] = laid(wall(null, { upright: false, at: 30 * IN, span: [20 * IN, 50 * IN] })), b = bounds(part.pieces.map(p => p.shape.outer));
  near(b.x0, 20 * IN); near(b.x1, 50 * IN);
});

test('a drawn strip holds whole repeats from edge to edge, and goes round an opening', () => {
  const job = wall(vine, { upright: false, at: 40 * IN, span: null }), [field, strip] = laid(job), [side] = strip.plan!.sides;
  // The vine repeats every 12 in: 99 3/4 in take 8, each a little longer than drawn.
  assert.equal(side.repeats, 8); near(side.stretch, 99.75 / 8 / 12, 1e-6);
  const count = (r: number) => strip.pieces.filter(p => p.tile.startsWith(`side 1 repeat ${r} `)).length;
  for (let r = 1; r <= 8; r++) assert.equal(count(r), count(1));
  assert.equal(area(intersect(field.pieces.map(p => p.shape), strip.pieces.map(p => p.shape))), 0);
  assert.ok(strip.pieces.every(p => !p.weak && !p.thin));
  assert.ok(cutPlan(job).maps[0].pieces.some(p => p.label === 'A-1.8.1'));
  assert.deepEqual(buildScene(job).failed, []);
  job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 50 * IN, 38 * IN, 3 * IN, 10 * IN)];
  const cut = laid(job)[1].pieces;
  assert.ok(area(intersect(cut.map(p => p.shape), [poly(job.surfaces[0].openings[0].outline)])) < 0.01 && cut.some(p => p.cut));
});

test('from edge to edge is as far as the wall goes at that height', () => {
  const L: Ring = ([[0, 0], [100, 0], [100, 60], [70, 60], [70, 90], [0, 90]] as Point[]).map(([x, y]) => [x * IN, y * IN]);
  const reach = (at: number, upright = false) => { const b = bounds(laid(wall(null, { upright, at: at * IN, span: null }, L))[1].pieces.map(p => p.shape.outer)); return (upright ? [b.y0, b.y1] : [b.x0, b.x1]).map(v => +(v / IN).toFixed(3)); };
  assert.deepEqual([reach(30), reach(70), reach(20, true), reach(80, true)], [[0.125, 99.875], [0.125, 69.875], [0.125, 89.875], [0.125, 59.875]]);
  assert.throws(() => laid(wall(null, { upright: false, at: 200 * IN, span: null })), /outside the surface/);
});

test('a strip set on a joint of the field leaves the row below it whole', () => {
  for (const made of [null, vine]) {
    const job = wall(made, { upright: false, at: 30 * IN, span: null }), [field, strip] = job.layers, tile = job.materials.find(m => m.id === field.material)!;
    // Rows of 12 in and a 1/8 in joint start at 0: the second joint ends at 24 1/4, the third at 36 3/8. 30 is nearer to 24 1/4.
    strip.strip!.at = onRow(strip, field, tile)!;
    const [f, s] = laid(job), low = Math.min(...s.pieces.map(p => boxOf(p)[1]));
    near(low, 24.25, 0.002);
    const below = f.pieces.map(boxOf).filter(b => b[3] < low);
    assert.ok(below.length > 10 && below.filter(b => b[1] > 12).every(b => Math.abs(b[3] - b[1] - 12) < 0.001));
    assert.ok(f.pieces.map(boxOf).every(b => b[3] < low - 0.12 || b[1] > low));
    assert.equal(onRow(strip, { ...field, rotationDeg: 45 }, tile), null);
    assert.equal(onRow(strip, { ...field, pattern: { type: 'herringbone' } } as FieldLayer, tile), null);
    assert.equal(onRow({ ...strip, strip: { ...strip.strip!, upright: true } }, { ...field, pattern: { type: 'running-bond', offset: 0.5 } }, tile), null);
  }
});

test('a strip is saved, told in the history and in the job package, and older jobs have none', () => {
  const job = wall(null, { upright: false, at: 30 * IN, span: null }), other = wall(null, { upright: true, at: 40 * IN, span: [0, 50 * IN] });
  assert.deepEqual(readJob(writeJob(other)), other);
  assert.throws(() => writeJob(wall(null, { upright: true, at: 0, span: [50, 20] })), /strip.span/);
  assert.match(describeChanges(job, other).join(), /straight strip level, 30 in up, from edge to edge → upright, 40 in from the left, 0 in to 50 in/);
  const html = packageHtml(job, 'today');
  assert.match(html, /Strip: a straight level strip 3 in wide/);
  assert.match(html, /<td>Strip<\/td><td class="n">1\/8<\/td><td class="n">30<\/td><td class="n">99 3\/4 × 3<\/td>/);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v8.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 8); assert.equal(old.layers[1].type, 'border'); assert.equal(old.approvals.length, 1);
  assert.deepEqual(readJob(JSON.stringify(old)), addStrips(old));
});

test('a strip is laid in the real app', async () => {
  const job = wall(null, null); (job as Job).layers.pop();
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Add border' }).click();
  await page.getByLabel('Border made of').selectOption({ label: 'flower-vine' });
  await page.getByRole('button', { name: 'Place it' }).click();
  await page.getByLabel('Follows').selectOption('strip');
  await page.getByText('Repeats', { exact: true }).click();
  await page.getByText(/^8 repeats of/).waitFor();
  await page.getByRole('button', { name: /^Set it on a joint of Field/ }).click();
  await shot(page, 'strip');
  await page.getByLabel('Strip runs').selectOption('up');
  await type(page, 'Left edge, from left', '20');
  await page.getByLabel('Strip reaches').selectOption('part');
  await type(page, 'Strip starts at', '10');
  await type(page, 'Strip length', '48');
  await page.getByText(/^4 repeats of/).waitFor();
  await shot(page, 'strip-up');
  await save(page);
  const strip = (readJob(await stored(page)).layers[1] as BorderLayer).strip!;
  assert.ok(strip.upright); near(strip.at, 20 * IN); near(strip.span![0], 10 * IN); near(strip.span![1], 58 * IN);
});
