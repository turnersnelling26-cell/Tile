// Large panels on the screen: beside the tile of a wall stand the seams, the veins and the whole panels it is cut from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { app, save, shot, stored } from './browser.ts';

test('seams, veins and whole panels beside the tile of a wall', async () => {
  const job = newJob('slab', 'Slab', 'in'), m = job.materials[0]; Object.assign(m, { name: 'White slab 48 x 96', size: [1200, 2400], thickness: 6, veins: { amount: 50, clouds: 25, spacing: 350, color: '#777777' } });
  job.surfaces = [{ ...newSurface('wall', 'Back wall', 'wall', 1500, 2400), openings: [newOpening('niche', 'Niche', 'niche', 950, 1100, 350, 350)] }]; job.layers = [{ ...newField('field', 'Field tile', 'wall', m.id, 'grout-grey'), pattern: { type: 'grid' } }];
  const page = await app({ viewport: { width: 1500, height: 1200 } }); page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  const part = page.getByRole('region', { name: 'Large panels' }); await part.waitFor(); await part.scrollIntoViewIfNeeded(); assert.equal(await part.getByRole('button', { name: /round the corner/ }).count(), 0, 'one wall has no corner');
  await part.getByRole('button', { name: 'Seam in the middle' }).click(); await part.getByText(/Seams here: 1 upright seam, .* from the left\./).waitFor();
  await part.getByLabel('Veins from panel to panel').selectOption('book'); await part.getByText(/cannot be turned into its mirror image/).waitFor(); await part.getByText('Panel 2, face B').waitFor(); assert.equal(await part.locator('svg').count(), 2);
  await shot(page, 'panels');
  await save(page); const l = readJob(await stored(page)).layers[0] as FieldLayer; assert.equal(l.panels?.veins, 'book');
  // A wall higher than the panel: one press ends the tile where the panel does, and the level seam is gone.
  const top = (j: { surfaces: { outline: number[][] }[] }) => Math.max(...j.surfaces[0].outline.map(q => q[1])), press = part.getByRole('button', { name: 'End the tile where one panel ends' }); assert.equal(await press.count(), 0, 'this wall is no higher than the panel');
  const high = readJob(writeJob(job)); high.surfaces[0].outline = high.surfaces[0].outline.map(([x, y]) => [x, y > 1000 ? 2743 : y]); await page.evaluate(t => (window as any).store('job.json', t), writeJob({ ...high, id: 'high', name: 'High' })); await page.goto(page.url().split('#')[0]); await page.getByRole('button', { name: 'Open a job file' }).click();
  await part.waitFor(); await press.click(); await press.waitFor({ state: 'detached' }); await page.getByText(/the tile ends .* lower than it did/).first().waitFor(); await shot(page, 'panels-top'); await save(page); const end = top(readJob(await stored(page))); assert.ok(Math.abs(end - 2406.35) < 0.1, `the panel with a gap of 1/8 in at foot and top, not ${end}`); assert.equal(await page.getByText(/set_behind/).count(), 0, 'no name of a tool on screen');
});
