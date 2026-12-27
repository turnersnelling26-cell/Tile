// Tile, pattern and grout side by side over the whole window: marked on their pictures, seen up close to one scale or in the room, laid by one press.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const now = async (page: Page) => { await save(page); return readJob(await stored(page)); };
const open = async (options = {}) => { const page = await app(options); page.setDefaultTimeout(60000); await page.getByRole('button', { name: /walk-in shower/ }).click(); return page; };
const sides = (page: Page) => page.locator('.lineup > ul > li');

test('three tiles are marked, stand side by side to one scale with size and price, and one press lays the chosen one', async () => {
  const page = await open(); await button(page, 'Shower back wall').click(); await button(page, 'Choose tile from pictures').first().click(); await page.getByText('on a picture: compare side by side').waitFor();
  await button(page, 'Compare Charcoal matte 12 x 24').click(); await button(page, 'Compare White matte 2 in hexagon').click();
  // What is marked stays while something else is searched for.
  await page.getByLabel('Search tile').fill('antico 12 x 24'); await page.getByRole('button', { name: /^Compare Ivory, 12 x 24/ }).first().click(); assert.ok(await button(page, 'Undo').isDisabled(), 'marking changes nothing');
  await button(page, 'Compare 3').click(); assert.equal(await sides(page).count(), 3); await sides(page).nth(2).locator('svg.laid path').first().waitFor(); await shot(page, 'beside-tile');
  assert.match(await sides(page).nth(0).innerText(), /\$5\.50 per sq ft/); assert.match(await sides(page).nth(2).innerText(), /Not known yet/);
  const boxes = await page.locator('.side-picture').evaluateAll(l => l.map(e => { const b = e.getBoundingClientRect(); return [b.y, b.width, b.height].map(Math.round).join(); })), views = await page.locator('.side-picture svg').evaluateAll(l => l.map(e => e.getAttribute('viewBox')));
  assert.equal(new Set(boxes).size, 1, boxes.join(' ')); assert.equal(new Set(views).size, 1, 'one scale'); assert.ok(Number(boxes[0].split(',')[2]) > 350, 'large');
  await page.keyboard.press('3'); assert.equal(await sides(page).count(), 3); assert.ok(await page.locator('.picks').count(), 'keys do not reach the app behind it');
  await sides(page).nth(2).getByRole('button', { name: 'Use this tile' }).click(); await page.locator('header .status').getByText(/Ivory, 12 x 24 on 10 surfaces/).waitFor(); assert.equal(await page.locator('.lineup').count(), 0);
  const job = await now(page), ivory = job.materials.find(m => m.name.includes('Ivory, 12 x 24'))!; assert.ok(ivory.product); assert.equal(job.layers.filter(l => l.type === 'field' && l.material === ivory.id).length, 10);
  // It is known again as what is laid, though it came from the shelf when it was marked.
  await button(page, 'Compare 3').click(); assert.equal(await page.locator('.lineup li[data-now]').count(), 1); await sides(page).nth(2).getByText('Laid now').waitFor();
  await page.getByRole('button', { name: 'Take White matte 2 in hexagon away' }).click(); assert.equal(await sides(page).count(), 2);
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.lineup').count(), 0); assert.equal(await page.locator('.picks').count(), 1, 'Escape closes one thing at a time');
});

test('one marked grout or pattern is compared with what is laid, also in the room; no more than four fit', async () => {
  const page = await open(); await button(page, 'Shower back wall').click(); await button(page, 'Choose grout from pictures').first().click(); await page.getByRole('heading', { name: 'Blends in' }).waitFor();
  await page.getByLabel('Search grout').fill('charcoal'); await page.getByRole('button', { name: /^Compare .*Charcoal/ }).first().click(); await button(page, 'Compare with what is laid').click(); assert.equal(await sides(page).count(), 2); await sides(page).nth(0).getByText('Laid now').waitFor();
  await button(page, 'In the room').click(); await page.locator('.side-picture img').nth(1).waitFor(); await shot(page, 'beside-room');
  const [a, b] = await page.locator('.side-picture img').evaluateAll(l => l.map(e => (e as HTMLImageElement).src)); assert.notEqual(a, b, 'the grout shows');
  await button(page, 'Use this grout').click(); const job = await now(page), l = job.layers.find(l => l.surface === 'shower-back-wall') as FieldLayer; assert.match(job.materials.find(m => m.id === l.grout)!.name, /Charcoal/);
  await button(page, 'Pattern').click(); for (const p of ['Herringbone', 'Basketweave', 'Grid']) if (await page.getByRole('button', { name: new RegExp(`^Compare ${p}`) }).count()) await page.getByRole('button', { name: new RegExp(`^Compare ${p}`) }).first().click();
  while (await page.locator('.put-beside[aria-pressed=true]').count() < 4) await page.locator('.put-beside[aria-pressed=false]').first().click();
  assert.equal(await page.locator('.put-beside:visible:not([aria-pressed=true])').count(), 0); await button(page, 'Compare 4').click(); assert.equal(await sides(page).count(), 4); await shot(page, 'beside-pattern');
});

test('on a phone the drawing and the pictures share the screen, and the comparison fits its width', async () => {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await button(page, 'Choose tile from pictures').first().click(); await page.locator('.put-beside').nth(3).waitFor(); await shot(page, 'beside-phone-tray');
  const list = (await page.locator('.picks-list').boundingBox())!, board = (await page.locator('.board').boundingBox())!; assert.ok(list.height > 150, `${list.height}`); assert.ok(board.height > 150, `${board.height}`);
  await page.locator('.put-beside').nth(1).click(); await page.locator('.put-beside').nth(2).click(); await page.getByRole('button', { name: /^Compare 2$/ }).click(); await shot(page, 'beside-phone');
  assert.ok(await page.locator('.lineup').evaluate(e => e.scrollWidth <= e.clientWidth)); await page.getByRole('button', { name: 'Use this tile' }).first().click(); assert.equal(await page.locator('.lineup').count(), 0);
});
