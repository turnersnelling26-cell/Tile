// Tile patterns of several sizes, colors mixed in, and single tiles changed by clicking them, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutFrom, readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a checkerboard, single tiles, scattered colors and a pattern of four sizes are made on screen and saved', async () => {
  const job = newJob('hall', 'Hall', 'in');
  job.surfaces = [newSurface('floor', 'Hall floor', 'floor', inches(96), inches(72))];
  job.layers = [{ ...newField('field', 'Floor tile', 'floor', 'sand-matte-12x12'), pattern: { type: 'grid' } }];
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const drawn = page.locator('g[data-layer=field] path.tiles'), footer = page.locator('footer'), layer = async () => { await save(page); return readJob(await stored(page)).layers[0] as FieldLayer; };
  await drawn.first().waitFor(); assert.equal(await drawn.count(), 1);

  // The job has no other 12 x 12, so a second color is made.
  await page.getByLabel('Mixed in', { exact: true }).selectOption('alternate');
  await page.waitForFunction(() => document.querySelectorAll('g[data-layer=field] path.tiles').length === 2);
  assert.match(await page.getByLabel('Mixed-in tile').locator('option:checked').innerText(), /^Sand matte 12 x 12, color 2 \(not checked\)$/);
  await shot(page, 'mix-checker');
  const board = await layer(); assert.equal(board.mix!.type, 'alternate');

  // Click a tile near the middle: it changes, and a second click puts it back. A drag still moves the drawing and changes nothing.
  await page.getByText('Single tiles').click();
  await page.getByRole('button', { name: 'Click tiles to change them' }).click();
  const box = (await page.locator('svg.drawing').boundingBox())!, x = box.x + box.width / 2 + 20, y = box.y + box.height / 2 + 20;
  await page.mouse.click(x, y); await page.getByText('Single tiles: 1 changed').waitFor();
  const one = await layer(); assert.equal(one.swaps.length, 1); assert.notEqual(one.swaps[0].material, one.material);
  await page.mouse.click(x, y); await page.getByText('Single tiles: 1 changed').waitFor({ state: 'detached' });
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 10, { steps: 4 }); await page.mouse.up();
  assert.equal((await layer()).swaps.length, 0);
  await page.getByRole('button', { name: 'Click tiles to change them' }).click();

  await page.getByLabel('Mixed in', { exact: true }).selectOption('scatter');
  await page.getByRole('button', { name: 'Add a color' }).click();
  await page.waitForFunction(() => document.querySelectorAll('g[data-layer=field] path.tiles').length === 3);
  await type(page, 'Share 1', '30');
  const scattered = await layer(); assert.deepEqual(scattered.mix?.type === 'scatter' && scattered.mix.shares.map(s => s.percent), [30, 25]);
  await shot(page, 'mix-scatter');
  assert.equal(new Set(await drawn.evaluateAll(list => list.map(p => p.getAttribute('fill')))).size, 3); // each color can be told from the others
  await page.getByLabel('Mixed in', { exact: true }).selectOption('none');

  for (const [pattern, name] of [['octagon-dot', 'octagon'], ['pinwheel', 'pinwheel'], ['windmill', 'windmill'], ['basketweave-dot', 'basketweave-dot'], ['courses', 'courses'], ['four-sizes', 'four-sizes']]) {
    await page.getByLabel('Pattern', { exact: true }).selectOption(pattern);
    const now = await layer(); assert.equal(now.pattern.type, pattern);
    const laid = layoutSurface(readJob(await stored(page)), 'floor').layers[0], colors = new Set(laid.pieces.map(p => p.material.id)).size;
    assert.equal(colors, cutFrom(now).length); assert.equal(await drawn.count(), colors, pattern);
    await shot(page, `mix-${name}`);
  }
  assert.ok((await footer.getByText(/Not checked against the real product/).count()) === 1);
  // Four sizes sold as one box: made here, what it covers entered under Materials, and counted on the buying list.
  await page.getByLabel('Bought as', { exact: true }).selectOption('new');
  assert.ok((await layer()).soldAs);
  await page.getByRole('button', { name: 'Materials', exact: true }).click();
  await page.getByRole('button', { name: /four sizes set/ }).click();
  await page.getByLabel('Pack', { exact: true }).selectOption('box');
  await type(page, 'Pack covers', '8 sq ft'); await type(page, 'Price', '40'); await shot(page, 'mix-set');
  await page.getByRole('button', { name: 'Buying list', exact: true }).click();
  const row = page.locator('.buying tbody tr').filter({ hasText: 'four sizes set' }), words = await row.innerText(), boxes = Number(/(\d+) boxes/.exec(words)![1]);
  // 48 sq ft with 10% waste is 52.8, and cut tiles count whole: 7 boxes at the least.
  assert.ok(boxes >= 7 && boxes <= 9, words); assert.ok(words.includes('$' + boxes * 40 + '.00'), words);
  assert.equal(await page.locator('.buying tbody tr').count(), 2); await shot(page, 'mix-buying');
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  // The four sizes as real tile would look, in 3D.
  await page.getByRole('button', { name: '3D view' }).click(); await page.locator('canvas.live[data-drawn]').waitFor(); await shot(page, 'mix-room');
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  await page.getByLabel('Tile', { exact: true }).waitFor();
  await page.getByLabel('Pattern', { exact: true }).selectOption('chevron'); // its main tile is 12 x 18 now, long enough for a short chevron
  assert.equal((await layer()).pattern.type, 'chevron'); await shot(page, 'mix-chevron');
  await page.getByLabel('Pattern', { exact: true }).selectOption('random-bond');
  await type(page, 'Rows move at most', '30'); await page.getByRole('button', { name: 'Move the rows another way' }).click();
  assert.deepEqual((await layer()).pattern, { type: 'random-bond', least: 0.15, most: 0.3, seed: 2 }); await shot(page, 'mix-planks');
});
