// A new shower with a niche picked ready-made in its form.
import test from 'node:test';
import assert from 'node:assert/strict';
import { liveParts } from '../src/core/amounts.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

test('a ready-made niche is picked in the form of a new shower, stands in the preview and goes onto the buying list', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }); await page.getByRole('button', { name: /Shower/ }).first().click();
  const form = page.getByRole('form', { name: 'Shower' }); await form.waitFor(); await form.getByRole('button', { name: 'Add niche' }).click(); await form.getByRole('button', { name: 'Use a ready-made niche' }).click();
  const maker = form.getByRole('group', { name: 'Ready-made niches of Schluter' }); await maker.waitFor(); await maker.scrollIntoViewIfNeeded(); await shot(page, 'niche-new-pick'); await maker.getByRole('button', { name: /12 x 20/ }).click();
  await form.getByText(/hole in the board is 16 x 24 in/).waitFor(); assert.equal(await form.getByLabel('Niche 1 width').count(), 0); assert.equal(await form.getByLabel('Niche 1 across').inputValue(), '24 in'); await form.getByText('Niche 1', { exact: true }).scrollIntoViewIfNeeded(); await shot(page, 'niche-new');
  // Where its flange does not fit, it cannot be added.
  const from = form.getByLabel('Niche 1 across'); await from.fill('1 in'); await from.press('Tab'); await form.getByText(/flange of Niche 1 runs past the edge/).waitFor(); assert.ok(await form.getByRole('button', { name: /^Add \d+ surfaces/ }).isDisabled()); await from.fill('24 in'); await from.press('Tab');
  await form.getByRole('button', { name: /^Add \d+ surfaces/ }).click(); await form.waitFor({ state: 'detached' }); await save(page);
  const job = readJob(await stored(page)), o = job.surfaces.flatMap(s => s.openings).find(o => o.type === 'niche')!, b = bounds([o.outline]); assert.ok(Math.abs(b.y1 - b.y0 - inches(20)) < 0.1); assert.deepEqual(liveParts(job).filter(p => p.role === 'ready-niche').map(p => [p.sku, p.count]), [['KB 12 SN 305 508 A1', 1]]);
  await page.context().close();
});

test('one press sizes the niche to the joints; undo gives it back, and refusing is remembered', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }); await page.getByRole('button', { name: /Open the Walk-in shower/i }).first().click(); await page.getByRole('button', { name: 'Shower back wall' }).click();
  const line = page.locator('.way-line').filter({ hasText: 'Tile is cut at the niche' }), size = async () => { await save(page); const b = bounds([readJob(await stored(page)).surfaces.flatMap(s => s.openings).find(o => o.type === 'niche')!.outline]); return [b.x1 - b.x0, b.y1 - b.y0].map(v => Math.round(v / 2.54) / 10); };
  await line.getByRole('button', { name: 'What moves' }).click(); await line.getByText(/24 x 12 1\/2 in instead of 24 x 13 in, its middle .* up, at the joints above and below/).waitFor(); await page.waitForTimeout(400); await shot(page, 'niche-around'); await line.getByRole('button', { name: 'Size to the joints' }).click();
  await line.waitFor({ state: 'detached' }); await page.locator('header .status').getByText(/Sized to the joints/).waitFor(); await shot(page, 'niche-around-done'); assert.deepEqual(await size(), [24, 12.5]);
  await page.getByRole('button', { name: 'Undo' }).first().click(); await line.waitFor(); assert.deepEqual(await size(), [24, 13]); await line.getByRole('button', { name: 'Leave the niches as they are' }).click(); await line.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Shower left wall' }).click(); await page.waitForTimeout(900); assert.equal(await line.count(), 0); await page.context().close();
});

test('the second button moves tile and niche together, and nothing round the niche is offered afterwards', async () => {
  for (const [scheme, width, height] of [['light', 1440, 900], ['dark', 390, 844]] as const) {
    const page = await app({ viewport: { width, height }, colorScheme: scheme }); await page.getByRole('button', { name: /Open the Walk-in shower/i }).first().click(); await page.locator('.around-line').count();
    if (width > 1000) await page.getByRole('button', { name: 'Shower back wall' }).click();
    const line = page.locator('.around-line'), both = line.getByRole('button', { name: 'Move tile and niche' }); await both.waitFor(); await page.waitForTimeout(400); await shot(page, `niche-both-folded-${width}`); const low = await line.boundingBox(); assert.ok(low && low.height < (width < 1000 ? 140 : 60), JSON.stringify(low)); await line.getByRole('button', { name: 'What moves' }).click();
    await line.getByText(/the tile goes 8 in to the right; the smallest cut at the ends of the wall stays 4 5\/8 in/).waitFor(); await page.waitForTimeout(400); await shot(page, `niche-both-${width}`);
    const box = await line.boundingBox(); assert.ok(box && box.height < height * 0.45 && box.x >= 0 && box.x + box.width <= width + 1, JSON.stringify(box));
    await both.click(); await line.waitFor({ state: 'detached' }); await page.locator('header .status').getByText(/Tile and niche moved/).waitFor({ state: 'attached' }); await page.waitForTimeout(1200); assert.equal(await line.count(), 0); await shot(page, `niche-both-done-${width}`); await page.context().close();
  }
});
