// A corner seat and a shelf put into a tiled shower from the panel beside the drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a seat is added, made larger and taken out, and a shelf goes on the buying list', async () => {
  const page = await app(), status = page.locator('header .status'), job = async () => { await save(page); return readJob(await stored(page)); };
  await page.getByRole('button', { name: /Open the Marble bathroom/i }).first().click(); await page.getByRole('button', { name: 'Shower back wall' }).click();
  const start = await job();
  await page.getByRole('button', { name: 'Corner seat' }).click(); await page.getByLabel('Held by').selectOption('walls'); await type(page, 'Along each wall', '16'); await shot(page, 'seat-form');
  await page.getByRole('button', { name: 'Add the corner seat' }).click(); await status.getByText(/Corner seat added. It hangs from the walls/).waitFor();
  assert.equal((await job()).surfaces.length, start.surfaces.length + 3); await shot(page, 'seat-top');
  await type(page, 'Along each wall', '18'); await status.getByText(/has its new size/).waitFor(); assert.equal((await job()).surfaces.length, start.surfaces.length + 3);
  // Bought ready-made in place of built, it goes on the buying list; built again, it leaves it.
  const own = readJob(await stored(page)); await page.getByLabel('How the seat is made').selectOption('wedi-bench/US3000001'); await status.getByText(/is ready-made now, and on the buying list/).waitFor(); await shot(page, 'seat-ready');
  assert.equal((await job()).parts.find(p => p.sku === 'US3000001')!.count, 1); assert.equal(await page.getByLabel('Along each wall').count(), 0); await page.getByLabel('How the seat is made').selectOption(''); await status.getByText(/is built on site now/).waitFor(); assert.deepEqual((await job()).parts, own.parts);
  await page.getByRole('button', { name: 'Shower back wall' }).click(); await shot(page, 'seat-wall');
  await page.getByRole('button', { name: 'Shelf', exact: true }).click(); await page.getByRole('button', { name: 'matte black' }).click(); await page.getByLabel('Shelf pattern').selectOption('Curve'); await shot(page, 'shelf-form');
  await page.getByRole('button', { name: 'Add the shelf' }).click(); await status.getByText(/item SES1 D6 MGS, is in and on the buying list/).waitFor();
  let now = await job(); assert.equal(now.parts.find(p => p.sku === 'SES1 D6 MGS')!.count, 1); assert.equal(now.things.at(-1)!.kind, 'corner-shelf');
  await page.getByRole('button', { name: '3D view' }).click(); await page.getByText('Building the 3D view').waitFor({ state: 'hidden' }); if (process.env.SCREENSHOTS) { await page.waitForTimeout(1500); await shot(page, 'seat-3d'); await page.getByRole('button', { name: 'Close up' }).click(); await page.waitForTimeout(1500); await shot(page, 'seat-3d-close'); } await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  await page.getByRole('button', { name: /Remove Corner shelf/ }).click(); now = await job(); assert.deepEqual(now.parts, start.parts);
  await page.getByRole('button', { name: 'Shower corner seat, top' }).click(); await page.getByRole('button', { name: 'Remove it' }).click(); await status.getByText(/taken out/).waitFor();
  assert.equal((await job()).surfaces.length, start.surfaces.length);
  await page.context().close();
});

test('it says why there is no room, on a small screen in the dark', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' });
  await page.getByRole('button', { name: /Open the Marble bathroom/i }).first().click(); await page.getByRole('button', { name: 'Shower back wall' }).click();
  await page.getByRole('button', { name: 'Shelf', exact: true }).click(); await shot(page, 'shelf-dark');
  await page.getByRole('button', { name: 'Corner seat' }).click(); await type(page, 'Along each wall', '55'); await page.getByRole('button', { name: 'Add the corner seat' }).click();
  await page.locator('header .status').getByText(/Nothing was changed/).waitFor();
  await page.context().close();
});
