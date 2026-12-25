// The best start for herringbone and tile on the diagonal, in the real app: sizes along the walls that follow the tile, and one button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('herringbone shows its cuts at every wall, and one button leaves the fewest small pieces', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } });
  await page.getByLabel('Job name').fill('Hall floor');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await type(page, 'Corner 2 across', `7' 3"`); await type(page, 'Corner 3 across', `7' 3"`);
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Pattern', { exact: true }).selectOption('herringbone');
  const cuts = () => page.locator('.cut').allTextContents(), origin = async () => { await save(page); return (readJob(await stored(page)).layers[0] as FieldLayer).origin; };
  await page.getByRole('button', { name: 'Move tile', exact: true }).click();
  assert.equal((await cuts()).length, 4); await page.getByText('The sizes along the edges are how far its cuts reach in.').waitFor();
  await type(page, 'Start across', '3'); await type(page, 'Start up', '1 5/8'); await type(page, 'Rotation', '45');
  await shot(page, 'starts-before'); const before = await cuts(), from = await origin();
  await page.getByRole('button', { name: 'Largest cuts', exact: true }).click();
  await page.getByText(/(No|\d+) small pieces? among \d+ cuts/).first().waitFor();
  await shot(page, 'starts-after');
  assert.notDeepEqual(await cuts(), before); assert.notDeepEqual(await origin(), from);
  await page.getByRole('button', { name: 'Largest cuts', exact: true }).click(); await page.getByText(/It lies in the best place already/).waitFor();
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await origin(), from);
  await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'starts-small');
});
