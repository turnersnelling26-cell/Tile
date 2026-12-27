// The catalog by color: a swatch or any color brings the nearest tile over all makers, one card for each color, and the tile chosen has that color.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { startedJob } from '../src/core/starter.ts';
import { colorGap } from '../src/core/wear.ts';
import { app, shot, stored, save } from './browser.ts';

test('a tile is chosen by its color', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(20000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(startedJob('color', 'Color', 'in'))); await page.getByRole('button', { name: /^Open/ }).first().click();
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: 'Find real products' }).click();
  const cards = page.getByRole('list', { name: 'Results' }).getByRole('listitem'), by = page.getByRole('group', { name: 'By color' }); await cards.first().waitFor(); assert.equal(await cards.locator('.near').count(), 0);
  await by.getByRole('button', { name: 'Forest', exact: true }).click(); await cards.locator('.near').first().waitFor(); assert.match((await cards.first().locator('.near').textContent())!, /, (the same to the eye|close)$/); await shot(page, 'catalog-color');
  // Words narrow it, and any color may be asked for.
  await page.getByLabel('Search products').fill('glossy hexagon'); await page.waitForTimeout(200); for (const t of await cards.locator('b').allTextContents()) assert.match(t, /gloss|hexagon/i);
  await page.getByLabel('Search products').fill(''); await by.getByLabel('Any color').fill('#255d62'); await cards.first().getByText(/Mystique, the same to the eye/).waitFor(); assert.equal(await by.getByRole('button', { pressed: true }).count(), 0);
  await cards.first().click(); const detail = page.getByRole('complementary').last(); await shot(page, 'catalog-color-open');
  await detail.getByRole('button', { name: /^(Add|Put|Use)/ }).first().click(); await save(page); const tile = readJob(await stored(page)).materials.at(-1)!; assert.match(tile.name, /Mystique/); assert.ok(colorGap(tile.color, '#255d62') < 5);
  // Back to everything, dark and small.
  await page.getByRole('button', { name: 'Find real products' }).click(); await by.getByRole('button', { name: 'Clay', exact: true }).click(); await cards.locator('.near').first().waitFor(); await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await shot(page, 'catalog-color-dark');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await by.getByRole('button', { name: 'Every color' }).click(); await page.waitForFunction(() => !document.querySelector('.cards .near'));
});
