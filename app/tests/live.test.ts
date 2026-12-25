// The live 3D view, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { standsAt, shellOf } from '../src/view/shell.ts';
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
  const { from, to, fovDeg } = saved.views[2]; // from inside the room, level, so that upright lines are upright
  assert.ok(from.y < 0 && Math.abs(from.z - 1300) < 1 && Math.abs(to.z - from.z) < 1 && fovDeg >= 40 && fovDeg <= 62, JSON.stringify(saved.views[2]));
  assert.equal(saved.lighting.daylight, 900);
  assert.equal(saved.lighting.lamps[3].lumens, 1234);
  assert.equal(saved.layers[0].grout, 'grout-charcoal');
});

test('the room is painted and floored, and walked through without going through a wall', async () => {
  const page = await open3d(job()), canvas = page.locator('canvas.live'), view = async (name: string) => { await page.getByLabel('View name').fill(name); await page.getByRole('button', { name: 'Save view' }).click(); await save(page); return readJob(await stored(page)); };
  await page.getByText('Paint, floor and ceiling').click();
  await page.getByRole('button', { name: 'Sage' }).click(); await page.getByRole('button', { name: 'Walnut boards' }).click(); await type(page, 'Ceiling height', "9'");
  await page.getByRole('button', { name: 'Walk through' }).click();
  const start = (await view('Start')).views.at(-1)!;
  await page.locator('canvas.live').focus().catch(() => {}); await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW');
  const j = await view('Ahead'), ahead = j.views.at(-1)!, shell = shellOf(j)!;
  assert.deepEqual(j.room, { paint: '#b4bda8', floor: 'walnut', ceiling: 2743.2 });
  assert.equal(start.from.z, 1600); assert.equal(ahead.from.z, 1600, 'at eye height'); assert.ok(Math.hypot(ahead.from.x - start.from.x, ahead.from.y - start.from.y) > 200, 'it moved');
  // Straight at the wall for longer than the room is deep: the wall stops it.
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(4500); await page.keyboard.up('ArrowUp');
  const end = (await view('Wall')).views.at(-1)!; assert.ok(standsAt(j, shell, [end.from.x, end.from.y]), `stopped at ${end.from.x}, ${end.from.y}`); assert.ok(end.from.y < -200);
  // A drag turns the head and does not move the feet; Esc gives the room back.
  const box = (await canvas.boundingBox())!; await page.mouse.move(box.x + 300, box.y + 300); await page.mouse.down(); await page.mouse.move(box.x + 450, box.y + 300, { steps: 4 }); await page.mouse.up();
  const turned = (await view('Turned')).views.at(-1)!; assert.ok(Math.abs(turned.from.x - end.from.x) < 1 && Math.abs(turned.from.y - end.from.y) < 1); assert.ok(Math.hypot(turned.to.x - end.to.x, turned.to.y - end.to.y) > 100);
  await canvas.click({ position: { x: 300, y: 300 } }); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Walk through' }).waitFor();
});
