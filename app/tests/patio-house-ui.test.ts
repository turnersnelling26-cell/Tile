// The house behind a patio, chosen in the 3D view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('the wall of the house behind a patio is chosen in the 3D view, with a color of its own', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  page.setDefaultTimeout(10000); await page.getByLabel('Job name').fill('Patio'); await button('Create job').click(); await button('Add another space').click();
  await page.getByLabel('Space kind').selectOption('room'); await type(page, 'Width', '16 ft'); await type(page, 'Depth', '12 ft'); await page.getByLabel('Outdoors').check(); await button('Add 1 surface').click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.getByText('The house behind it').click(); await button('Brick').click(); await save(page);
  assert.deepEqual(readJob(await stored(page)).room?.house, { wall: 'brick' }); assert.equal(await button('Brick').getAttribute('aria-pressed'), 'true');
  await page.getByLabel('Color of the house').fill('#6b4a3c'); await save(page); assert.deepEqual(readJob(await stored(page)).room?.house, { wall: 'brick', color: '#6b4a3c' });
  await page.waitForTimeout(1500); await shot(page, 'house');
});
