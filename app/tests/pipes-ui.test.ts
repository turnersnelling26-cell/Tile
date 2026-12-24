// Round holes, fittings and dragging, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { roundOf } from '../src/core/round.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a round hole is added, sized and turned back into a square opening', async () => {
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await page.getByRole('button', { name: 'Add round hole' }).click();
  await page.locator('summary', { hasText: 'Pipe 1' }).click();
  await type(page, 'Hole from left', '20'); await type(page, 'Hole from bottom', '30'); await type(page, 'Hole across', '2 1/2');
  await save(page);
  const holes = async () => readJob(await stored(page)).surfaces[0].openings;
  assert.deepEqual(roundOf((await holes())[0]), { at: [inches(20), inches(30)], d: inches(2.5) });
  await page.getByLabel('Opening kind').selectOption('Outlet or switch');
  await type(page, 'Opening width', '3');
  await save(page);
  const [o] = await holes();
  assert.deepEqual([o.type, o.outline.length], ['outlet', 4]);
});

test('a fitting gets its hole, is dragged in 3D, and its hole follows when asked', async () => {
  const page = await app();
  page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: /mural wall sample/ }).click();
  await page.getByRole('button', { name: '3D view' }).click();
  const canvas = page.locator('canvas.live[data-drawn]');
  await canvas.waitFor();
  await page.getByText('In the room', { exact: true }).click();
  await page.getByLabel('What to add').selectOption('Shower valve');
  await page.getByRole('button', { name: 'Add at Mural wall' }).click();
  await page.getByRole('button', { name: 'Cut its hole in Mural wall' }).click();
  await page.getByText(/Its hole is an opening of Mural wall/).waitFor();
  await page.getByRole('button', { name: 'Straight on: Mural wall' }).click();
  await save(page);
  const read = async () => readJob(await stored(page)), first = await read(), t = first.things.at(-1)!, wall = first.surfaces[0];
  // Straight on, the middle of the picture is the middle of the wall. 30 degrees high, 1.08 times as far as the wall fills the picture.
  const box = (await canvas.boundingBox())!, xs = wall.outline.map(p => p[0]), ys = wall.outline.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const px = box.height / (1.08 * Math.max(h, w * box.height / box.width)), at = [t.at.x + t.size[0] / 2 - wall.place.x, t.at.z + t.size[2] / 2 - wall.place.z];
  const x = box.x + box.width / 2 + (at[0] - (Math.min(...xs) + Math.max(...xs)) / 2) * px, y = box.y + box.height / 2 - (at[1] - (Math.min(...ys) + Math.max(...ys)) / 2) * px;
  await page.waitForTimeout(400);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y - 20, { steps: 4 }); await page.mouse.move(x + 200 * px, y - 100 * px, { steps: 4 }); await page.mouse.up();
  await page.getByText('It was moved, and its hole was not.').waitFor();
  await shot(page, 'dragged');
  await save(page);
  const moved = (await read()).things.at(-1)!;
  // In steps of half an inch, and a little less than on the wall because the valve stands nearer to the camera.
  assert.ok(Math.abs(moved.at.x - t.at.x - 200) < 15 && Math.abs(moved.at.z - t.at.z - 100) < 15 && moved.at.y === t.at.y, JSON.stringify([t.at, moved.at]));
  assert.ok(Math.abs((moved.at.x - t.at.x) / 12.7 - Math.round((moved.at.x - t.at.x) / 12.7)) < 1e-6);
  await page.getByRole('button', { name: 'Move its hole here' }).click();
  await save(page);
  const last = await read(), round = roundOf(last.surfaces[0].openings.at(-1)!)!, before = roundOf(wall.openings.at(-1)!)!;
  assert.ok(Math.abs(round.at[0] - before.at[0] - (moved.at.x - t.at.x)) < 0.01 && last.surfaces[0].openings.length === wall.openings.length);
  // One step back undoes the hole, the next the whole drag.
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  await save(page);
  assert.deepEqual((await read()).things.at(-1), t);
});
