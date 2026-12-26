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
});
