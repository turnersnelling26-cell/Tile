// The panels beside the drawing: the few settings of most jobs in sight, the rest folded with a line that says what is in it, and a list of surfaces that can be scanned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

/** As someone sees it who has never opened "All settings". */
const fresh = async (options = {}) => {
  const page = await app({ viewport: { width: 1366, height: 768 }, ...options }); page.setDefaultTimeout(15000);
  await page.addInitScript(() => localStorage.removeItem('tile-all-settings')); await page.reload(); return page;
};

test('a border, an inlay and a surface show few fields, and say what is folded', async () => {
  const page = await fresh(); await page.getByRole('button', { name: /entryway floor sample/ }).click();
  await page.locator('[data-layer=vine-border] path.tiles, [data-layer] path.tiles').first().waitFor({ state: 'attached' });
  const layer = (name: string) => page.locator('aside[aria-label=Layout] > details').filter({ has: page.locator('> summary', { hasText: name }) }), fold = (name: string) => layer(name).locator('> .fine');
  for (const name of ['Vine border', 'Medallion']) { assert.equal(await fold(name).evaluate(e => (e as HTMLDetailsElement).open), false); assert.match(await fold(name).locator('> summary').innerText(), /All settings\s+1\/32 in joint/); }
  assert.ok(await layer('Vine border').getByLabel('Width of the band').isVisible()); assert.ok(await layer('Vine border').getByLabel('In from the edge').isVisible());
  assert.ok(!await layer('Vine border').getByLabel('Border joint').isVisible()); assert.ok(!await layer('Medallion').getByLabel('Middle across').isVisible());
  // Opening one opens those of its kind only, and it is remembered.
  await fold('Medallion').locator('> summary').click(); await layer('Medallion').getByLabel('Middle across').waitFor(); assert.ok(!await layer('Vine border').getByLabel('Border joint').isVisible());
  assert.equal(await page.evaluate(() => localStorage.getItem('tile-all-settings')), 'inlay');
  await fold('Medallion').locator('> summary').press('Enter'); await layer('Medallion').getByLabel('Middle across').waitFor({ state: 'hidden' });
  // A surface: what it is called and what it must stand up to; corners and place are folded.
  const own = page.getByRole('complementary', { name: 'Surfaces' }); assert.ok(await own.getByLabel('Surface name').isVisible()); assert.ok(!await own.getByLabel('Position x').isVisible());
  assert.match(await own.locator('.fine > summary').innerText(), /6 corners, level/);
  // What cannot be laid is said at the layer itself.
  await type(page, 'Width of the band', '50'); await layer('Vine border').locator('> .problem').getByText(/^The band is too wide/).waitFor(); await shot(page, 'folds-problem');
  await page.context().close();
});

test('an area whose sides cross stands open with what is wrong', async () => {
  const page = await fresh(); await page.getByRole('button', { name: /walk-in shower sample/ }).click(); await save(page);
  const job = readJob(await stored(page)), l = job.layers.find(l => l.surface === job.surfaces[0].id)!; if (l.type !== 'field') throw Error('no field');
  const [a, b, c, d] = rect(inches(5), inches(5), inches(20), inches(20)); l.region = [a, c, b, d];
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.reload(); await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByText('The sides of this area cross each other. Move a corner.').waitFor(); assert.ok(await page.getByLabel('Area from left').isVisible());
  await page.context().close();
});

test('13 surfaces can be scanned: size, tile, problems, also closed and for a screen reader', async () => {
  const page = await fresh(); await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  const list = page.locator('.surfaces'), row = (name: string) => list.getByRole('button', { name, exact: true }); assert.equal(await list.locator('li').count(), 13);
  assert.ok((await list.boundingBox())!.height <= 450, 'the list leaves room for the details'); assert.match(await row('Shower floor').innerText(), /White matte 2 in hexagon\s+51 × 42/);
  // The left wall comes with cuts that are too narrow; that is known without opening it.
  await row('Shower left wall').locator('.flag').waitFor(); const told = await row('Shower left wall').evaluate(e => document.getElementById(e.getAttribute('aria-describedby')!)!.textContent!); assert.match(told, /^42 × 91 in\. .+\. \d+ problems?$/);
  const group = list.locator('details > summary'); assert.ok(!await group.locator('.flag').isVisible()); await group.click(); await group.locator('.flag').waitFor(); await group.click();
  // Seen from its own drawing it is the same number.
  await row('Shower left wall').click(); await page.locator('.found').getByText(/^\d+ problem/).waitFor(); assert.equal(await row('Shower left wall').locator('.flag').innerText(), (await page.locator('.found').innerText()).match(/\d+/)![0]);
  await page.context().close();
});

for (const touch of [false, true]) test(`what can be added stands behind one word${touch ? ', large enough for a finger' : ''}`, async () => {
  const page = await fresh(touch ? { viewport: { width: 1024, height: 700 }, hasTouch: true, isMobile: true } : {}); await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  const add = page.getByRole('button', { name: 'Add a surface or space' }), menu = page.getByRole('group', { name: 'What to add' }); assert.equal(await menu.count(), 0);
  await add.click(); const all = await menu.getByRole('button').all(); assert.equal(all.length, 5);
  for (const b of touch ? [add, ...all] : []) { const r = (await b.boundingBox())!; assert.ok(r.height >= 38 && r.width >= 38, `${await b.innerText()} is ${r.width} x ${r.height}`); }
  await all[0].focus(); await page.keyboard.press('Escape'); await menu.waitFor({ state: 'detached' }); assert.ok(await add.evaluate(e => e === document.activeElement));
  // While an outline is drawn, the way out of it stays in sight.
  await add.click(); const draw = menu.getByRole('button', { name: 'Draw outline' }); await draw.click(); assert.equal(await draw.getAttribute('aria-pressed'), 'true'); await draw.click(); await menu.waitFor({ state: 'detached' });
  await add.click(); await menu.getByRole('button', { name: 'Add rectangle' }).click(); assert.equal(await page.getByLabel('Surface name').inputValue(), 'Surface 14');
  await page.context().close();
});

test('on a phone Setting and On site have the page, with the surface in one line', async () => {
  const page = await fresh({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await page.getByRole('button', { name: /walk-in shower sample/ }).click();
  for (const step of ['Setting', 'On site']) {
    await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name: step, exact: true }).click(); const which = page.getByLabel('Surface', { exact: true }); await which.waitFor();
    assert.equal(await page.locator('.surfaces').count(), 0); assert.ok((await page.locator('.stage').boundingBox())!.height > 600, `${step} has the room`); assert.ok((await which.boundingBox())!.height >= 44);
  }
  await page.getByLabel('Surface', { exact: true }).selectOption({ label: 'Shower back wall' }); await page.getByRole('heading', { name: 'Measured on site: Shower back wall' }).waitFor();
  await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name: 'Drawing', exact: true }).click(); await page.locator('.surfaces').getByRole('button', { name: 'Shower back wall' }).waitFor();
  await page.context().close();
});
