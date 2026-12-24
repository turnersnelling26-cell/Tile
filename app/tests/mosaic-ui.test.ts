// Laying a mosaic in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type MosaicLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a mosaic is laid in field tile, given other chips, shown in 3D, and its pattern saved', async () => {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('wall', 'Entry wall', 'wall', inches(72), inches(60))];
  job.layers = [{ ...newField('field', 'Field', 'wall', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' } }];
  const page = await app();
  page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const field = page.locator('[data-layer=field] path.tiles'), before = await field.getAttribute('d');
  await page.getByRole('button', { name: 'Add mosaic' }).click();
  await page.locator('svg.design path').first().waitFor();
  const choice = page.getByLabel('Design', { exact: true });
  await choice.selectOption(await choice.locator('option', { hasText: 'b6-camellia-mist-side' }).getAttribute('value'));
  await page.getByText(/36 in × 24 in/).waitFor();
  await page.getByRole('button', { name: 'Place it' }).click();
  await page.locator('[data-layer=mosaic] path.tiles').first().waitFor({ state: 'attached' });
  assert.notEqual(await field.getAttribute('d'), before, 'the field is cut around it');
  const count = async () => Number(/(\d+) chips/.exec(await page.locator('footer').innerText())![1]), many = await count();
  await type(page, 'Chip size', '3/4');
  assert.ok(await count() < many / 2.5 && await count() > many / 5, 'twice the size takes about a quarter');
  await page.getByLabel('Background', { exact: true }).selectOption('all');
  assert.equal(await page.getByLabel('Rows around the drawing').count(), 0);
  await page.locator('footer').getByText(/too thin for chips this big/).waitFor();
  await shot(page, 'mosaic-drawing');

  await page.getByRole('button', { name: 'Buying list' }).click();
  await page.getByText(/One gives 256 mosaic chips of 3\/4 in/).first().waitFor(); // 16 x 16 from a tile of 12 in
  await page.getByRole('button', { name: 'Cutting', exact: true }).click();
  await page.getByText('A: Entry wall, Mosaic 1').waitFor();
  await page.getByText(/^6 sections/).click(); // 36 x 24 in, about a foot each
  assert.equal(await page.getByRole('cell', { name: 'A-6', exact: true }).count(), 1);
  await shot(page, 'mosaic-pattern');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Mirrored pattern' }).click()]);
  assert.match(file.suggestedFilename(), /mirrored\.svg$/);
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'mosaic-room');
  await save(page);
  const saved = readJob(await stored(page)), layer = saved.layers[1] as MosaicLayer;
  assert.equal(layer.chip, inches(3 / 4)); assert.equal(layer.rows, null);
  assert.equal(layoutSurface(saved, 'wall').layers[1].pieces.length, await count());
});

test('the mosaic panel sample opens, and every tab shows it', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the mosaic panel sample' }).click();
  await page.getByText(/1\d{4} chips/).first().waitFor();
  await shot(page, 'mosaic-sample');
  await page.getByRole('button', { name: 'Cutting', exact: true }).click();
  await page.getByText(/^24 sections/).waitFor();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.frameLocator('iframe').getByText('Camellias, pattern A: chips for each section').waitFor();
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'mosaic-sample-room');
});
