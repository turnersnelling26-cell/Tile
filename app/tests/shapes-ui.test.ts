// Pickets, diamonds, cubes, fish scales and flowers of hexagons chosen, corrected, cut and seen in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('each shape is chosen, its real size entered, and it is drawn, cut and shown in 3D', async () => {
  const job = newJob('bar', 'Bar', 'in');
  job.surfaces = [newSurface('wall', 'Bar wall', 'wall', inches(60), inches(30))];
  job.layers = [{ ...newField('field', 'Wall tile', 'wall'), pattern: { type: 'grid' }, origin: [inches(30), inches(15)] }];
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const drawn = page.locator('g[data-layer=field] path.tiles'), pattern = page.getByLabel('Pattern', { exact: true }), now = async () => { await save(page); return readJob(await stored(page)); }, layer = async () => (await now()).layers[0] as FieldLayer;
  await drawn.first().waitFor();

  await pattern.selectOption('picket');
  await page.getByText('Added to Materials, to check: White gloss 3 × 9 in picket').waitFor();
  await shot(page, 'shape-picket');
  // The real one has flatter points: entered under Materials, it changes the wall.
  await page.getByRole('button', { name: 'Materials', exact: true }).click();
  await page.getByRole('button', { name: /3 × 9 in picket/ }).first().click();
  assert.equal(await page.getByLabel('Length of a point').inputValue(), '1 1/2 in');
  await type(page, 'Length of a point', '1'); await type(page, 'Tile height', '12');
  assert.equal(await page.getByText('Small tile that comes mounted on sheets').count(), 0);
  await shot(page, 'shape-picket-material');
  const entered = await now(), tile = entered.materials.find(m => m.shape === 'picket')!; assert.deepEqual([tile.size, tile.point], [[inches(3), inches(12)], inches(1)]);
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();

  for (const [name, colors] of [['diamond', 1], ['cubes', 3], ['fish-scale', 1]] as const) {
    await pattern.selectOption(name); await page.waitForFunction(n => document.querySelectorAll('g[data-layer=field] path.tiles').length === n, colors);
    const l = await layer(); assert.equal(l.pattern.type, name); await shot(page, `shape-${name}`);
    if (name === 'fish-scale') assert.ok(await page.getByText(/drawn as a half round 3 in wide/).count() > 0);
  }
  assert.equal(await page.getByLabel('Mixed in', { exact: true }).locator('option[value=flowers]').count(), 0, 'flowers are for hexagons');
  await pattern.selectOption('hexagon');
  await page.getByLabel('Mixed in', { exact: true }).selectOption('flowers');
  await page.getByLabel('Middle of the flowers').selectOption('new');
  await page.waitForFunction(() => document.querySelectorAll('g[data-layer=field] path.tiles').length === 3);
  await type(page, 'Tiles from middle to middle', '5');
  const flowers = await now(), mix = (flowers.layers[0] as FieldLayer).mix!; assert.ok(mix.type === 'flowers' && mix.apart === 5 && mix.middle !== null && mix.middle !== mix.material);
  assert.equal(new Set(layoutSurface(flowers, 'wall').layers[0].pieces.map(p => p.material.id)).size, 3);
  await shot(page, 'shape-flowers');

  // The cut list and the 3D view take cubes as well.
  await pattern.selectOption('cubes');
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  const sheet = page.frameLocator('iframe[title="Job package"]');
  await sheet.getByText(/outlined in red first, with its middle where the lines cross/).first().waitFor();
  await shot(page, 'shape-install');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas').first().waitFor(); await page.waitForTimeout(1500);
  await shot(page, 'shape-3d');
});
