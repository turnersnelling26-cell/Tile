// The walk-in shower: the sample job, and one entered by hand in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, offset, subtract } from '../src/core/geometry.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { fallOf, tooLevel } from '../src/core/shower.ts';
import { surfaceProblems, tileable } from '../src/core/surface.ts';
import { takenByCorners } from '../src/core/sides.ts';
import { inches } from '../src/core/units.ts';
import { buildScene } from '../src/view/scene.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('the sample is laid out on every surface, drains, and is up to date', () => {
  const job = shower(), text = writeJob(job);
  assert.equal(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8'), text, 'run: node samples/walk-in-shower.ts');
  assert.deepEqual(readJob(text), job);
  for (const s of job.surfaces) {
    assert.deepEqual(surfaceProblems(s), [], s.name);
    assert.equal(tooLevel(job, s), null);
    // On a narrow niche sill, the tile that runs behind at its corners takes a good part.
    const { layers: [l], tiled } = layoutSurface(job, s.id), room = area(offset(subtract(tileable(s), takenByCorners(job, s)), -l.layer.edgeJoint));
    assert.ok(l.pieces.length > 0 && tiled > 0.8 * room, `${s.name}: ${(tiled / room * 100).toFixed(0)}% tile`);
  }
  assert.ok(Math.abs(fallOf(job.surfaces.find(s => s.id === 'shower-floor')!)! - 2) < 1e-9);
  const { scene, failed } = buildScene(job);
  assert.deepEqual(failed, []);
  // The niche has its real inside, so the stand-in for it is not drawn.
  assert.ok(scene.getObjectByName('shower-niche-back/shower-niche-back-tile/tile'));
  assert.equal(scene.getObjectByName('shower-back-wall/opening-niche'), undefined);
});

test('a shower is entered by hand, tiled, and undone in one step', async () => {
  const page = await app();
  page.setDefaultTimeout(10000);
  await page.getByLabel('Job name').fill('Bath');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add shower' }).click();
  await type(page, 'Shower width', '66');
  await type(page, 'Shower depth', '42');
  assert.equal(await page.getByLabel('Drain length').inputValue(), '66 in', 'a wall-to-wall drain follows the width');
  await page.getByLabel('Curb at the entrance').uncheck();
  await page.getByLabel('Bench').selectOption('right');
  assert.equal(await page.getByLabel('Drain length').inputValue(), '51 in');
  await type(page, 'Fall', '1.5');
  await page.getByRole('button', { name: 'Add niche' }).click();
  await type(page, 'Niche 1 across', '60');
  await page.getByRole('alert').getByText(/Niche 1/).waitFor();
  assert.ok(await page.getByRole('button', { name: /^Add \d+ surfaces/ }).isDisabled());
  await type(page, 'Niche 1 across', '18');
  await shot(page, 'shower-form');
  await page.getByRole('button', { name: /^Add \d+ surfaces/ }).click();

  // Too level for the limit, which the user can change.
  await page.getByText('This wet floor falls 1.5%. Your limit is 2% towards the drain.').waitFor();
  await type(page, 'Flag falls under', '1.5');
  await page.getByText(/This wet floor falls/).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Also lay it on').selectOption('Shower back wall');
  await page.getByText('Also laid on Shower back wall.').waitFor();
  await page.getByRole('button', { name: 'Shower back wall' }).click();
  await page.locator('path.tiles').waitFor({ state: 'attached' });
  await shot(page, 'shower-back-wall');
  await save(page);

  const job = readJob(await stored(page)), want = shower();
  assert.equal(job.layers.length, 2);
  assert.deepEqual(job.surfaces.map(s => s.name), want.surfaces.filter(s => s.id !== 'bathroom-floor').map(s => s.name));
  assert.deepEqual(job.surfaces.find(s => s.id === 'shower-bench-front')!.outline.map(p => p[0]), [0, inches(42), inches(42), 0]);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Undo' }).click(); // copy, tile, limit, shower
  await page.getByText('Add a surface to start').waitFor();
});
