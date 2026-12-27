// A scrolling vine for a large wall is drawn beside the screen: the page goes on, and an answer nobody waits for anymore is not shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designSize } from '../src/core/inlayDesign.ts';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const open = async () => {
  const job = newJob('vines', 'Vines', 'in'); job.surfaces = [newSurface('wall', 'Feature wall', 'wall', inches(140), inches(96))];
  const page = await app(); page.setDefaultTimeout(90000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: 'Add inlay' }).click();
  const library = page.getByRole('dialog', { name: 'Design library' }), chosen = library.getByLabel('Chosen design');
  await library.locator('[data-design=vine-blue-court] img').waitFor();
  return { page, library, chosen, place: library.getByRole('button', { name: 'Place it' }), path: () => chosen.locator('.art-large svg path').last().getAttribute('d') };
};

test('the page stays alive while a vine is drawn for a large wall', async () => {
  const { page, library, chosen, place, path } = await open();
  await page.evaluate(() => { const w = window as any; w.longest = 0; let last = performance.now(); const tick = (now: number) => { w.longest = Math.max(w.longest, now - last); last = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const longest = () => page.evaluate(() => { const w = window as any, n = w.longest as number; w.longest = 0; return Math.round(n); });
  await longest(); let from = Date.now();
  await library.locator('[data-design=vine-blue-court]').click();
  await chosen.getByText('Drawing…').waitFor(); assert.ok(await place.isDisabled()); assert.equal(await chosen.locator('img').count(), 1, 'its small picture stands there'); await shot(page, 'art-drawing');
  await chosen.locator('svg path').first().waitFor({ state: 'attached' }); const took = Date.now() - from, first = await longest();
  assert.equal(await chosen.getByText('Drawing…').count(), 0); await library.getByText('1 of 9').waitFor(); assert.ok(await place.isEnabled());
  const one = await path(); from = Date.now(); await longest();
  await library.getByRole('button', { name: 'Draw it another way' }).click();
  await chosen.getByText('Drawing…').waitFor(); assert.ok(await place.isDisabled()); assert.equal(await path(), one, 'the last drawing stays until the next is there'); await shot(page, 'art-drawing-again');
  await library.getByText('2 of 9').waitFor(); assert.notEqual(await path(), one); const again = await longest();
  console.log(`drawn in ${took} and ${Date.now() - from} ms; longest between two frames ${first} and ${again} ms`);
  assert.ok(Math.max(first, again) < 500, `${first} and ${again} ms`);
});

test('what was asked for last is shown, what was drawn once is there at once, and it is placed as drawn', async () => {
  const { page, library, chosen, place, path } = await open();
  await library.locator('[data-design=twelve-star-court]').click(); await chosen.locator('svg path').first().waitFor({ state: 'attached' }); const star = await path();
  // Left before it is ready: a vine, and then a star again.
  await library.locator('[data-design=vine-rose-mist]').click(); await chosen.getByText('Drawing…').waitFor();
  await library.locator('[data-design=twelve-star-court]').click(); await chosen.getByText('Drawing…').waitFor({ state: 'detached', timeout: 1000 }); assert.equal(await path(), star);
  await library.locator('[data-design=eight-star-lattice]').click(); await place.click({ timeout: 60000 });
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' }); await save(page);
  const layer = readJob(await stored(page)).layers[0] as InlayLayer; assert.equal(layer.design.id, 'eight-star-lattice'); assert.deepEqual(designSize(layer.design), [139.75, 95.75]);
});

test('without a worker the page draws it itself', async () => {
  const { page, library, place } = await open();
  await page.evaluate(() => { (window as any).Worker = class { constructor() { throw new Error('none here'); } }; });
  await library.locator('[data-design=eight-star-lattice]').click(); await place.click({ timeout: 60000 });
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Add inlay' }).click(); await library.locator('[data-design=vine-blue-court]').click();
  // Too small for it: the reason is shown as before, and it cannot be placed.
  await library.getByLabel('Design width').fill('20'); await page.keyboard.press('Enter');
  await library.getByText(/needs at least 30 x 30 in/).waitFor(); assert.ok(await place.isDisabled()); assert.equal(await library.getByLabel('Chosen design').locator('svg').count(), 0);
});
