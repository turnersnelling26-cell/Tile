import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

const tab = (page: Awaited<ReturnType<typeof app>>, name: string) => page.getByRole('button', { name, exact: true }).click();

test('a tile entered by the user is laid out, marked until it is checked, and used again in another job', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Shower');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await page.getByLabel('Surface kind').selectOption('floor');
  await page.getByLabel(/Gets wet/).check();
  await tab(page, 'Materials');
  await tab(page, 'Add a tile');
  const lists = page.getByRole('region', { name: 'Material lists' }), form = page.getByRole('region', { name: 'Material', exact: true });
  await type(page, 'Material name', 'Slate 8 x 8');
  await type(page, 'Tile width', '7 7/8');
  await type(page, 'Tile height', '7 7/8');
  await type(page, 'Thickness', '3/8');
  await page.getByLabel('Wet areas').selectOption('no');
  await page.getByLabel('Floors').selectOption('yes');
  await type(page, 'Pieces in a pack', '25');
  await type(page, 'Pack covers', '11.11 sq ft');
  await type(page, 'Price', '$4.99');
  assert.equal(await page.getByLabel('Price is for').inputValue(), 'sqft');
  await type(page, 'Pieces in a pack', '2.5');
  assert.equal(await page.getByLabel('Pieces in a pack').getAttribute('aria-invalid'), 'true');
  await type(page, 'Pieces in a pack', '25');

  await tab(page, 'Drawing');
  await page.getByRole('button', { name: 'Add field tile' }).click();
  const id = await page.getByLabel('Tile', { exact: true }).locator('option', { hasText: 'Slate 8 x 8 (not checked)' }).getAttribute('value');
  await page.getByLabel('Tile', { exact: true }).selectOption(id!);
  await tab(page, 'Drawing');
  await page.getByText('Slate 8 x 8 is marked as not suitable for wet areas.').waitFor();
  await page.getByText(/Not checked against the real product: .*Slate 8 x 8/).waitFor();
  await shot(page, 'unsuitable');

  // Checking it needs a source, and a later change of size undoes the check.
  await tab(page, 'Materials');
  const tick = page.getByLabel(/I checked these values/);
  assert.ok(await tick.isDisabled());
  await type(page, 'Source', 'Measured ten tiles');
  await tick.check();
  await type(page, 'Thickness', '5/16');
  assert.ok(!await tick.isChecked());
  await tick.check();
  assert.equal(await lists.locator('li', { hasText: 'Slate 8 x 8' }).getByText('Not checked').count(), 0);
  assert.ok(await page.getByRole('button', { name: 'Remove from job' }).isDisabled());
  await page.getByLabel('Shape').selectOption('hexagon');
  await page.getByText(/lays this in a running bond pattern/).waitFor();
  assert.equal(await page.getByLabel('Shape').inputValue(), 'rectangle');
  await tab(page, 'Save to library');
  await form.getByText('Saved in your library').waitFor();
  await shot(page, 'materials');

  await tab(page, 'Buying list');
  const row = page.locator('tbody tr', { hasText: 'Slate 8 x 8' });
  await save(page);
  const job = readJob(await stored(page)), m = job.materials.find(x => x.id === id)!;
  assert.deepEqual([m.size, m.thickness, m.verified, m.price], [[inches(7.875), inches(7.875)], inches(5 / 16), true, { amount: 4.99, per: 'sqft' }]);
  const { pieces } = layoutSurface(job, 'surface').layers[0];
  assert.ok(pieces.some(p => !p.cut && Math.abs(p.area - inches(7.875) ** 2) < 0.01), 'whole tiles of the entered size');
  const tiles = new Set(pieces.map(p => p.tile)).size, boxes = Math.ceil(+(tiles * 1.1).toFixed(6) / 25);
  assert.match(await row.innerText(), new RegExp(`${boxes} boxes`));
  assert.ok((await row.innerText()).includes(`$${(Math.round(boxes * 11.11 * 4.99 * 100) / 100).toFixed(2)}`), await row.innerText());
  assert.equal(Math.round(m.pack.area! / SQFT_MM2 * 100), 1111);
  await shot(page, 'buying');

  // A new job in the same browser has the library.
  await page.reload();
  await page.getByLabel('Job name').fill('Second');
  await page.getByRole('button', { name: 'Create job' }).click();
  await tab(page, 'Materials');
  await page.getByRole('list', { name: 'Library' }).getByRole('button', { name: 'Add to job' }).click();
  await page.getByText('In this job', { exact: true }).last().waitFor();
  await type(page, 'Price', '6');
  await page.getByRole('button', { name: 'Update the job' }).waitFor();
  await page.getByRole('button', { name: 'Replace “Slate 8 x 8” in the library' }).click();
  await form.getByText('Saved in your library').waitFor();
  await page.evaluate(() => { (window as any).pickName = 'second.json'; });
  await save(page);
  const again = readJob(await stored(page, 'second.json')).materials.find(x => x.id === id)!;
  assert.deepEqual(again, { ...m, price: { amount: 6, per: 'sqft' } });
});

test('the library can be filled from an earlier job, and a damaged one is kept', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await save(page);
  await tab(page, 'Materials');
  await tab(page, 'Add from a file');
  await page.getByText("12 of the file's 12 materials were added.").waitFor();
  await tab(page, 'Add from a file');
  await page.getByText("0 of the file's 12 materials were added.").waitFor();
  await page.evaluate(() => localStorage.setItem('tile-materials', '{"kind":"tile-materials","oops":1}'));
  await tab(page, 'Drawing');
  await tab(page, 'Materials');
  await page.getByText(/Your library could not be read, and was left as it is/).waitFor();
  await tab(page, 'Save to library');
  await page.getByText(/The library was not changed/).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('tile-materials')), '{"kind":"tile-materials","oops":1}');
  const [copy] = await Promise.all([page.waitForEvent('download'), tab(page, 'Save a copy and start again')]);
  assert.equal(copy.suggestedFilename(), 'tile-materials-unreadable.json');
});
