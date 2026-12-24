// Real products chosen on screen: found, looked at, put in the place of a stand-in, and listed for buying.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a profile, its corners and a real tile are found on the shelves and go into the job', async () => {
  const job = newJob('bath', 'Bath', 'in');
  job.surfaces = [newSurface('wall', 'Back wall', 'wall', inches(60), inches(80))];
  job.layers = [newField('field', 'Wall tile', 'wall')];
  const page = await app(), shelf = page.getByRole('navigation', { name: 'Shelves' }), cards = page.getByRole('list', { name: 'Results' }).getByRole('button'), detail = page.getByRole('complementary', { name: 'Product' }), now = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(15000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click();

  // The stand-in says that it is one, and leads to the shelf for it.
  await page.getByRole('button', { name: /^White gloss 3 x 6/ }).click();
  await page.getByText('This is a stand-in').waitFor();
  await page.getByRole('button', { name: 'Choose a real product' }).click();
  await cards.first().waitFor(); assert.ok(await cards.count() > 5); await shot(page, 'catalog-tile');
  await page.getByLabel('Search products').fill('subway white');
  await cards.first().click(); await detail.waitFor(); await shot(page, 'catalog-tile-open');
  await detail.getByRole('button', { name: 'Use it for White gloss 3 x 6' }).click();
  let j = await now(), tile = j.materials.find(m => m.id === (j.layers[0] as FieldLayer).material)!;
  assert.equal(tile.id, 'white-gloss-3x6'); assert.ok(tile.product && tile.source.includes('https://') && !tile.verified); assert.equal(j.materials.length, job.materials.length);
  await page.getByText('From the catalog, not yet compared with the real product.').waitFor(); await shot(page, 'catalog-used');

  // A trim by words and height, beside the others.
  await page.getByRole('button', { name: 'Find real products' }).click();
  await shelf.getByRole('button', { name: /Trim and profiles/ }).click();
  await page.getByLabel('Search products').fill('jolly anodized');
  await cards.first().click(); await detail.waitFor();
  await detail.getByRole('group', { name: 'Height' }).getByRole('button', { name: /^3\/8 in/ }).click(); await shot(page, 'catalog-profile');
  await detail.getByRole('button', { name: 'Add to this job' }).click();
  j = await now(); const trim = j.materials.at(-1)!;
  assert.deepEqual([trim.type, trim.maker, trim.thickness, trim.size[0]], ['strip', 'Schluter', 10, 2500]); assert.match(trim.sku!, /^J 100 /);

  // A corner for it is bought by the piece, with its count and price on the list.
  await page.getByRole('button', { name: 'Find real products' }).click();
  await shelf.getByRole('button', { name: /Trim and profiles/ }).click();
  await page.getByLabel('Search products').fill('jolly outside corners');
  await cards.first().click(); await type(page, 'How many', '4'); await type(page, 'Where it goes', 'Window');
  await detail.getByRole('button', { name: 'Add to this job' }).click(); await detail.getByRole('status').getByText('4 pieces in this job').waitFor();
  await page.getByRole('navigation').getByRole('button', { name: 'Buying list', exact: true }).click();
  const row = page.getByRole('row', { name: /JOLLY outside corners/ }); await row.waitFor();
  await row.getByLabel(/^Price: /).fill('2.5'); await page.keyboard.press('Enter'); await row.getByText('$10.00').waitFor(); await shot(page, 'catalog-buying');
  j = await now(); assert.deepEqual([j.parts.length, j.parts[0].count, j.parts[0].price, j.parts[0].note], [1, 4, 2.5, 'Window']);
  await row.getByRole('button', { name: /^Remove/ }).click(); await row.waitFor({ state: 'detached' });

  // Small window: nothing runs off the page.
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.getByRole('navigation').getByRole('button', { name: 'Materials', exact: true }).click(); await page.getByRole('button', { name: 'Find real products' }).click(); await cards.first().click(); await detail.waitFor(); await shot(page, 'catalog-small');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await detail.getByRole('button', { name: 'Close' }).click(); await detail.waitFor({ state: 'detached' });
  await page.getByLabel('Search products').fill('no such thing'); await page.getByText('Nothing here fits').waitFor();
});
