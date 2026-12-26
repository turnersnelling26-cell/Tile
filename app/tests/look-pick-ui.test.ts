// A tile mixed in, a grout and an edge trim chosen from their pictures, with real ones from the catalog.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('tile to mix in, grout and trim are chosen by picture, with real ones of the right size from the catalog', async () => {
  const page = await app(); page.setDefaultTimeout(40000);
  await page.getByRole('button', { name: 'Open the entryway floor' }).click();
  const side = page.getByRole('complementary', { name: 'Layout' }), row = (text: string | RegExp) => side.locator('label.row', { hasText: text }).getByRole('button', { name: 'See the choices as pictures' }), pictures = page.getByRole('list', { name: 'Pictures to choose from' }), shelf = page.getByRole('list', { name: 'From the catalog' });
  // By hand: the main tile is 12 x 12 in, so everything offered has to be.
  await side.getByLabel('Mixed in', { exact: true }).selectOption('scatter');
  await row('Mixed in 1').click(); await shelf.getByRole('button').first().waitFor(); await shot(page, 'look-mix');
  assert.ok(await shelf.getByRole('button').count() >= 10);
  const real = shelf.getByRole('button').first(), name = await real.locator('span').evaluate(e => e.firstChild!.textContent!); await real.click(); await pictures.waitFor({ state: 'detached' });
  await row(/^Grout(White|Warm|Charcoal)/).click(); await pictures.getByRole('button', { name: 'Charcoal grout' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Setting', exact: true }).click();
  const edges = page.getByRole('table', { name: 'Edges' }), trims = edges.locator('tr').nth(1).locator('[data-label="Trim or band"]');
  await trims.getByRole('button', { name: 'See the choices as pictures' }).click(); await trims.getByLabel('Search trim').fill('solid brass'); await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="From the catalog"] button')].every(b => /brass/i.test((b as HTMLElement).title))); await shot(page, 'look-trim');
  await shelf.getByRole('button').first().click(); await trims.locator('.strip').waitFor();
  await save(page);
  const job = readJob(await stored(page)), floor = job.layers.find((l): l is FieldLayer => l.type === 'field')!, find = (id: string) => job.materials.find(m => m.id === id)!, main = find(floor.material);
  assert.ok(floor.mix?.type === 'scatter'); const mixed = find(floor.mix.shares[0].material); assert.deepEqual(mixed.size.map(Math.round), main.size.map(Math.round)); assert.ok(mixed.product && mixed.source); assert.ok(mixed.name.includes(name.split(',')[0]), `${mixed.name} / ${name}`);
  assert.equal(find(floor.grout).name, 'Charcoal grout');
  const s = job.surfaces.find(s => s.id === floor.surface)!, strip = find(s.edges.find(e => e.strips.length)!.strips[0]); assert.equal(strip.type, 'strip'); assert.match(strip.name, /brass/i); assert.ok(strip.product && strip.sku);
});
