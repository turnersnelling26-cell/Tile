// Making painted tile in the real app: time, spares and cost are typed beside the picture, and the estimate and the work plan follow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('the sample with a painted panel says when to begin, and a new number is brought into the job', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), now = async () => { await save(page); return readJob(await stored(page)); };
  await page.waitForTimeout(500); await shot(page, 'making-start'); await button('Open the painted kitchen sample').click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  const part = page.getByRole('region', { name: 'Picture on the tile: Lemon tree' }), making = part.locator('.making'); await making.scrollIntoViewIfNeeded(); await making.getByText('36 tiles to make').waitFor(); assert.match(await making.innerText(), /Begin by Monday, January 25\. 4 days by hand, then 3 days in the kiln/); assert.equal(await making.getByRole('button', { name: 'Bring the job up to date' }).count(), 0, 'a PC without a kiln leaves the plan of the job alone'); await shot(page, 'making-part');
  await type(page, 'Minutes for one tile', '40'); await making.getByRole('button', { name: 'Bring the job up to date' }).click(); await making.getByText(/The estimate and the work plan have these numbers/).waitFor(); await shot(page, 'making-done');
  // 5 hours and 36 tiles at 40 minutes are 29, at 45 an hour, and 85 for colors.
  const kept = await now(); assert.equal(kept.offer.lines.find(l => l.id.startsWith('made-tile'))!.amount, 1390); assert.equal(kept.prints![0].work!.each, 40);
  await button('Undo').first().click(); await making.getByRole('button', { name: 'Bring the job up to date' }).waitFor();
  await button('Install').click(); await button('Work plan').click(); await page.getByText('Decorated tile, made beforehand').waitFor(); await shot(page, 'making-days');
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing runs past the side of a phone'); await shot(page, 'making-days-phone');
});
