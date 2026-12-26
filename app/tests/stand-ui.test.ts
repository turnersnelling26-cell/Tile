// A bathroom built in the real app: the room first, then a tub that stands in it by itself where it fits, and a shower put beside a wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a tub added to a bathroom stands in it, and one undo takes tub and floor back', async () => {
  const page = await app(), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(10000);
  await page.getByLabel('Job name').fill('Bath'); await button('Create job').click();
  await button('Add another space').click(); await page.getByLabel('Space kind').selectOption('room');
  assert.equal(await page.getByLabel('It stands', { exact: true }).count(), 0, 'nothing to stand in yet');
  await type(page, 'Width', '96'); await type(page, 'Depth', '60'); await button('Add 1 surface').click();
  await button('Add a surface or space').click(); await button(/Add another space|Add space/).first().click(); await page.getByLabel('Space kind').selectOption('tub');
  // It chose the wall it just fits.
  assert.equal(await page.getByLabel('Against the').inputValue(), 'left');
  await page.getByText(/now ends at it: no tile under it/).waitFor(); await page.waitForTimeout(600); await shot(page, 'stand-tub');
  await page.getByLabel('Against the').selectOption('back'); await type(page, 'From the left end of the wall', '40');
  await page.getByRole('alert').getByText(/runs past the end of the back wall/).waitFor();
  await page.getByLabel('Against the').selectOption('left'); await button('Add 3 surfaces').click(); await save(page);
  const job = readJob(await stored(page)), floor = job.surfaces.find(s => s.type === 'floor')!;
  assert.deepEqual([job.surfaces.length, job.things.map(t => t.kind)], [4, ['tub']]);
  assert.equal(Math.min(...floor.outline.map(p => p[0])), inches(30));
  await button('Undo').click(); await save(page).catch(() => {}); const back = readJob(await stored(page)); assert.equal(back.things.length, 0); assert.equal(back.surfaces.length, 1);
});
