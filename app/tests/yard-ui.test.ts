// A patio in the real app: outdoors with a fall towards the garden, and the house and garden round it in 3D.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a patio falls towards the garden and is seen beside a house, in the sun', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), button = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }), canvas = page.locator('canvas').first();
  page.setDefaultTimeout(60000);
  await shot(page, 'yard-start'); await page.getByLabel('Job name').fill('Patio'); await button('Create job').click(); await button('Add another space').click();
  await page.getByLabel('Space kind').selectOption('room'); await type(page, 'Width', '16 ft'); await type(page, 'Depth', '12 ft');
  assert.equal(await page.getByLabel('Slopes to the front').count(), 0); await page.getByLabel('Outdoors').check(); assert.equal(await page.getByLabel('Slopes to the front').inputValue(), '2%');
  await page.waitForTimeout(700); await shot(page, 'yard-form');
  // A tiled wall and a fall do not go together yet, so the fall goes when a wall comes.
  await page.getByLabel('Back wall').check(); assert.equal(await page.getByLabel('Slopes to the front').count(), 0); await page.getByLabel('Back wall').uncheck(); await type(page, 'Slopes to the front', '1.5');
  await button('Add 1 surface').click(); await save(page);
  const job = readJob(await stored(page)), [floor] = job.surfaces; assert.ok(floor.outdoors); assert.ok(Math.abs(Math.tan(floor.place.tiltDeg * Math.PI / 180) - 0.015) < 1e-6); assert.equal(job.lighting.daylight, 900, 'in the sun');
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.drawn ?? 0) > 0); await page.waitForTimeout(1200); await shot(page, 'yard');
  await page.getByLabel('House and garden').waitFor();
  // Grass is green in the foreground, whatever draws it.
  const png = await canvas.screenshot(), green = await page.evaluate(async data => { const i = await createImageBitmap(new Blob([new Uint8Array(data)])), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d')!; g.drawImage(i, 0, 0); const d = g.getImageData(i.width * 0.3, i.height - 150, 100, 40).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 1] > d[k] && d[k + 1] > d[k + 2] + 15) n++; return n / (d.length / 4); }, [...png]);
  assert.ok(green > 0.8, `${green} of the foreground is green`);
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(900); await shot(page, 'yard-small');
});
