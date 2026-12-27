// Mosaic sheets chosen from pictures in the real app: penny rounds, pebbles, and octagons that bring their dots.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page, text: string) => page.locator('.picks-list li button').filter({ hasText: text }).first();
const now = async (page: Page) => { await save(page); return readJob(await stored(page)); };

test('a shower floor in penny rounds and in pebbles, and a wall in octagon and dot, each laid by one click', async () => {
  const page = await app(); page.setDefaultTimeout(60000); await page.getByRole('button', { name: /walk-in shower/ }).click(); await button(page, 'Shower floor').click(); await button(page, 'Choose tile from pictures').first().click();
  const lay = async (words: string, name: string, says: RegExp) => { await page.getByLabel('Search tile').fill(words); await card(page, name).click(); await page.locator('header .status').getByText(says).waitFor(); return page.locator('header .status').textContent(); };
  await lay('keystones penny', 'Biscuit', /now in penny rounds/); await shot(page, 'sheets-penny');
  let job = await now(page), l = job.layers.find(l => l.surface === 'shower-floor') as FieldLayer, m = job.materials.find(m => m.id === l.material)!; assert.equal(l.pattern.type, 'round'); assert.equal(m.shape, 'round'); assert.equal(m.maker, 'Daltile');
  await lay('river pebble', 'Earthy Blend', /now in pebbles/); await shot(page, 'sheets-pebble');
  job = await now(page); l = job.layers.find(l => l.surface === 'shower-floor') as FieldLayer; assert.equal(l.pattern.type, 'pebble');
  await button(page, 'Shower back wall').click(); const only = button(page, 'Only here'); if (await only.count()) await only.click();
  const said = await lay('octagon dot', 'Matte White', /now in octagon and dot/); assert.doesNotMatch(said!, /stand-in/); await shot(page, 'sheets-octagon');
  job = await now(page); l = job.layers.find(l => l.surface === 'shower-back-wall') as FieldLayer; const sheet = job.materials.find(x => x.id === l.soldAs)!; m = job.materials.find(x => l.pattern.type === 'octagon-dot' && x.id === l.pattern.others[0])!;
  assert.equal(sheet.type, 'set'); assert.match(sheet.sku!, /^6501OD/); assert.equal(m.size[0], m.size[1]);
  await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click(); await page.getByText('whole sheet', { exact: false }).first().waitFor(); await shot(page, 'sheets-buying');
});

test('the catalog shows each of them in its own pattern', async () => {
  const page = await app(); page.setDefaultTimeout(60000); await page.getByRole('button', { name: /walk-in shower/ }).click(); await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: /find real products/i }).first().click();
  const cards = page.getByRole('list', { name: 'Results' }).getByRole('button'); await cards.first().waitFor(); await page.getByRole('navigation', { name: 'Shelves' }).getByRole('button', { name: /Tile and stone/ }).click();
  for (const words of ['octagon', 'mosaic penny', 'basketweave', 'picket', 'river pebble', 'chevron', 'arabesque', 'windmill', 'cube mosaic']) {
    await page.getByLabel('Search products').fill(words); await page.waitForTimeout(400); await shot(page, `sheets-catalog-${words.replace(' ', '-')}`); assert.ok(await cards.locator('svg path').count() > 5, words);
  }
});
