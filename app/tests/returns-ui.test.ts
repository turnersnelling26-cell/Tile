// Returns in the real app: what is counted as left over is offered for return, a credit is awaited, comes, and lowers what the job cost under On site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { readJob } from '../src/core/job.ts';
import { returnHtml } from '../src/install/supplySheet.ts';
import { app, save, shot, stored, type } from './browser.ts';

const step = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
/** The tile of the bathroom is ordered and came; so much of the first tile is counted as left. */
async function delivered(page: Page, left: string) {
  await page.getByRole('button', { name: /marble bathroom/i }).first().click(); await step(page, 'Buying list'); const part = page.getByRole('region', { name: 'Orders to suppliers' });
  await part.getByLabel('Tile and stone', { exact: true }).check(); await part.getByLabel('Order from').fill('Daltile showroom'); await part.getByRole('button', { name: /^Write the order, \d+ lines/ }).click();
  const one = part.getByRole('group', { name: 'Order 1' }); await one.getByRole('button', { name: 'All of it came' }).click(); await one.getByLabel(/^Lot: /).first().fill('A12'); await one.getByRole('button', { name: 'Check it in' }).click(); await part.getByText('All here').waitFor();
  await step(page, 'On site'); await page.getByRole('button', { name: 'Hours, receipts, was it worth it?' }).click(); await page.getByLabel('Something is left of').selectOption({ index: 1 }); await type(page, 'How much is left', left);
  return { part, one };
}
const ledger = (page: Page) => page.getByRole('table', { name: 'Where the money went' });

test('left over boxes go back, and the credit lowers the cost of the job once it is here', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), { part, one } = await delivered(page, '20'), sum = async () => Number((await ledger(page).getByRole('row', { name: /^Left for the work/ }).getByRole('cell').first().innerText()).replace('−', '-').replace(/[$,]/g, ''));
  await step(page, 'Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click(); await type(page, 'Rate: Set wall tile', '30');
  await step(page, 'Buying list'); await part.getByText(/^Could go back: /).waitFor(); await part.getByRole('button', { name: /Daltile showroom/ }).click();
  const back = one.getByRole('region', { name: 'Returns of order 1' }); await back.getByRole('button', { name: 'Fill in what is over' }).click(); const field = back.getByLabel(/^Goes back: /).first(), count = Number(await field.inputValue()); assert.ok(count > 0); await back.scrollIntoViewIfNeeded(); await shot(page, 'returns-new');
  await field.fill('99999'); await page.keyboard.press('Enter'); assert.equal(await field.getAttribute('aria-invalid'), 'true', 'no more than came'); await field.fill('1'); await page.keyboard.press('Enter');
  await type(page, 'Credit they said, with tax', '90'); await back.getByLabel('Note on the return').fill('Fee 10%, by January 20'); await back.getByRole('button', { name: 'Write the return' }).click();
  const first = back.getByRole('group', { name: 'Return 1' }); await first.getByText('Credit awaited').waitFor(); await part.getByText(/^Credit awaited from Daltile showroom, \$90\.00 expected\./).waitFor(); await first.scrollIntoViewIfNeeded(); await shot(page, 'returns-awaited');
  await step(page, 'On site'); await ledger(page).getByText('$90.00 awaited, not counted').waitFor(); await page.getByText('is still awaited and not counted here').waitFor(); await shot(page, 'returns-result-awaited'); const before = await ledger(page).innerText(); assert.match(before, /Credit for what went back\s+\$0\.00/); const waiting = await sum(); assert.ok(waiting > 0);
  await step(page, 'Buying list'); await part.getByRole('button', { name: /Daltile showroom/ }).click(); await type(page, 'Return 1: credit that came', '81.5'); await first.getByRole('button', { name: 'The credit came' }).click(); await first.getByText('Credit is here').waitFor(); await one.scrollIntoViewIfNeeded(); await shot(page, 'returns-here');
  await step(page, 'On site'); await ledger(page).getByText('+$81.50').waitFor(); assert.ok(Math.abs(await sum() - waiting - 81.5) < 0.005, 'the job cost less'); assert.equal(await page.getByText('is still awaited and not counted here').count(), 0); await shot(page, 'returns-result');
  await save(page); const job = readJob(await stored(page)), b = job.supply![0].back![0]; assert.deepEqual([b.why, b.lines[0].count, b.expect, b.credit!.amount, b.note], ['over', 1, 90, 81.5, 'Fee 10%, by January 20']);
  if (process.env.SCREENSHOTS) { const f = join(process.env.SCREENSHOTS, 'return.html'); writeFileSync(f, returnHtml(job, job.supply![0], b)); const paper = await page.context().newPage(); await paper.setViewportSize({ width: 820, height: 1060 }); await paper.goto(`file:///${f.replaceAll('\\', '/')}`); await shot(paper, 'return-sheet'); }
});

test('on a phone, in the dark, a broken box is replaced', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' }), { part, one } = await delivered(page, '0');
  await step(page, 'Buying list'); await part.getByRole('button', { name: /Daltile showroom/ }).click(); const back = one.getByRole('region', { name: 'Returns of order 1' }); await back.getByText('Take something back').click(); await back.getByLabel('Why it goes back').selectOption('broken'); await back.getByLabel('What is counted').selectOption('pack'); await back.getByLabel('What you get for it').selectOption('swap'); await back.getByLabel(/^Goes back: /).first().fill('1'); await page.keyboard.press('Enter');
  await back.scrollIntoViewIfNeeded(); await shot(page, 'returns-phone'); await back.getByLabel('Note on the return').scrollIntoViewIfNeeded(); await shot(page, 'returns-phone-2'); await back.getByRole('button', { name: 'Write the return' }).click(); await back.getByText('Being replaced').waitFor(); await part.getByText('Partly here').waitFor(); await back.scrollIntoViewIfNeeded(); await shot(page, 'returns-phone-3');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});
