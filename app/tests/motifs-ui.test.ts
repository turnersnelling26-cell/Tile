// A pattern on the face of tile in the real app: on the cards, in the tray, in the drawing, and changed under Materials.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });

test('patterned tile shows its pattern on the card and in the drawing, says whose it is, and is changed in Materials', async () => {
  const page = await app(); page.setDefaultTimeout(30000); await button(page, /kitchen backsplash/).click();
  await button(page, 'Choose from pictures').first().click(); await page.getByLabel('Search tile').fill('Stencil Half Moon'); const card = page.locator('.picks-list li button').filter({ hasText: 'Berry' }).first();
  await card.getByText(/The pattern is ours, of the same kind/).waitFor(); await page.waitForTimeout(500); await shot(page, 'motif-tray');
  await card.click(); await page.locator('header .status').getByText(/Berry/).waitFor(); await page.keyboard.press('Escape'); await shot(page, 'motif-drawing');

  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.locator('button').filter({ hasText: /Berry/ }).first().click();
  const kind = page.getByLabel('Pattern on its face'); assert.equal(await kind.inputValue(), 'half-moon'); await kind.scrollIntoViewIfNeeded(); await shot(page, 'motif-material');
  await kind.selectOption('leaf'); await page.getByLabel('Ground color').fill('#f0e8d8'); await page.getByLabel('Pattern color 1').fill('#2f5d50'); await shot(page, 'motif-leaf');
  await save(page); const m = readJob(await stored(page)).materials.find(m => /Berry/.test(m.name))!; assert.deepEqual([m.motif!.kind, m.motif!.colors.slice(0, 2)], ['leaf', ['#f0e8d8', '#2f5d50']]); assert.ok(m.color !== '#f0e8d8' && m.color !== '#2f5d50', 'its color is the average of both');
  await kind.selectOption('none'); await save(page); const plain = readJob(await stored(page)).materials.find(m => /Berry/.test(m.name))!; assert.deepEqual([plain.motif, plain.color], [undefined, '#f0e8d8']);
});
