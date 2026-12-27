// Spacers and leveling clips in the real app: put on the buying list, changed to another system, and taken off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('clips and spacers are chosen under the buying list and counted from the drawing', async () => {
  const page = await app(), part = page.getByRole('region', { name: 'Spacers and leveling clips' }), counted = async () => { await save(page); return readJob(await stored(page)).parts.flatMap(p => p.counts?.tile ? [p.counts.by] : []); };
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click();
  await part.getByRole('button', { name: 'Put them on the list' }).click(); const first = await counted(); assert.ok(first.length > 0 && first.every(x => x === 'spacers'), first.join());
  await part.getByLabel('Leveling clips', { exact: true }).selectOption('rls'); await part.getByLabel('Clips for tile from this length').fill('5 in'); await page.keyboard.press('Enter');
  await page.getByRole('row', { name: /R\.L\.S\. wedges/ }).getByText('Counted from the drawing').waitFor(); assert.ok((await counted()).includes('clips'));
  await part.evaluate(e => e.scrollIntoView()); await shot(page, 'spacing'); await page.getByRole('row', { name: /R\.L\.S\. wedges/ }).evaluate(e => e.scrollIntoView({ block: 'center' })); await shot(page, 'spacing-list');
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await part.evaluate(e => e.scrollIntoView()); await page.waitForTimeout(200); await shot(page, 'spacing-small');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen');
  await part.getByRole('button', { name: 'Take them off the list' }).click(); assert.deepEqual(await counted(), []);
});
