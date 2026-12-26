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
