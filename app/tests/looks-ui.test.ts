// The faces of tile in the real app: in the drawing and the catalog, with the words they come from, and put right by the user for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page, text: string) => page.locator('.picks-list li button').filter({ hasText: text }).first();

test('wood runs along the boards in the drawing, and a corrected look is used the next time', async () => {
  const page = await app(); page.setDefaultTimeout(30000); await page.getByRole('button', { name: /kitchen backsplash/ }).click();
  assert.equal(await page.locator('svg.drawing .faces').count(), 0, 'a plain tile stays plain');
  await button(page, 'Choose from pictures').first().click(); await page.getByLabel('Search tile').fill('Emerson Wood Hickory'); await page.locator('.picks-list .laid .faces').first().waitFor();
  await card(page, 'Hickory Pecan').click(); await page.locator('header .status').getByText(/Hickory Pecan/).waitFor();
  const face = page.locator('svg.drawing .faces'); await face.waitFor({ state: 'attached' });
  assert.ok(await face.locator('pattern').count() >= 5); assert.ok((await face.locator('pattern').evaluateAll(all => all.map(p => p.getAttribute('patternTransform')!))).every(t => t.startsWith('rotate(0)') || t.startsWith('rotate(-0)')));
  await shot(page, 'looks-wood');
  // A name without a color says so on the card.
  await page.getByLabel('Search tile').fill('Divinium Zion'); await card(page, 'Zion').getByText(/Its name says no color/).waitFor();

  await page.keyboard.press('Escape'); await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await button(page, 'Find real products').click();
  await page.getByRole('searchbox').first().fill('Divinium Zion'); await page.locator('.cards button').first().click(); const about = page.getByRole('complementary', { name: 'Product' });
  await about.getByText(/no color: a middle tone stands in/).waitFor(); await about.getByText(/not from the maker’s picture/).waitFor(); await shot(page, 'looks-words');
  await about.getByRole('button', { name: 'Add to this job' }).click(); await page.getByLabel('Color', { exact: true }).waitFor();
  await page.getByLabel('Color', { exact: true }).fill('#5a6b52'); await page.getByLabel('Kind of markings').selectOption('layers'); await button(page, 'Save to library').click(); await page.getByText('Saved to your library.').waitFor();
  await save(page); const m = readJob(await stored(page)).materials.find(m => m.name.includes('Zion'))!; assert.deepEqual([m.color, m.marks], ['#5a6b52', 'layers']); assert.notEqual(m.veins.color, '#8a8d90');

  await button(page, 'Find real products').click(); await page.getByRole('searchbox').first().fill('Divinium Zion'); await page.locator('.cards button').first().click();
  await about.getByText('the color and pattern you set for it').waitFor();
});

test('tile that is not flat is shaded by its form in the drawing, and set up in Materials', async () => {
  const page = await app(); page.setDefaultTimeout(30000); await page.getByRole('button', { name: /kitchen backsplash/ }).click(); const tabs = page.getByRole('navigation');
  await tabs.getByRole('button', { name: 'Materials', exact: true }).click();
  const sample = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), laid = sample.layers.find(l => l.type === 'field')!, name = sample.materials.find(m => m.id === laid.material)!.name; await page.getByRole('button', { name }).first().click();
  const height = page.getByLabel('Relief height'); await height.fill('1/16'); await height.press('Enter'); const flat = await page.locator('canvas.face').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByLabel('Kind of relief').selectOption('bevel'); await shot(page, 'looks-bevel');
  assert.notEqual(await page.locator('canvas.face').evaluate((c: HTMLCanvasElement) => c.toDataURL()), flat, 'the face shows its bevel');
  await save(page); const m = readJob(await stored(page)).materials.find(m => m.id === laid.material)!; assert.deepEqual([m.bumps, m.relief], ['bevel', { height: 2.5, spacing: 11 }]);
  await tabs.getByRole('button', { name: 'Drawing', exact: true }).click(); await page.locator('svg.drawing .faces path[shape-rendering]').first().waitFor({ state: 'attached' });
  assert.ok(await page.locator('svg.drawing .faces path[shape-rendering]').count() >= 2, 'light and dark sides'); await shot(page, 'looks-bevel-drawing');
});
