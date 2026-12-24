// The Estimate step in the real app: from the drawing to a priced proposal, and the rates kept for the next job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a shower is priced from its drawing, and the next job starts with the same rates', async () => {
  const page = await app(), step = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: /walk-in shower/ }).click();
  await step('Estimate');
  const paper = page.frameLocator('iframe[title="Proposal"]');
  await paper.getByText('Accepted').waitFor();
  await page.getByRole('button', { name: 'Start the estimate' }).click();
  await shot(page, 'estimate-start');
  await type(page, 'Rate: Set wall tile', '22'); await type(page, 'Rate: Set shower floor tile', '35'); await type(page, 'Rate: Tear out and haul away', '900');
  await type(page, 'How much: Prep walls and floor', '6'); await type(page, 'Rate: Prep walls and floor', '65');
  await type(page, 'Rate: Waterproofing', '9.50'); await type(page, 'Rate: Build and tile niches', '275'); await page.getByLabel('Option: Build and tile niches').check();
  await type(page, 'Added to materials', '20'); await type(page, 'Tax', '8.25'); await type(page, 'Due when agreed', '40');
  await page.getByLabel('Your business').fill('Hill Country Tile\n555 0100'); await page.getByLabel('Not included').fill('Plumbing, glass, painting');
  await page.getByLabel('Conditions').fill('The rest is due when the work is done.'); await page.getByLabel('Conditions').blur();
  await paper.getByText('6 hours').waitFor(); await paper.getByText('You can add').waitFor(); await paper.getByText('Hill Country Tile').waitFor();
  await shot(page, 'estimate');
  await page.getByRole('button', { name: 'Keep as my usual rates and conditions' }).click(); await page.getByText(/^Kept\./).waitFor();
  await save(page);
  const { offer } = readJob(await stored(page));
  assert.deepEqual([offer.markupPercent, offer.taxPercent, offer.showPrice, offer.labor.find(l => l.of === 'niches')!.optional], [20, 8.25, true, true]);
  // The rates are there for another job; the conditions too.
  await page.reload();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click();
  assert.equal(await page.getByLabel('Rate: Set wall tile').inputValue(), '$22.00'); assert.equal(await page.getByLabel('Tax', { exact: true }).inputValue(), '8.25%');
  await paper.getByText('Hill Country Tile').waitFor();
});
