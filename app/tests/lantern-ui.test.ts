// Lanterns, triangles, stars with crosses, and what is on hand, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('each pattern is chosen and drawn, a real size entered, and tile on hand taken off the list', async () => {
  const job = newJob('bar', 'Bar', 'in');
  job.surfaces = [newSurface('wall', 'Bar wall', 'wall', inches(60), inches(30))];
  job.layers = [{ ...newField('field', 'Wall tile', 'wall'), pattern: { type: 'grid' }, origin: [inches(30), inches(15)] }];
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const drawn = page.locator('g[data-layer=field] path.tiles'), pattern = page.getByLabel('Pattern', { exact: true }), now = async () => { await save(page); return readJob(await stored(page)); };
  await drawn.first().waitFor();
  for (const [name, colors] of [['triangle', 1], ['lantern', 1], ['star-cross', 2]] as const) {
    await pattern.selectOption(name); await page.waitForFunction(n => document.querySelectorAll('g[data-layer=field] path.tiles').length === n, colors);
    assert.equal(((await now()).layers[0] as FieldLayer).pattern.type, name); await shot(page, `pattern-${name}`);
    assert.equal(await page.getByText(/lay a few of the real ones out dry/).count() > 0, name !== 'triangle');
  }
  assert.ok(await page.getByLabel('Cross', { exact: true }).isVisible());
  await page.getByRole('button', { name: '3D view' }).click(); await page.locator('canvas').first().waitFor(); await page.waitForTimeout(1500); await shot(page, 'pattern-star-3d');

  // The real lantern is larger: entered under Materials, it changes the wall.
  await page.getByRole('button', { name: 'Drawing', exact: true }).click(); await pattern.selectOption('lantern');
  await page.getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: /in lantern/ }).first().click();
  await type(page, 'Tile width', '6'); await type(page, 'Tile height', '6 1/2'); await shot(page, 'pattern-lantern-material');
  assert.deepEqual((await now()).materials.find(m => m.shape === 'lantern')!.size, [inches(6), inches(6.5)]);

  await page.getByRole('button', { name: 'Buying list', exact: true }).click();
  const have = page.getByLabel(/^On hand: .*lantern/); assert.equal(await have.inputValue(), '0');
  await have.fill('20'); await have.press('Tab');
  await page.getByText(/20 tiles on hand, so \d+ tiles to buy/).waitFor(); await shot(page, 'pattern-on-hand');
  const saved = await now(); assert.deepEqual(saved.onHand.map(x => x.count), [20]);
  await have.fill('0'); await have.press('Tab'); await page.getByText(/20 tiles on hand/).waitFor({ state: 'detached' }); assert.deepEqual((await now()).onHand, []);
});
