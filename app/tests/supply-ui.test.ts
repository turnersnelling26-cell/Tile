// Orders to suppliers in the real app: the tile is ordered, sent, and checked in with its shade lot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('tile is ordered from the buying list, marked as sent, and checked in', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/marble bathroom/i).first().click(); await button('Buying list').click();
  const part = page.getByRole('region', { name: 'Orders to suppliers' }); await page.getByText('Nothing is ordered yet.').waitFor(); await button('Order from suppliers').click(); await page.waitForTimeout(700); await shot(page, 'supply-new');
  await part.getByLabel('Tile and stone', { exact: true }).check(); await part.getByLabel('Order from').fill('Daltile showroom'); await part.getByLabel('Order needed by').fill('2030-01-05'); await part.getByRole('button', { name: /^Write the order, \d+ lines/ }).click();
  const one = part.getByRole('group', { name: 'Order 1' }); await one.waitFor(); assert.equal(await part.getByLabel('Tile and stone', { exact: true }).count(), 0, 'what is ordered leaves the list');
  await one.getByRole('button', { name: 'I sent it' }).click(); await part.getByText('On its way').waitFor(); await one.getByRole('button', { name: 'All of it came' }).click(); await one.getByLabel(/^Lot: /).first().fill('A12'); await one.scrollIntoViewIfNeeded(); await shot(page, 'supply-order');
  await one.getByRole('button', { name: 'Check it in' }).click(); await part.getByText('All here').waitFor(); await shot(page, 'supply-here');
  await save(page); const job = readJob(await stored(page)); assert.equal(job.supply!.length, 1); assert.equal(job.supply![0].lines[0].came[0].lot, 'A12'); assert.ok(job.supply![0].sent); assert.equal(job.site.lots.length, 1);
});
test('on a phone, in the dark', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/kitchen/i).first().click(); await button('Buying list').click(); const part = page.getByRole('region', { name: 'Orders to suppliers' }); await part.getByLabel('Tile and stone', { exact: true }).check(); await part.getByLabel('Order from').fill('Showroom'); await part.getByRole('button', { name: /^Write the order/ }).click();
  await part.getByRole('group', { name: 'Order 1' }).scrollIntoViewIfNeeded(); await shot(page, 'supply-phone'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});
test('a day of the work plan says what is not here yet', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/marble bathroom/i).first().click(); await button('Buying list').click(); const part = page.getByRole('region', { name: 'Orders to suppliers' });
  await part.getByLabel('Tile and stone', { exact: true }).check(); await part.getByLabel('Order from').fill('Daltile showroom'); await part.getByRole('button', { name: /^Write the order, \d+ lines/ }).click(); await part.getByRole('group', { name: 'Order 1' }).waitFor();
  await button('Install').click(); await button('Work plan').click(); const late = page.getByText(/^Not here yet for this day/); await late.first().waitFor(); await late.last().scrollIntoViewIfNeeded(); await shot(page, 'supply-days');
  assert.ok(await page.getByText(/still to come from Daltile showroom/).count(), 'what was ordered'); assert.ok(await page.getByText(/not ordered yet/).count(), 'what nobody ordered');
});
