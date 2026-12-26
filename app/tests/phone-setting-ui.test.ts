// Setting and On site on a phone: every row of their tables is a block of its own, nothing runs out sideways or has to be slid to, and everything that is pressed is large
// enough for a finger.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { app, save, shot, stored, type } from './browser.ts';
import { readJob } from '../src/core/job.ts';

/** What lies past the side of the page, or is too small to press. */
const wrong = (page: Page, page_: string) => page.evaluate(where => {
  const at = document.querySelector(where)!, bad: string[] = []; if (at.scrollWidth > at.clientWidth + 1) bad.push(`the page is ${at.scrollWidth} wide in ${at.clientWidth}`);
  for (const e of at.querySelectorAll<HTMLElement>('*')) {
    const said = `${e.tagName} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}`; if (e.closest('svg') || !e.checkVisibility()) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.right > innerWidth + 1 || r.left < -1) bad.push(`runs out: ${said}`);
    if (!e.matches('button, select, input, summary')) continue;
    const touch = (e.matches('input[type=checkbox], input[type=file]') ? e.closest('label') ?? e : e).getBoundingClientRect(); if (touch.height < 39.5 || touch.width < 39.5) bad.push(`${Math.round(touch.width)} x ${Math.round(touch.height)}: ${said}`);
  }
  return [...new Set(bad)].slice(0, 8);
}, page_);

test('the Setting and On site steps fit a phone', async () => {
  const page = await app({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), step = (name: string) => page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Open the walk-in shower sample' }).click();
  await step('Setting'); const edges = page.getByRole('table', { name: 'Edges' }); await edges.waitFor(); assert.deepEqual(await wrong(page, '.setting'), [], 'Setting');
  // What an edge meets, and its sealant, stand with their headings, and can be chosen.
  assert.match(await edges.locator('tbody tr').first().locator('td').nth(4).evaluate(e => getComputedStyle(e, '::before').content), /Sealant/);
  await page.getByRole('button', { name: 'Add one up' }).click(); assert.deepEqual(await wrong(page, '.setting'), [], 'with a movement joint'); await edges.scrollIntoViewIfNeeded(); await shot(page, 'phone-setting-edges');

  await step('On site'); await page.getByLabel('What was done').fill('Flood test'); await page.locator('.record').getByRole('button', { name: /^Add, for/ }).first().click(); await page.getByLabel('Still to do').fill('Regrout the corner'); await page.locator('.record').getByRole('button', { name: /^Add, for/ }).last().click();
  await page.getByLabel('Add a lot for').selectOption({ index: 1 }); await type(page, 'Widest gap', '1/8'); await page.getByRole('button', { name: 'Add gap' }).click();
  await page.getByLabel('Done: Regrout the corner').check(); assert.deepEqual(await wrong(page, '.record'), [], 'On site');
  await page.getByRole('table', { name: 'Punch list' }).scrollIntoViewIfNeeded(); await shot(page, 'phone-site-punch');
  // In a wide window they are tables again.
  await page.setViewportSize({ width: 1440, height: 900 }); assert.equal(await page.getByRole('table', { name: 'Punch list' }).locator('tr').nth(1).evaluate(e => getComputedStyle(e).display), 'table-row');
  await save(page); const { site } = readJob(await stored(page)); assert.equal(site.work.length, 1); assert.equal(site.lots.length, 1); assert.ok(site.punch[0].done);
  await page.context().close();
});
