// The closing file in the real app: what is missing is ticked off as it is filled in, and the paper beside it follows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a shower is closed: lots, water test, photo, spare tile, the last day, and the paper for the client', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), paper = page.frameLocator('iframe[title="Closing file"]'), points = page.getByRole('list', { name: 'Before you hand it over' });
  await page.getByRole('button', { name: /Hill Country shower/ }).first().click(); await step('On site'); await page.getByRole('button', { name: 'Closing file for the client' }).click();
  await page.getByText('Before you hand it over: 1 of 7').waitFor(); await paper.getByText('No water test is recorded.').waitFor(); await shot(page, 'closing-start');
  const lots = page.getByPlaceholder('Lot or shade'); for (let i = 0, n = await lots.count(); i < n; i++) { await lots.nth(i).fill(`L-${i}`); await page.keyboard.press('Enter'); } await points.getByText('Lot and shade numbers are written down').waitFor(); await paper.getByText('L-0', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'It lost water' }).click(); await points.getByText('The last water test lost water').waitFor(); await page.getByRole('group', { name: 'Result' }).getByRole('button', { name: 'The level held' }).click(); await points.getByText('The water test held').waitFor(); await type(page, 'Test hours', '48'); await paper.getByRole('cell', { name: '48 hours', exact: true }).waitFor();
  await page.getByLabel('Leave some of').selectOption({ index: 1 }); await type(page, 'How much', '6 pieces'); await type(page, 'Where it is kept', 'Garage'); await paper.getByText('Garage').waitFor();
  await page.getByRole('button', { name: 'Finished today' }).click(); await page.getByLabel('Your own warranty').fill('Two years on my work.'); await page.getByLabel('Your own warranty').blur(); await paper.getByText('Two years on my work.').waitFor();
  const png = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 400, height: 300 }), pen = c.getContext('2d')!; pen.fillStyle = '#3b6ea5'; pen.fillRect(0, 0, 400, 300); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.getByLabel('Add photos').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }]); await page.getByLabel('What the photo shows').selectOption('waterproofing'); await points.getByText('The waterproofing is photographed').waitFor(); await paper.getByRole('heading', { name: 'Waterproofing', exact: true }).waitFor();
  await page.getByText('Before you hand it over: 6 of 7').waitFor(); const card = page.getByRole('group', { name: 'Schluter-Shower System 10-Year Limited Warranty' }); await card.getByText('In the file', { exact: true }).waitFor(); await card.getByText('What it asks for').click(); await shot(page, 'closing-end'); await card.scrollIntoViewIfNeeded(); await shot(page, 'closing-warranty');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.getByRole('button', { name: 'Print the closing file' }).scrollIntoViewIfNeeded(); await shot(page, 'closing-dark'); await page.getByLabel('Test hours').scrollIntoViewIfNeeded(); await shot(page, 'closing-dark-test');
  await save(page); const { site } = readJob(await stored(page)); assert.deepEqual([site.tests!.map(t => [t.hours, t.tight]), site.spare![0].amount, site.photos[0].stage, site.closing!.promise], [[[48, true]], '6 pieces', 'waterproofing', 'Two years on my work.']);
  await page.getByRole('button', { name: 'Back to On site' }).click(); await page.getByRole('button', { name: 'Print the as-built record' }).waitFor();
});
