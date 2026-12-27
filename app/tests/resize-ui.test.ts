// The size of a whole shower, typed beside the drawing in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { spaceAt, type SpaceSize } from '../src/install/resize.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a shower gets another depth and width, one undo each, and what does not fit is said', async () => {
  const page = await app(), button = (name: string) => page.getByRole('button', { name, exact: true }); page.setDefaultTimeout(10000);
  await page.getByLabel('Job name').fill('Bath'); await button('Create job').click(); await button('Add shower').click(); await page.getByRole('button', { name: /^Add \d+ surfaces$/ }).click(); await save(page);
  const size = async () => { const job = readJob(await stored(page)); return spaceAt(job, job.surfaces[0].id) as SpaceSize; }, was = await size(); assert.ok(was.curb > 0);
  const part = page.getByRole('region', { name: 'Size of Shower' }); await part.waitFor(); await shot(page, 'resize-before');
  await type(page, 'Shower: depth with curb', '34'); await page.getByText(/Shower has its new size/).waitFor(); await save(page);
  let now = await size(); assert.ok(Math.abs(now.depth + now.curb - inches(34)) < 0.1); assert.ok(Math.abs(now.width - was.width) < 0.1);
  await type(page, 'Shower: width', '50'); await save(page); now = await size(); assert.ok(Math.abs(now.width - inches(50)) < 0.1); await shot(page, 'resize-after');
  await type(page, 'Shower: width', '3'); await part.getByRole('alert').getByText(/too small/).waitFor(); await shot(page, 'resize-refused');
  await button('Undo').click(); await save(page); assert.ok(Math.abs((await size()).width - was.width) < 0.1);
});
