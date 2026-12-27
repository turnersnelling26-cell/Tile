// The On site tab in the real app: a wall is corrected to its measured sizes, and flatness, steps and photos are recorded; then back to the approved design.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { siteChecks } from '../src/install/setout.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a wall is measured, corrected, recorded with a photo, and the design taken back', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: /kitchen backsplash sample/ }).click();
  await save(page);
  const before = readJob(await stored(page)), wall = before.surfaces.find(s => s.name === 'Window wall')!, [w, h] = wall.outline[2];
  await tab('Client');
  await page.getByText('Record an approval').click();
  await page.getByLabel('Approved by').fill('Ann');
  await page.getByRole('button', { name: 'Record approval' }).click();
  await tab('On site');
  await page.getByRole('button', { name: /^Window wall/ }).first().click();

  // The far corner is 1 in further up and nothing else is off, so two sides and one diagonal differ.
  await type(page, 'Measured, Corner 1 to 2', `${w} mm`);
  await page.getByText(/^To correct the outline, also measure: Corner 2 to 3, Corner 3 to 4, Corner 4 to 1, one of the diagonals\.$/).waitFor();
  await type(page, 'Measured, Corner 2 to 3', `${h + 25.4} mm`);
  await type(page, 'Measured, Corner 3 to 4', `${Math.hypot(w, 25.4)} mm`);
  await type(page, 'Measured, Corner 4 to 1', `${h} mm`);
  await type(page, 'Measured, Diagonal 1 to 3', `${w + h + 100} mm`);
  await page.getByRole('alert').getByText(/No outline has these sizes/).waitFor();
  await type(page, 'Measured, Diagonal 1 to 3', `${Math.hypot(w, h + 25.4)} mm`);
  await page.getByRole('button', { name: 'Correct the drawing to these sizes' }).click();
  await page.getByRole('status').getByText(/^Window wall now has the measured sizes\./).waitFor();

  await type(page, 'Widest gap', '1/2'); await page.getByRole('button', { name: 'Add gap' }).click();
  await type(page, 'Highest step', '1/64'); await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByText(/^over your limit of/).waitFor(); await page.getByText(/^within your limit of/).waitFor();

  const png = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 2560, height: 1000 }), pen = c.getContext('2d')!; pen.fillStyle = '#c03020'; pen.fillRect(0, 0, 2560, 1000); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await page.getByLabel('Add photos').setInputFiles([{ name: 'wall.png', mimeType: 'image/png', buffer: png }, { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }]);
  await page.getByText(/^notes\.png is not a picture/).waitFor();
  await type(page, 'Photo note', 'Pipes behind the sink');
  await shot(page, 'site-measured');
  await save(page);
  const job = readJob(await stored(page)), now = job.surfaces.find(s => s.id === wall.id)!;
  now.outline.forEach((p, i) => [[0, 0], [w, 0], [w, h + 25.4], [0, h]][i].forEach((v, k) => assert.ok(Math.abs(p[k] - v) < 0.01, `${p}`)));
  assert.equal(siteChecks(now).length, 6);
  assert.deepEqual(job.site.level.map(r => [r.type, r.surface, r.type === 'flat' ? r.gap : r.type === 'step' ? r.step : 0]), [['flat', wall.id, inches(0.5)], ['step', wall.id, inches(1 / 64)]]);
  assert.deepEqual(job.site.photos.map(p => [p.surface, p.width, p.height, p.note]), [[wall.id, 1280, 500, 'Pipes behind the sink']]);

  await tab('Client');
  await page.getByRole('button', { name: 'Go back to this design' }).click();
  await page.getByText(/^As approved:/).first().waitFor();
  await save(page);
  const back = readJob(await stored(page));
  assert.deepEqual([back.surfaces, back.layers], [before.surfaces, before.layers]); assert.equal(back.site.photos.length, 1);
});
