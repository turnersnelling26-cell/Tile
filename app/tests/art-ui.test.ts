// The design library on the screen, and stone that is cut beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { designSize } from '../src/core/inlayDesign.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored } from './browser.ts';

const open = async (job: Parameters<typeof writeJob>[0]) => {
  const page = await app(); page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  return page;
};

test('designs are found by kind, word, fit and favorite, and a geometric one is drawn to the size of the floor', async () => {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('floor', 'Entry floor', 'floor', inches(80), inches(60))]; job.layers = [newField('field', 'Field', 'floor', 'sand-matte-12x12', 'grout-grey')];
  const page = await open(job);
  await page.getByRole('button', { name: 'Add inlay' }).click();
  const library = page.getByRole('dialog', { name: 'Design library' }), cards = library.locator('.art-card'), kind = (name: RegExp) => library.getByRole('navigation').getByRole('button', { name });
  await library.locator('[data-design=b7-peony-night-drift]').waitFor();
  await shot(page, 'art-library');
  assert.equal(await library.locator('[data-design=koi-pond]').count(), 0, 'rejected by the owner');
  await library.getByLabel('Show those you rejected').check(); await library.locator('[data-design=koi-pond]').waitFor(); await library.getByLabel('Show those you rejected').uncheck();
  await kind(/^Geometric/).click();
  await library.locator('[data-design=twelve-star-court] svg path').first().waitFor({ state: 'attached' });
  await shot(page, 'art-geometric');
  await kind(/^All/).first().click(); await library.getByLabel('Search designs').fill('peony');
  assert.deepEqual([...new Set((await cards.evaluateAll(l => l.map(x => x.getAttribute('data-design')!))).map(i => /peony/.test(i)))], [true]);
  await library.getByRole('button', { name: 'Favorite: Peony night drift' }).click(); await library.getByLabel('Search designs').fill(''); await kind(/^Favorites/).click(); assert.equal(await cards.count(), 1);
  // Kept for all jobs and not with this window.
  await page.waitForFunction(() => Object.values(localStorage).some(v => /tile-favorites[^]*b7-peony-night-drift/.test(v)));
  await kind(/^All/).first().click(); await library.locator('[data-design=eight-star-lattice]').click();
  // By hand: 80 x 60 in less 1/8 in all round.
  assert.equal(await library.getByLabel('Design width').inputValue(), '79 3/4 in'); assert.equal(await library.getByLabel('Design height').inputValue(), '59 3/4 in');
  await shot(page, 'art-chosen');
  await library.getByRole('button', { name: 'Place it' }).click();
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' });
  await shot(page, 'art-placed');
  await save(page);
  const { layers } = readJob(await stored(page)), layer = layers[0] as InlayLayer; assert.equal(layers.length, 1, 'nothing is left of the tile it covers'); assert.equal(layer.design.id, 'eight-star-lattice'); assert.equal(layer.scale, 1); assert.deepEqual(designSize(layer.design), [79.75, 59.75]); assert.equal(layer.joint, inches(1 / 16));
});

test('the screen goes on working while a stone floor is cut', async () => {
  const job = newJob('pan', 'Pan', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), width: inches(72), depth: inches(38.9), drain: { type: 'linear', along: 'back', length: inches(72), width: inches(2.5) } }).surfaces;
  const page = await open(job);
  await page.getByRole('button', { name: 'Shower floor', exact: true }).click();
  const ridges = page.getByRole('button', { name: /^Ridges/ }); await ridges.waitFor();
  // Every gap between two ticks of the page's own clock is time in which it did not answer.
  await page.evaluate(() => { const w = window as any; w.longest = 0; let last = performance.now(); w.ticking = setInterval(() => { const now = performance.now(); w.longest = Math.max(w.longest, now - last); last = now; }, 10); });
  await ridges.click();
  await page.getByText(/^Cutting the stone/).waitFor();
  const waiting = await page.evaluate(() => (window as any).longest);
  await page.locator('[data-layer=floor] path.tiles').first().waitFor({ state: 'attached' });
  assert.equal(await page.getByText(/^Cutting the stone/).count(), 0);
  const longest = await page.evaluate(() => (window as any).longest);
  console.log(`longest the page stood still: ${Math.round(waiting)} ms at the click, ${Math.round(longest)} ms in all`);
  // Cutting this floor takes some seconds here and took a minute before. Generous, because other tests run beside this one.
  assert.ok(longest < 1500, `${longest} ms`);
});

test('a floor for a drain in the middle is chosen by its picture and laid on all four slopes', async () => {
  const job = newJob('mid', 'Mid', 'in');
  job.surfaces = buildShower({ ...newShower('in', 2), width: inches(48), depth: inches(36), drain: { type: 'point', fromLeft: inches(24), fromBack: inches(18), size: inches(4) } }).surfaces;
  const page = await open(job);
  await page.getByRole('button', { name: 'Shower floor, back', exact: true }).click();
  await page.getByRole('button', { name: /^Tide pool/ }).waitFor();
  await shot(page, 'art-center-pick');
  await page.getByRole('button', { name: /^Drain star/ }).click();
  await page.locator('[data-layer=floor] path.tiles').first().waitFor({ state: 'attached' });
  await page.getByText(/^Cutting the stone/).waitFor({ state: 'detached' });
  await shot(page, 'art-center');
  await page.getByRole('button', { name: '3D view' }).click(); await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'art-center-3d');
  await save(page);
  const { layers } = readJob(await stored(page)); assert.equal(new Set(layers.map(l => l.surface)).size, 4); assert.ok(layers.every(l => l.type === 'inlay' && l.design.id === 'drain-star'));
});
