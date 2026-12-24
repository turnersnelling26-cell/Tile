// Placing an inlay in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob, type FieldLayer, type InlayLayer } from '../src/core/job.ts';
import { bounds } from '../src/core/geometry.ts';
import { inlayOutline } from '../src/core/inlay.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('an inlay from the designs is placed in field tile, moved, resized, given another stone and saved', async () => {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('floor', 'Entry floor', 'floor', inches(72), inches(60))];
  job.layers = [{ ...newField('field', 'Field', 'floor', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' }, rotationDeg: 45, origin: [inches(36), inches(30)] }];
  const page = await app();
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  const field = page.locator('[data-layer=field] path.tiles'), before = await field.getAttribute('d');

  await page.getByRole('button', { name: 'Add inlay' }).click();
  await page.locator('svg.design path').first().waitFor();
  const choice = page.getByLabel('Design', { exact: true }), option = await choice.locator('option', { hasText: 'b6-camellia-mist-side' }).getAttribute('value');
  assert.match(await choice.locator('option', { hasText: 'b3-camellia-earth' }).innerText(), /\(almost\)/); // the owner's own rating
  await choice.selectOption(option);
  await page.getByText(/36 in × 24 in/).waitFor();
  await shot(page, 'inlay-pick');
  await page.getByRole('button', { name: 'Place it' }).click();
  await page.locator('.inlay path.tiles').first().waitFor({ state: 'attached' });
  assert.notEqual(await field.getAttribute('d'), before, 'the field is cut around it');
  await shot(page, 'inlay-placed');

  // Dragged 100 pixels right: its middle moves by whole quarter inches, in one undo step.
  const across = page.getByLabel('Middle across', { exact: true }), box = (await page.locator('.inlay').boundingBox())!;
  assert.equal(await across.inputValue(), '36 in');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await across.inputValue(), '36 in');
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await across.inputValue(), '36 in');

  await type(page, 'Overall width', '45');
  await page.getByText('Height 30 in.').waitFor();
  await page.getByLabel(/^Stone for /).first().selectOption('charcoal-matte-12x24');
  await page.locator('.inlay path[data-material=charcoal-matte-12x24]').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Buying list' }).click();
  await page.getByText(/Cut into inlay/).first().waitFor();
  await shot(page, 'inlay-buying');
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  await shot(page, 'inlay-room');
  await save(page);

  const saved = readJob(await stored(page)), [first, art] = saved.layers as [FieldLayer, InlayLayer], b = bounds([inlayOutline(art)]);
  assert.deepEqual(first, job.layers[0]);
  assert.equal(art.design.id, 'b6-camellia-mist-side');
  assert.ok(Math.abs(b.x1 - b.x0 - inches(45)) < 0.001 && Math.abs(b.y1 - b.y0 - inches(30)) < 0.001);
  assert.equal(art.stones[0].material, 'charcoal-matte-12x24');
  assert.ok(saved.materials.some(m => m.id.startsWith('stone-') && !m.verified));
});

test('a design from a file is offered, and a file without one is refused', async () => {
  const page = await app();
  await page.getByRole('button', { name: /backsplash sample/ }).click();
  await page.getByRole('button', { name: 'Window wall' }).click();
  await page.getByRole('button', { name: 'Add inlay' }).click();
  await page.evaluate(() => (window as any).store('job.json', '{"kind":"tile-job"}'));
  await page.getByRole('button', { name: 'Open a design file' }).click();
  await page.getByText(/could not be used.*no inlay designs/).waitFor();
  const own = { id: 'my-dot', canvas: { circle: 3 }, ground: 'W', stones: { W: 'crema', N: 'nero' }, parts: [{ t: 'disc', c: [0, 0], r: 1, s: 'N' }] };
  await page.evaluate(t => (window as any).store('job.json', t), JSON.stringify(own));
  await page.getByRole('button', { name: 'Open a design file' }).click();
  await page.getByText('6 in × 6 in').waitFor();
  await page.getByRole('button', { name: 'Place it' }).click();
  // The middle of the wall is the window, so the inlay has nowhere to go until it is moved below it.
  await page.getByText(/nowhere to go/).waitFor();
  await type(page, 'Middle up', '3');
  await type(page, 'Overall width', '5');
  await page.getByText(/my-dot: 2 pieces/).waitFor();
  assert.equal(await page.getByText(/nowhere to go/).count(), 0);
  await shot(page, 'inlay-own');
});
