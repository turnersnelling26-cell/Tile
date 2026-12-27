// Tile that starts again with whole rows above a strip, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alsoOn, courseProblems } from '../src/core/courses.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { newId, readJob, writeJob, type BorderLayer, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { canStartAgain, changeBorder, pastStrip, startAgain } from '../src/core/restart.ts';
import { newBorder, newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { app, save, shot, stored, type } from './browser.ts';

/** Two walls, 1000 x 2000 and 800 x 2000, that meet in a corner. Rows of 98 with joints of 2, and a strip 60 wide, 550 up. */
function room(): Job & { layers: [FieldLayer, BorderLayer] } {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  const back = newSurface('back', 'Back', 'wall', 1000, 2000), right = newSurface('right', 'Right', 'wall', 800, 2000);
  right.place = { ...right.place, x: 1000, turnDeg: -90 };
  job.surfaces = [back, right];
  const { layer } = newBorder('b', 'Band', 'back', job.materials[0], job.materials, 'grout-grey');
  job.layers = [{ ...newField('f', 'Rows', 'back', 't'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 2, origin: [0, 2] }, { ...layer, width: 60, joint: 2, edgeJoint: 2, strip: { upright: false, at: 550, span: null } }];
  return job as Job & { layers: [FieldLayer, BorderLayer] };
}
const rows = (job: Job, layer: string, surface = 'back') => [...new Set(layoutSurface(job, surface).layers.find(l => l.layer.id === layer)!.pieces.map(p => { const b = bounds([p.shape.outer]); return `${b.y0.toFixed(1)}-${b.y1.toFixed(1)}`; }))].sort((a, b) => parseFloat(a) - parseFloat(b));

test('the row above a strip becomes whole, and nothing else changes', () => {
  const job = room();
  // Rows start at 2, 102, ... so the strip from 550 to 610 cuts the row at 502 to 46 high, and leaves 612 to 700 of the one at 602.
  assert.deepEqual(rows(job, 'f').slice(5, 7), ['502.0-548.0', '612.0-700.0']);
  assert.ok(canStartAgain(job, job.layers[1]));
  const next = { ...job, layers: startAgain(job, job.layers[1]) }, [f, up, b] = next.layers as [FieldLayer, FieldLayer, BorderLayer];
  assert.deepEqual([f, b], job.layers); assert.deepEqual([up.id, up.name, up.origin], ['f-2', 'Rows, above Band', [0, 612]]);
  // Below as before. Above: 612 to 710, and so on, up to 1998: the last starts at 1912 and is 86 high.
  assert.deepEqual(rows(next, 'f'), rows(job, 'f').slice(0, 6)); assert.deepEqual(rows(next, 'f-2').slice(0, 2), ['612.0-710.0', '712.0-810.0']); assert.equal(rows(next, 'f-2').at(-1), '1912.0-1998.0');
  const { layers } = layoutSurface(next, 'back'), shapes = layers.map(l => l.pieces.map(p => p.shape));
  assert.ok(shapes.every((s, i) => shapes.every((t, k) => i === k || area(intersect(s, t)) === 0)));
  assert.equal(canStartAgain(next, b), false); assert.deepEqual(readJob(writeJob(next)), next);
});

test('it moves with the strip, and a wider strip pushes it up', () => {
  const job = room(), start = { ...job, layers: startAgain(job, job.layers[1]) }, strip = start.layers[2] as BorderLayer;
  const up = { ...start, layers: changeBorder(start, strip, { strip: { ...strip.strip!, at: 850 } }) };
  assert.deepEqual((up.layers[1] as FieldLayer).origin, [0, 912]); assert.deepEqual(rows(up, 'f-2')[0], '912.0-1010.0'); assert.equal(rows(up, 'f').at(-1), '802.0-848.0');
  assert.ok(pastStrip(up, up.layers[2] as BorderLayer)!.own);
  const wide = { ...up, layers: changeBorder(up, up.layers[2] as BorderLayer, { width: 100 }) };
  assert.equal(rows(wide, 'f-2')[0], '952.0-1050.0');
  // One moved beyond the wall, or made part of the way long, leaves the tile where it was.
  for (const patch of [{ at: 5000 }, { span: [0, 300] as [number, number] }]) assert.equal(changeBorder(up, up.layers[2] as BorderLayer, { strip: { ...strip.strip!, ...patch } })[1], up.layers[1]);
  assert.equal(pastStrip({ ...job, layers: [{ ...job.layers[0], pattern: { type: 'herringbone' } }, job.layers[1]] }, job.layers[1]), null);
});

test('to the right of an upright strip it starts with a whole column', () => {
  const job = room(); job.layers[1].strip = { upright: true, at: 450, span: null };
  const next = { ...job, layers: startAgain(job, job.layers[1]) }, x = layoutSurface(next, 'back').layers[1].pieces.map(p => bounds([p.shape.outer]));
  assert.equal((next.layers[1] as FieldLayer).name, 'Rows, right of Band'); assert.deepEqual((next.layers[1] as FieldLayer).origin, [512, 2]);
  assert.equal(Math.min(...x.map(b => b.x0)), 512); assert.ok(x.some(b => b.x0 === 512 && Math.abs(b.x1 - 710) < 1e-6));
});

test('strips at one height on all walls are done together, and the rows above them still meet', () => {
  const job: Job = room(), ids = (l: Job['layers'][number]) => alsoOn(job, l, [job.surfaces[1]], taken => newId(l.id, taken))[0];
  job.layers = [...job.layers, ...job.layers.map(ids)];
  const strip = job.layers[1] as BorderLayer, next = { ...job, layers: startAgain(job, strip) };
  assert.equal(next.layers.length, 6);
  for (const s of next.surfaces) assert.deepEqual(courseProblems(next, s), []);
  assert.deepEqual(next.layers.filter(l => l.type === 'field').map(l => (l as FieldLayer).origin[1]), [2, 612, 2, 612]);
  // On one wall only, the rows above no longer meet. The strip in between does not hide that.
  const one = { ...next, layers: next.layers.filter(l => l.id !== next.layers[4].id) };
  assert.match(courseProblems(one, one.surfaces[0]).join(), /^Rows, above Band: its rows do not meet those on Right\. They are 10 mm apart/);
});

test('the tile starts again above a strip in the real app', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(room()));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByText('Band', { exact: true }).first().click();
  const again = page.getByRole('button', { name: 'Start the tile again above it' });
  if (!await again.isVisible()) await page.getByText('Band', { exact: true }).first().click();
  await again.click();
  await page.getByText('Rows, above Band starts here with a whole row, and moves with the strip.').waitFor();
  await type(page, 'Lower edge, from bottom', '850');
  await shot(page, 'restart');
  await save(page);
  assert.deepEqual((readJob(await stored(page)).layers[1] as FieldLayer).origin, [0, 912]);
});
