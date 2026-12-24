// Choosing tile, pattern and grout from pictures, on the drawing and in 3D, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page, text: string) => page.locator('.picks-list li button').filter({ hasText: text }).first();
const now = async (page: Page) => { await save(page); return readJob(await stored(page)); };
const open = async () => { const page = await app(); page.setDefaultTimeout(30000); await page.getByRole('button', { name: /walk-in shower/ }).click(); await button(page, 'Shower back wall').click(); return page; };
const field = (l: { type: string }): l is FieldLayer => l.type === 'field';

test('tile, pattern and grout are tried on by pointing and laid by a click, everywhere or only here', async () => {
  const page = await open(), cut = page.locator('.cut[data-end=bottom]').first(), facts = page.locator('footer .facts');
  await button(page, 'Choose tile from pictures').first().click(); await page.locator('.picks').waitFor(); const was = await cut.textContent();
  await page.getByLabel('Search tile').fill('antico 12 x 24'); await card(page, 'Ivory, 12 x 24').hover();
  await facts.getByText(/Antico, Ivory/).waitFor(); // seen on the drawing and counted, but not in the job
  assert.ok(await button(page, 'Undo').isDisabled());
  await page.locator('svg.drawing').hover(); await facts.getByText(/Marble 12 x 24/).waitFor(); assert.equal(await cut.textContent(), was);
  await card(page, 'Ivory, 12 x 24').click(); await page.locator('header .status').getByText('Ivory, 12 x 24 on 10 surfaces.').waitFor(); await shot(page, 'picks-tile');
  let job = await now(page); const tile = job.materials.find(m => m.name.includes('Ivory, 12 x 24'))!;
  assert.ok(tile.sku && tile.product); assert.equal(job.layers.filter(l => field(l) && l.material === tile.id).length, 10);

  await button(page, 'Pattern').click(); await button(page, 'Only here').click(); await card(page, 'Herringbone').click(); await page.locator('header .status').getByText(/Herringbone on Shower back wall/).waitFor();
  job = await now(page); assert.deepEqual(job.layers.filter(l => field(l) && l.pattern.type === 'herringbone').map(l => l.surface), ['shower-back-wall']);
  await button(page, 'Grout').click(); await page.getByRole('heading', { name: 'Blends in' }).waitFor(); await card(page, '#').click(); await shot(page, 'picks-grout');
  job = await now(page); const l = job.layers.find(l => l.surface === 'shower-back-wall') as FieldLayer; assert.ok(job.materials.find(m => m.id === l.grout)!.product);
  await button(page, 'Undo').click(); await button(page, 'Undo').click(); await button(page, 'Undo').click(); assert.ok(await button(page, 'Undo').isDisabled(), 'three choices, three steps');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.picks').count(), 0);
});

test('tile that its source rules out for the place is hidden until asked for', async () => {
  const page = await open(); await button(page, 'Shower floor').click(); await button(page, 'Choose tile from pictures').first().click();
  await page.getByLabel('Search tile').fill('rittenhouse'); await page.getByText('Nothing here fits.', { exact: false }).waitFor();
  await page.getByLabel(/Only what suits/).uncheck(); await card(page, 'Arctic White, 3 x 6').getByText(/Not for floors/).waitFor();
});

test('in 3D a surface is chosen by a click, tried on and changed there; a drag only turns the view', async () => {
  const page = await open(), canvas = page.locator('canvas.live'), name = page.locator('.wearing > b');
  await page.getByRole('navigation').getByRole('button', { name: '3D view' }).click(); await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('canvas.live')?.dataset.drawn) > 0);
  await page.getByRole('button', { name: 'From the entrance', exact: true }).click(); await page.waitForTimeout(300);
  const box = (await canvas.boundingBox())!, at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.click(...at(0.15, 0.72)); await name.getByText('Shower left wall').waitFor(); assert.equal(await button(page, 'Shower left wall').getAttribute('aria-pressed'), 'true');
  await page.mouse.move(...at(0.5, 0.45)); await page.mouse.down(); await page.mouse.move(...at(0.55, 0.45), { steps: 4 }); await page.mouse.up(); assert.equal(await name.textContent(), 'Shower left wall');
  await page.getByRole('button', { name: 'From the entrance', exact: true }).click();
  await button(page, 'Shower back wall').click(); await page.locator('.wearing').getByRole('button', { name: 'Choose tile from pictures' }).click();
  await page.getByLabel('Search tile').fill('antico 12 x 24'); await page.waitForTimeout(300); const drawn = await canvas.getAttribute('data-drawn');
  await card(page, 'Ivory, 12 x 24').hover(); await page.waitForFunction(n => document.querySelector<HTMLElement>('canvas.live')!.dataset.drawn !== n, drawn); await shot(page, 'picks-3d');
  await card(page, 'Ivory, 12 x 24').click(); assert.equal((await now(page)).layers.filter(l => field(l) && l.name.startsWith('Antico')).length, 10);
});

test('a bare wall gets its first tile from the pictures, with the grout of the job nearest to it', async () => {
  const page = await app(); page.setDefaultTimeout(30000); await page.getByRole('button', { name: /Another shape/ }).click(); await button(page, 'Add rectangle').click();
  await button(page, 'Choose tile').click(); assert.ok(await button(page, 'Grout').isDisabled());
  await page.getByLabel('Search tile').fill('8 x 48 ash'); await card(page, 'Ash, 8 x 48').click(); await page.locator('header .status').getByText(/8 x 48 on Surface 1/).waitFor();
  const job = await now(page), [l] = job.layers as FieldLayer[], long = job.materials.find(m => m.id === l.material)!; assert.equal(job.layers.length, 1); assert.match(long.name, /Ash, 8 x 48/); assert.deepEqual(l.pattern, { type: 'running-bond', offset: job.rules.longOffset });
  await page.locator('.cut[data-end=left]').first().waitFor();
});
