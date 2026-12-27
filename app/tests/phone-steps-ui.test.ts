// Estimate, Install, Cutting, 3D and Client on a phone and an upright tablet that is touched: nothing runs out sideways, nothing lies over a button, every
// button is large enough for a thumb, and what one came for is on the first screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { app, shot } from './browser.ts';

/** What is wrong with the page as it stands: wider than the window, too small to touch, covered by something else, or with its words cut off. */
const wrong = (page: Page) => page.evaluate(() => {
  const said = (e: Element) => `${e.tagName} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}`, bad: string[] = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push(`the page is ${document.documentElement.scrollWidth} wide`);
  for (const e of document.querySelectorAll<HTMLElement>('.stage :is(button, select, input, summary, textarea), .estimate :is(button, select, input, summary, textarea), .client :is(button, select, input, summary, textarea), .editor > header :is(button, input)')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const small = e.matches('input[type=checkbox]') ? e.closest('label') ?? e : e, r = small.getBoundingClientRect(), what = said(e); if (!r.width) continue;
    // What is scrolled away does not count: it is seen as soon as it is scrolled to.
    let box = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, slides = false;
    for (let p = e.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll/.test(c.overflowX + c.overflowY)) { const b = p.getBoundingClientRect(); if (/auto|scroll/.test(c.overflowX) && p.scrollWidth > p.clientWidth) slides = true; box = { left: Math.max(box.left, b.left), top: Math.max(box.top, b.top), right: Math.min(box.right, b.right), bottom: Math.min(box.bottom, b.bottom) }; } }
    if (r.right > innerWidth + 1 && !slides) bad.push(`runs out: ${what}`);
    if (r.height < 39.5 || r.width < 39.5) bad.push(`${Math.round(r.width)} x ${Math.round(r.height)}: ${what}`);
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) bad.push(`words cut off: ${what}`);
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; if (x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
    const top = document.elementFromPoint(x, y); if (top && !small.contains(top) && !top.contains(small)) bad.push(`${said(top)} lies over ${what}`);
  }
  return [...new Set(bad)].slice(0, 8);
});

for (const [width, height] of [[390, 844], [820, 1180]] as const) test(`the steps after the drawing can be used with a thumb at ${width} x ${height}`, async () => {
  const page = await app({ viewport: { width, height }, hasTouch: true, isMobile: true }), phone = width < 600; page.setDefaultTimeout(60000);
  const step = async (name: string) => { await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name, exact: true }).click(); await page.waitForTimeout(500); }, seen = async (name: string) => { assert.deepEqual(await wrong(page), [], name); await shot(page, `steps-${width}-${name}`); };
  const above = async (what: ReturnType<Page['locator']>, name: string) => { const b = await what.boundingBox(); assert.ok(b && b.y >= 0 && b.y + 20 < height && b.x >= 0 && b.x < width, `${name} is on the first screen`); };
  await page.getByRole('button', { name: 'Open the Hill Country shower sample' }).click();

  await step('Estimate'); await seen('estimate-empty'); await page.getByRole('button', { name: 'Start the estimate' }).click();
  await page.getByLabel('Rate: Waterproofing').fill('9.50'); await page.getByLabel('Rate: Waterproofing').press('Tab'); await above(page.locator('.total .sum').last(), 'the total'); await seen('estimate');
  await page.getByRole('button', { name: 'Enter the next rate' }).click(); assert.match(await page.evaluate(() => document.activeElement!.getAttribute('aria-label')!), /^Rate: /);
  if (phone) { assert.equal(await page.locator('iframe').isVisible(), false); await page.getByRole('button', { name: 'The proposal' }).click(); await page.getByRole('button', { name: 'Print the proposal' }).waitFor(); await seen('proposal'); }
  assert.ok((await page.locator('iframe').boundingBox())!.height > 350, 'the proposal can be read');

  await step('Install'); const paper = page.frameLocator('iframe[title="Job package"]'); await paper.getByRole('heading', { name: 'Surfaces' }).waitFor(); await above(page.locator('iframe'), 'the sheet'); await seen('install');
  if (phone) { await page.getByText('More', { exact: true }).click(); await page.getByRole('button', { name: /^Print \d+ labels$/ }).waitFor(); await seen('install-more'); await page.getByText('More', { exact: true }).click(); await page.getByLabel('Go to').selectOption({ index: 2 }); }
  else await page.getByRole('navigation', { name: 'Sheets of the package' }).getByRole('button').nth(2).click();
  // The paper is no wider than its place either, so that nobody reads a sheet from left to right by sliding it.
  await page.waitForTimeout(400); assert.deepEqual(await paper.locator('html').evaluate(e => e.scrollWidth <= e.clientWidth + 1 ? [] : [...e.querySelectorAll('*')].filter(x => !x.closest('svg svg, svg *') && x.getBoundingClientRect().right > e.clientWidth + 1).slice(0, 5).map(x => `${x.outerHTML.slice(0, 90)} ${Math.round(x.getBoundingClientRect().right)} of ${e.clientWidth}`)), [], 'the sheet fits its width'); await seen('sheet');
  await page.getByRole('button', { name: 'Work plan' }).click(); await page.getByLabel('Hours in a day').waitFor(); await seen('plan');

  await step('Cutting'); await above(page.locator('.board-face').first(), 'the first board'); await seen('cutting');
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('button', { name: 'Board cut list' }).click(); await page.waitForTimeout(400); await above(page.getByRole('table', { name: 'Board pieces' }), 'the cut list'); await seen('cut-list');

  await step('3D view'); await page.locator('.room .loading').waitFor({ state: 'hidden' }).catch(() => {}); const room = (await page.locator('.room canvas.live').boundingBox())!; assert.ok(room.width >= (phone ? width : 600) && room.height >= 400, `the room is ${room.width} x ${room.height}`); await seen('3d');
  // On a phone nothing lies over the picture at all.
  if (phone) for (const part of ['.wearing', '.dock', '.panels']) { const b = (await page.locator(`.room > ${part}`).boundingBox())!; assert.ok(b.y + b.height <= room.y + 2 || b.y >= room.y + room.height - 2, `${part} is beside the room`); }

  await step('Client'); if (phone) { await above(page.locator('iframe'), 'the presentation'); await page.getByRole('button', { name: 'What you enter' }).click(); } await page.getByLabel('Client', { exact: true }).waitFor(); await seen('client');
  await page.context().close();
});
