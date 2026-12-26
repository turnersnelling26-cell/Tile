// Broken tiles in a delivered box, in the real app: written down at check-in or found later, by the piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { readJob } from '../src/core/job.ts';
import { returnHtml } from '../src/install/supplySheet.ts';
import { app, save, shot, stored } from './browser.ts';

/** The tile of the bathroom is ordered; the order is open, and all its boxes are entered as come. */
async function coming(page: Page) {
  await page.getByRole('button', { name: /marble bathroom/i }).first().click(); await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click(); const part = page.getByRole('region', { name: 'Orders to suppliers' });
  await part.getByLabel('Tile and stone', { exact: true }).check(); await part.getByLabel('Order from').fill('Daltile showroom'); await part.getByRole('button', { name: /^Write the order, \d+ lines/ }).click();
  const one = part.getByRole('group', { name: 'Order 1' }); await one.getByRole('button', { name: 'All of it came' }).click(); return { part, one };
}
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

test('three broken tiles at check-in are to be replaced, and two found later are credited', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), { part, one } = await coming(page);
  await one.getByLabel(/^Broken: Keystones/).fill('3'); await page.keyboard.press('Enter'); await one.getByLabel('What you get for the broken ones').selectOption('swap'); await one.scrollIntoViewIfNeeded(); await shot(page, 'broken-checkin');
  await one.getByRole('button', { name: 'Check it in' }).click(); await part.getByText('Partly here').waitFor(); const back = one.getByRole('region', { name: 'Returns of order 1' }), first = back.getByRole('group', { name: 'Return 1' }); await first.getByText('Being replaced').waitFor(); await first.getByText(/^3 (tiles|sheets) out of/).waitFor();
  await back.getByText('Take something back').click(); await back.getByLabel('Why it goes back').selectOption('broken'); await back.getByLabel(/^Goes back: Keystones/).fill('2'); await page.keyboard.press('Enter'); await back.scrollIntoViewIfNeeded(); await shot(page, 'broken-later');
  if (await back.getByLabel('Credit they said, with tax').inputValue() === '') { await back.getByText(/so type the amount/).waitFor(); await back.getByLabel('Credit they said, with tax').fill('9'); await page.keyboard.press('Enter'); } else await back.getByText(/comes from the price under Materials/).waitFor();
  await back.getByRole('button', { name: 'Write the return' }).click(); await back.getByRole('group', { name: 'Return 2' }).getByText('Credit awaited').waitFor();
  await first.getByRole('button', { name: 'The new ones are here' }).click(); await first.getByText('Replaced').waitFor(); await part.getByText('All here').waitFor(); await one.scrollIntoViewIfNeeded(); await shot(page, 'broken-after');
  await save(page); const job = readJob(await stored(page)), o = job.supply![0]; assert.deepEqual(o.back!.map(b => [b.why, b.swap, b.lines[0].count, b.lines[0].box !== undefined, !!b.here]), [['broken', true, 3, true, true], ['broken', false, 2, true, false]]); assert.ok(o.back![1].expect! > 0);
  if (process.env.SCREENSHOTS) { const f = join(process.env.SCREENSHOTS, 'broken.html'); writeFileSync(f, returnHtml(job, o, o.back![1])); const paper = await page.context().newPage(); await paper.setViewportSize({ width: 820, height: 1060 }); await paper.goto(`file:///${f.replaceAll('\\', '/')}`); await shot(paper, 'broken-sheet'); }
});

test('on a phone, in the dark', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), { one } = await coming(page); await one.getByLabel(/^Broken: Keystones/).fill('3'); await page.keyboard.press('Enter'); await one.getByLabel(/^Broken: Keystones/).scrollIntoViewIfNeeded(); await shot(page, 'broken-phone'); assert.ok(await wide(page));
  await one.getByRole('button', { name: 'Check it in' }).click(); const back = one.getByRole('region', { name: 'Returns of order 1' }); await back.getByRole('group', { name: 'Return 1' }).getByText('Credit awaited').waitFor(); await back.getByText('Take something back').click(); await back.getByLabel('Why it goes back').selectOption('broken'); await back.getByLabel('What is counted').scrollIntoViewIfNeeded(); await shot(page, 'broken-phone-later'); assert.ok(await wide(page));
});
