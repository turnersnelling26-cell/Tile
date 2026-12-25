// Was it worth it, in the real app: hours, a receipt and leftovers go in, the hour comes out, and a speed is kept for the next job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('hours, receipts and leftovers say what an hour brought in, and what to keep', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), found = page.getByRole('region', { name: 'Was it worth it' });
  await page.getByRole('button', { name: /kitchen backsplash/ }).first().click(); await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click(); await type(page, 'Rate: Set wall tile', '30');
  await page.getByRole('button', { name: 'How it really went' }).click(); await found.getByText('Write down the first hours').waitFor(); await shot(page, 'result-start');
  await page.getByRole('button', { name: 'Add the hours' }).click(); await page.getByText('Enter how many hours first.').waitFor();
  await page.getByLabel('Work done').selectOption('walls'); await type(page, 'People', '2'); await page.getByLabel('Hours each').fill('6'); await page.getByLabel('Hours each').press('Enter'); await page.getByRole('list', { name: 'Hours' }).getByText('2 × 6 h').waitFor();
  assert.equal(await page.getByLabel('Hours each').inputValue(), '', 'ready for the next entry');
  await page.getByLabel('Work done').selectOption('grout'); await type(page, 'People', '1'); await page.getByLabel('Hours each').fill('3'); await page.getByRole('button', { name: 'Add the hours' }).click();
  await page.getByLabel('Receipt from').fill('Showroom'); await page.getByLabel('Receipt amount').fill('210.50'); await page.getByRole('button', { name: 'Add the receipt' }).click(); await page.getByRole('list', { name: 'Receipts' }).getByText('$210.50').waitFor();
  await type(page, 'An hour has to bring in', '95'); await found.getByText('Kept for all your jobs.').waitFor(); await found.getByRole('table', { name: 'Rates' }).waitFor();
  await page.getByLabel('Something is left of').selectOption({ index: 1 }); await type(page, 'How much is left', '6'); await found.getByRole('table', { name: 'Waste' }).waitFor(); await shot(page, 'result');
  await page.getByRole('button', { name: /^Keep this speed: Set wall tile/ }).click(); await found.getByText('this speed is kept for the next work plan').waitFor(); await page.getByRole('button', { name: /^Keep this speed: Set wall tile/ }).and(page.getByText('Kept', { exact: true })).waitFor();
  await found.getByRole('table', { name: 'Waste' }).scrollIntoViewIfNeeded(); await shot(page, 'result-end');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await found.getByRole('heading').first().scrollIntoViewIfNeeded(); await shot(page, 'result-dark');
  await save(page); const { spent } = readJob(await stored(page)); assert.deepEqual([spent!.hours.map(h => [h.task, h.people, h.hours]), spent!.receipts.map(r => [r.kind, r.from, r.amount]), spent!.left.map(l => [l.count, l.bought])], [[['walls', 2, 6], ['grout', 1, 3]], [['materials', 'Showroom', 210.5]], [[6, null]]]);
  await step('Install'); await page.getByRole('button', { name: 'Work plan' }).click(); assert.notEqual(await page.getByLabel('Time: Set wall tile').inputValue(), '', 'the kept speed starts the next plan');
  await step('On site'); await page.getByRole('button', { name: 'Back to On site' }).click(); await page.getByRole('button', { name: 'Hours, receipts, was it worth it?' }).waitFor();
});
