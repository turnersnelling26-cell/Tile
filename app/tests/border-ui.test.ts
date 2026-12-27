// Laying a border in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type BorderLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a tile border and a drawn border are laid on a floor, changed and saved', async () => {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('floor', 'Entry floor', 'floor', inches(120), inches(96))];
  job.layers = [{ ...newField('field', 'Field', 'floor', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' } }];
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const field = page.locator('[data-layer=field] path.tiles'), before = await field.getAttribute('d');

  // Rows of tile first: two rows, with a corner of another tile.
  await page.getByRole('button', { name: 'Add border' }).click();
  await page.getByRole('button', { name: 'Place it' }).click();
  await page.locator('[data-layer=border] path.tiles').first().waitFor({ state: 'attached' });
  assert.notEqual(await field.getAttribute('d'), before, 'the field is cut around it');
  await type(page, 'Width of the band', '6');
  await page.getByRole('button', { name: /Make it 2 whole rows \(6 1\/8 in\)/ }).click();
  await page.getByLabel('Corner tile', { exact: true }).selectOption('charcoal-matte-12x24');
  await page.locator('[data-layer=border] path[data-material=charcoal-matte-12x24]').waitFor({ state: 'attached' });
  await page.locator('details.buys summary').last().click(); await page.locator('details.buys[open] li', { hasText: 'Charcoal matte 12 x 24' }).filter({ hasText: '5 tiles' }).filter({ hasText: '4 used' }).waitFor();
  await shot(page, 'border-tile');
  await page.getByLabel('Corners', { exact: true }).selectOption('miter');
  await page.locator('[data-layer=border] path[data-material=charcoal-matte-12x24]').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Remove border' }).click();

  // Then a drawing that repeats.
  await page.getByRole('button', { name: 'Add border' }).click();
  await page.getByRole('radio', { name: 'Flower vine' }).click();
  await page.getByText(/repeats every/).waitFor();
  await shot(page, 'border-pick');
  await page.getByRole('button', { name: 'Place it' }).click();
  await page.getByText('Repeats on each side').click();
  await page.getByText(/8 repeats of 1 ft 0 1\/2 in|8 repeats of 12 1\/2 in/).first().waitFor();
  await type(page, 'In from the edge', '6');
  await page.getByText(/8 repeats of (1 ft|12 in|1' 0").*as drawn/).first().waitFor();
  await page.getByLabel(/^Stone for Bardiglio/).selectOption('charcoal-matte-12x24');
  await page.locator('[data-layer=border] path[data-material=charcoal-matte-12x24]').waitFor({ state: 'attached' });
  await shot(page, 'border-vine');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'border-room');
  await save(page);

  const saved = readJob(await stored(page)), border = saved.layers[1] as BorderLayer;
  assert.equal(border.inset, inches(6));
  assert.deepEqual(layoutSurface(saved, 'floor').layers[1].plan!.sides.map(s => s.repeats), [8, 6, 8, 6]);
});

test('the entryway sample opens, and a border too wide for its floor is refused in words', async () => {
  const page = await app();
  await page.getByRole('button', { name: /entryway floor sample/ }).click();
  await page.locator('[data-layer=border] path.tiles').first().waitFor({ state: 'attached' });
  await shot(page, 'entryway');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'entryway-room');
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  await page.locator('aside[aria-label=Layout] > details.one-of > summary', { hasText: 'Vine border' }).click(); await type(page, 'Width of the band', '50');
  await page.getByText(/Vine border: the band is too wide/).first().waitFor();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('[data-layer=border] path.tiles').first().waitFor({ state: 'attached' });
});
