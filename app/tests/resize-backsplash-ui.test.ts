// The wall behind a counter gets its right length beside the drawing, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { spaceAt, type SpaceSize } from '../src/install/resize.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a backsplash round a corner gets its length and height by typing, and undo takes it back', async () => {
  const page = await app(), button = (name: string) => page.getByRole('button', { name, exact: true }); page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('House'); await button('Create job').click(); await button('Add another space').click(); await type(page, 'On the left wall', '25'); await button('Add 2 surfaces').click(); await save(page);
  const size = async () => { const job = readJob(await stored(page)); return spaceAt(job, 'backsplash') as SpaceSize; }, was = await size(); assert.ok(Math.abs(was.width - inches(96)) < 0.1);
  await page.getByRole('region', { name: 'Size of Backsplash' }).waitFor(); await type(page, 'Backsplash: width along the counter', '136'); await page.getByText(/Backsplash has its new size/).waitFor(); await save(page); assert.ok(Math.abs((await size()).width - inches(136)) < 0.1); await shot(page, 'resize-backsplash');
  await type(page, 'Backsplash: height over the counter', '24'); await save(page); assert.ok(Math.abs((await size()).height - inches(24)) < 0.1);
  await button('Undo').click(); await button('Undo').click(); await save(page); assert.deepEqual(await size(), was);
});
