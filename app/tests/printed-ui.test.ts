// Cut stone turned into printed tile in the real app, seen on the drawing and in 3D, compared, changed, and turned back without a trace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('the roses are printed instead of cut, and cut again', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), now = async () => { await save(page); return readJob(await stored(page)); };
  await button(/rose wall bath/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' });
  const start = await now(), wall = start.surfaces.find(s => s.id === start.layers.find(l => l.type === 'inlay')!.surface)!; await page.getByRole('button', { name: wall.name }).first().click();
  const made = page.getByLabel('Made as'); await made.waitFor(); await shot(page, 'printed-cut');
  await made.selectOption('printed'); await page.getByText(/is now printed on \d+ tiles/).waitFor(); await page.locator('svg.drawing [data-print] image, svg.drawing [data-print] use').first().waitFor({ state: 'attached' });
  const printed = await now(); assert.equal(printed.prints!.length, 1); assert.ok(printed.artworks![0].from);
  // First in plain colors, then with its veins.
  let kind = ''; for (let i = 0; i < 200 && kind !== 'image/jpeg'; i++) { await page.waitForTimeout(300); kind = await page.evaluate(async () => { const a = document.querySelector('svg.drawing symbol image')?.getAttribute('href'); return a ? (await (await fetch(a)).blob()).type : ''; }); } assert.equal(kind, 'image/jpeg'); await page.waitForTimeout(500); await shot(page, 'printed-drawing');
  await page.getByText('Cut or printed, side by side').click(); await page.getByText(/pieces of stone/).waitFor(); await page.getByText('Cut or printed, side by side').scrollIntoViewIfNeeded(); await shot(page, 'printed-both');
  await button('3D view').click(); await page.waitForFunction(() => { const c = document.querySelector('canvas'); return c?.dataset.drawn && !c.dataset.painting; }, undefined, { timeout: 60000 }); await page.waitForTimeout(1200); await shot(page, 'printed-3d');
  await page.getByLabel('Lines between the pieces').selectOption('off'); assert.equal((await now()).artworks![0].from!.line, null);
  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300); await shot(page, 'printed-phone'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing sticks out at the side'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Made as').selectOption('cut'); await page.getByText(/cut from stone again/).waitFor(); const back = await now(); assert.deepEqual({ ...back, history: [] }, { ...start, history: [] });
});

test('a design of the library is laid as printed tile from the start', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  await button(/rose wall bath/).click(); await page.getByLabel('Layer name').first().waitFor({ state: 'attached' }); await save(page);
  const start = readJob(await stored(page)), bare = start.surfaces.find(s => start.layers.some(l => l.surface === s.id && l.type === 'field') && !start.layers.some(l => l.surface === s.id && l.type === 'inlay'))!;
  await button(bare.name).first().click(); await button('Add inlay').click();
  const library = page.getByRole('dialog', { name: 'Design library' }); await library.locator('[data-design=eight-star-lattice]').click();
  await library.getByLabel('Made as').selectOption('printed'); await library.getByText(/not stone/).first().waitFor(); await shot(page, 'printed-library');
  await library.getByRole('button', { name: 'Place it' }).click(); await page.getByText(/is now printed on \d+ tiles/).waitFor(); await page.locator('svg.drawing [data-print] image, svg.drawing [data-print] use').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(1500); await shot(page, 'printed-start'); await save(page); const now = readJob(await stored(page)); assert.equal(now.prints!.length, 1); assert.ok(now.artworks![0].from); assert.equal(now.layers.filter(l => l.type === 'inlay').length, start.layers.filter(l => l.type === 'inlay').length, 'no cut stone was added');
  await page.getByLabel('Made as').first().selectOption('cut'); await page.getByText(/cut from stone again/).waitFor();
});
