// Moving the tile on the drawing, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { cutAt, repeatOf, roomBox, type End } from '../src/core/place.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('tile is dragged, nudged and set by the cut wanted, with the cuts always in sight', async () => {
  const page = await app();
  await page.getByLabel('Job name').fill('Tub wall');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await type(page, 'Corner 2 across', `5'`); await type(page, 'Corner 3 across', `5'`);
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Pattern', { exact: true }).selectOption('grid');
  const cut = (end: End) => page.locator(`.cut[data-end=${end}]`).textContent(), now = async () => { await save(page); const job = readJob(await stored(page)), layer = job.layers[0] as FieldLayer, r = repeatOf(job, layer)!, b = roomBox(layoutSurface(job, job.surfaces[0].id).layers[0].room)!; return { layer, at: (e: End) => cutAt(r, b, e) }; };
  assert.match((await cut('left'))!, /Full tile|in$/);
  await page.getByRole('button', { name: 'Move tile', exact: true }).click();
  await type(page, 'Left cut', '4 1/2');
  assert.equal(await cut('left'), '4 1/2 in');
  assert.ok(Math.abs((await now()).at('left') - inches(4.5)) < 1e-6);
  await page.getByRole('button', { name: 'Side to side: tile in the middle' }).click();
  assert.equal(await cut('left'), await cut('right'));
  assert.equal(await page.getByRole('button', { name: 'Side to side: tile in the middle' }).getAttribute('aria-pressed'), 'true');
  await shot(page, 'place-middle');

  // The arrow keys move it by 1/8 in, and dragging shows the cuts on the way: one step to undo each.
  const before = (await now()).layer.origin;
  await page.locator('svg.drawing').hover(); await page.locator('.pick-tool button').last().focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await now()).layer.origin[0] - before[0] - inches(1 / 8)) < 1e-6);
  const box = (await page.locator('svg.drawing').boundingBox())!, x = box.x + box.width / 2, y = box.y + box.height / 2, was = await cut('left');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 17, y + 3, { steps: 4 });
  await shot(page, 'place-drag');
  assert.notEqual(await cut('left'), was, 'the size follows while dragging'); const live = await cut('left');
  await page.mouse.up();
  assert.equal(await cut('left'), live, 'and stays when let go');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await cut('left'), was);
  // With the other tool a drag moves the view, not the tile.
  await page.locator('.pick-tool button').first().focus(); await page.keyboard.press('v'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y); await page.mouse.up();
  assert.equal(await page.getByRole('toolbar', { name: 'Move the tile' }).count(), 0);
  assert.equal(await cut('left'), was); assert.ok(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'nothing to save');
});

test('on the shower the tile runs on round the corners, and small cuts stand out', async () => {
  const page = await app();
  await page.getByRole('button', { name: /walk-in shower/ }).click();
  await page.getByRole('button', { name: /back wall/i }).click();
  await page.keyboard.press('m');
  await shot(page, 'place-shower');
  const small = await page.locator('.cut.small').count(), start = await page.getByLabel('Start across').inputValue();
  await page.getByLabel('Whole tile beside').selectOption({ label: 'Below Niche 1' });
  assert.equal(await page.locator('.cut[data-opening][data-end=top]').textContent(), 'Full tile');
  await shot(page, 'place-niche'); await page.getByRole('button', { name: 'Undo' }).click();
  // The other way round: the niche goes to the tile, and its inside goes along.
  const niche = () => page.locator('path.opening').first().getAttribute('d'), stood = await niche(), first = await page.getByLabel('Start up').inputValue();
  await page.getByLabel('Whole tile beside').selectOption({ label: 'Move Niche 1 up or down to a joint' });
  await page.getByText(/Niche 1 moved .* in (up|down)\. Check that the framing/).waitFor();
  assert.notEqual(await niche(), stood); assert.equal(await page.getByLabel('Start up').inputValue(), first); assert.ok((await page.locator('.cut[data-opening]').allTextContents()).includes('Full tile'));
  await shot(page, 'place-niche-moved'); await page.getByRole('button', { name: 'Undo' }).click(); assert.equal(await niche(), stood);
  await type(page, 'Left cut', '1/2');
  assert.ok(await page.locator('.cut.small').count() > small);
  await shot(page, 'place-small');
  await page.getByRole('button', { name: 'Run on round the corners' }).click();
  await page.getByText(/The tile runs on to 2 other walls/).waitFor();
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.locator('.cut.small').count(), small); assert.equal(await page.getByLabel('Start across').inputValue(), start);
  // From a sliver to the largest cuts, on all walls at once, and back in one step.
  await type(page, 'Left cut', '1/2');
  await page.getByText(/^Smallest cut [\d/]+ in, and .* in can be had$/).waitFor(); await shot(page, 'place-larger');
  await page.getByRole('button', { name: 'Everywhere', exact: true }).click(); await page.getByText(/can be had$/).waitFor({ state: 'detached' });
  await page.getByText(/smallest cut/i).first().waitFor();
  assert.equal(await page.locator('.cut.small:not([data-opening])').count(), 0); await shot(page, 'place-largest');
  await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'place-largest-small'); await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.match((await page.locator('.cut[data-end=left]:not([data-opening])').first().textContent())!, /^1\/2, /);
  await page.getByRole('button', { name: 'Largest cuts', exact: true }).click();
  assert.equal(await page.locator('.cut.small:not([data-opening])').count(), 0);
});
