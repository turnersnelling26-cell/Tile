// Entering a tile that comes on sheets in the real app, laying it, and levelling it with the tile beside it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a mosaic sheet is entered, laid by the sheet, bought by the sheet and bedded level', async () => {
  const job = newJob('bath', 'Bath', 'in');
  job.surfaces = [newSurface('floor', 'Bath floor', 'floor', inches(60), inches(48))];
  job.layers = [{ ...newField('field', 'Field', 'floor', 'charcoal-matte-12x24', 'grout-grey') }];
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(15000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.locator('footer').getByText(/move by 50%.*your limit is 33%/).waitFor(); // 24 in tile in running bond
  await type(page, 'Row offset', '33');
  assert.equal(await page.locator('footer').getByText(/your limit is 33%/).count(), 0);

  await tab('Materials'); await tab('Add a tile');
  await type(page, 'Material name', 'Penny square'); await type(page, 'Tile width', '7/8'); await type(page, 'Tile height', '7/8'); await type(page, 'Thickness', '1/4');
  await type(page, 'Out of flat', '1/32');
  await page.getByLabel(/comes mounted on sheets/).check();
  assert.equal(await page.getByLabel('Tiles across a sheet').inputValue(), '12');
  await page.getByText(/One sheet holds 144 tiles, is 11 7\/8 in × 11 7\/8 in and covers 1(\.0+)? sq ft/).waitFor();
  await page.getByLabel('Pack', { exact: true }).selectOption('box'); await type(page, 'Pieces in a pack', '10');
  await type(page, 'Price', '8'); await page.getByLabel('Price is for').selectOption('piece');
  assert.match(await page.getByLabel('Price is for').locator('option:checked').innerText(), /one sheet/);
  await shot(page, 'sheet-material');

  await tab('Drawing'); await tab('Add field tile'); // a panel of 30 x 24 in, in the middle
  const tile = page.getByLabel('Tile', { exact: true }).last();
  await type(page, 'Area width', '30'); await type(page, 'Area height', '24');
  await tile.selectOption((await tile.locator('option', { hasText: 'Penny square' }).getAttribute('value'))!);
  assert.equal(await page.getByLabel('Pattern', { exact: true }).last().inputValue(), 'grid');
  await page.locator('footer').getByText(/sheets, \d+ of them cut/).waitFor();
  assert.ok((await page.locator('path.sheets').getAttribute('d'))!.length > 100);
  await page.locator('footer').getByText(/Field stands 1\/16 in proud of/).waitFor();
  await shot(page, 'sheet-drawing');

  await page.getByRole('button', { name: 'Suggest a start' }).last().click();
  await page.getByRole('button', { name: /whole sheets from the lower left/ }).click(); // 30 x 24 in: two and a half sheets by two, but the gap at its edge takes 1/8 in off the upper ones
  await page.locator('footer').getByText('6 sheets, 4 of them cut').waitFor();
  await shot(page, 'sheet-start');

  await tab('Setting');
  await tab('Bed them all level');
  assert.ok(await page.getByRole('button', { name: 'Bed them all level' }).isDisabled());
  await shot(page, 'sheet-setting');
  await tab('Drawing');
  assert.equal(await page.locator('footer').getByText(/proud of/).count(), 0);
  await tab('Buying list');
  const row = page.locator('tr', { hasText: 'Penny square' });
  assert.match(await row.innerText(), /\d+ sheets[\s\S]*1 box[\s\S]*\$8\.00 per sheet[\s\S]*\$80\.00/);
  await save(page);
  const saved = readJob(await stored(page)), layer = saved.layers[1] as FieldLayer, m = saved.materials.find(x => x.id === layer.material)!;
  assert.deepEqual(m.sheet, { across: 12, up: 12, joint: inches(1 / 8), offset: 0 }); assert.equal(m.spread.bow, inches(1 / 32));
  assert.equal(layer.bed, inches(1 / 8 + 1 / 16)); assert.equal(layer.joint, inches(1 / 8));
});
