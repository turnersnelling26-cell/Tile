// The live 3D view, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { save, stored, type } from './browser.ts';
import { job, keep, live, matchesDrawing, open3d } from './room.ts';

test('the live 3D view matches the drawing', async () => {
  const j = job(), page = await open3d(j, { deviceScaleFactor: 2 });
  for (const v of j.views) {
    const { png, width, height } = await live(page, v.name);
    keep(`live-${v.id}`, png);
    await matchesDrawing(page, j, v, png, width, height, 'live');
  }
});

test('views and lights are saved in the job, and edits show without leaving 3D', async () => {
  const page = await open3d(job()), canvas = page.locator('canvas.live');
  await page.getByRole('button', { name: 'Whole room' }).click();
  await page.getByLabel('View name').fill('Client view');
  await page.getByRole('button', { name: 'Save view' }).click();
  await page.getByText('Light', { exact: true }).click();
  await type(page, 'Daylight', '900');
  await page.getByRole('button', { name: 'Add light' }).click();
  await page.locator('summary', { hasText: 'Light 4' }).click();
  await page.getByLabel('Lumens', { exact: true }).last().fill('1234');
  await page.keyboard.press('Enter');
  const drawn = await canvas.getAttribute('data-drawn');
  await page.getByLabel('Grout', { exact: true }).first().selectOption('grout-charcoal');
  await page.waitForFunction(n => document.querySelector<HTMLElement>('canvas.live')!.dataset.drawn !== n, drawn);
  await save(page);
  const saved = readJob(await stored(page));
  assert.deepEqual(saved.views.map(v => v.name), ['Field', 'Accent', 'Client view']);
  assert.ok(saved.views[2].from.y < 0 && saved.views[2].fovDeg === 40);
  assert.equal(saved.lighting.daylight, 900);
  assert.equal(saved.lighting.lamps[3].lumens, 1234);
  assert.equal(saved.layers[0].grout, 'grout-charcoal');
});
