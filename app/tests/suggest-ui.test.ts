// Suggested designs in the real app: four of them for a bare shower, one is taken; then others are asked for beside it and kept to compare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from '../src/core/choices.ts';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('a bare shower gets four designs, one is laid, and another is kept beside it', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), cards = page.locator('.ideas-list article:not(.waiting)');
  const ready = async () => { await page.waitForFunction(() => document.querySelectorAll('.ideas-list .scene img').length === 4, null, { timeout: 60000 }); await page.waitForTimeout(400); };
  await button(/^New shower|^Shower/).first().click();
  await button(/^Add \d+ surfaces/).click();
  await button('Suggest designs').click(); await page.getByRole('heading', { name: 'Suggested designs' }).waitFor();
  await ready(); assert.equal(await cards.count(), 4); await shot(page, 'suggest');
  const heads = await cards.locator('h2').allTextContents(); assert.equal(new Set(heads).size, 4);
  await page.locator('.choices-page').evaluate(e => e.scrollTo(0, 560)); await shot(page, 'suggest-lower');
  // Others, and in blue: every wall tile is another.
  await page.locator('.choices-page').evaluate(e => e.scrollTo(0, 0));
  await button('Blue').click(); await ready(); await shot(page, 'suggest-blue');
  const name = (await cards.locator('h2').first().textContent())!, first = (await cards.first().locator('li b').first().textContent())!;
  await cards.first().getByRole('button', { name: 'Use this design' }).click();
  await page.locator('header .status').getByText(`${name} is laid`).waitFor(); await shot(page, 'suggest-laid');
  // Now something is laid, so the next one goes beside it.
  await button('Compare designs').click(); await button('Suggest designs').click(); await ready();
  await cards.nth(1).getByRole('button', { name: 'Add as a design' }).click(); await button('Design B').waitFor();
  assert.equal(await cards.count(), 4, 'the others stay to choose from');
  await button('Compare the designs').click(); await page.getByRole('article', { name: /^B\./ }).waitFor(); await page.waitForFunction(() => document.querySelectorAll('.shown-as img').length === 2); await shot(page, 'suggest-compare');
  await save(page);
  const list = designs(readJob(await stored(page)));
  assert.equal(list.length, 2); assert.ok(list[1].open && list[1].note);
  for (const d of list) for (const s of d.job.surfaces) assert.ok(d.job.layers.some(l => l.surface === s.id), `${d.letter}: ${s.name} has tile`);
  assert.ok(list[0].job.materials.some(m => m.sku && first.includes(m.sku)));
});

test('dark, on a small window, with the floor left as it is', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/marble bathroom/i).first().click(); await button('Compare designs').click(); await button('Suggest designs').click();
  await page.getByLabel('Floor', { exact: true }).uncheck(); await button('Natural').click();
  await page.waitForFunction(() => document.querySelectorAll('.ideas-list .scene img').length === 4, null, { timeout: 60000 }); await page.waitForTimeout(400); await shot(page, 'suggest-dark');
  assert.equal(await page.locator('.ideas-list li small', { hasText: /^Floor$/ }).count(), 0); assert.ok(await page.locator('.ideas-list li small', { hasText: /^Shower floor$/ }).count());
});
