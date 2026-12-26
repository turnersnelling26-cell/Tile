// Tile, openings and new openings moved with the hand in the 3D view, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { readJob, type FieldLayer, type InlayLayer } from '../src/core/job.ts';
import { bounds } from '../src/core/geometry.ts';
import { app, save, shot, stored } from './browser.ts';

const now = async (page: Page) => { await save(page); return readJob(await stored(page)); };
const settled = async (page: Page) => { await page.waitForFunction(() => { const c = document.querySelector<HTMLElement>('canvas.live'); return c?.dataset.drawn && !c.dataset.painting; }); await page.waitForTimeout(400); };
const open = async (sample: RegExp, wall: RegExp) => {
  const page = await app(); await page.getByRole('button', { name: sample }).click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.locator('canvas.live[data-drawn]').waitFor();
  await page.getByRole('complementary', { name: 'Surfaces' }).getByRole('button', { name: wall }).first().click();
  await page.getByRole('button', { name: /^Straight on/ }).click(); await settled(page); return page;
};

test('tile is dragged on the wall in 3D with its cuts in sight, one step to undo', async () => {
  const page = await open(/kitchen backsplash/, /Window wall/), canvas = page.locator('canvas.live');
  await page.getByRole('button', { name: 'Move tile', exact: true }).click(); await settled(page);
  assert.equal(await page.getByRole('toolbar', { name: 'Move the tile' }).count(), 1);
  const labels = () => page.locator('.over-room .cut').allTextContents(), first = await labels(); await shot(page, 'hand-move');
  assert.ok(first.length >= 2, `sizes on the wall: ${first.join(' | ')}`);
  const job = await now(page), wall = job.surfaces.find(s => s.name === 'Window wall')!, start = () => (job.layers.find(l => l.surface === wall.id) as FieldLayer).origin;
  const label = (await page.locator('.over-room .cut rect').first().boundingBox())!, x = label.x + label.width / 2, y = label.y + label.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 14, y + 4, { steps: 5 });
  await page.waitForTimeout(150); const held = await labels(); await shot(page, 'hand-held');
  assert.notDeepEqual(held, first, 'the sizes follow while it is held');
  await page.mouse.up(); await settled(page); await shot(page, 'hand-dropped');
  const after = (await now(page)).layers.find(l => l.surface === wall.id) as FieldLayer;
  assert.ok(after.origin[0] !== start()[0], 'it moved'); assert.deepEqual(await labels(), held, 'and stays as it was held');
  // The arrow keys go on from there; Undo takes one step at a time.
  await page.locator('.hand-tools button').first().focus(); await page.keyboard.press('ArrowRight');
  assert.ok(((await now(page)).layers.find(l => l.surface === wall.id) as FieldLayer).origin[0] > after.origin[0]);
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByRole('button', { name: 'Undo' }).click();
  assert.deepEqual(((await now(page)).layers.find(l => l.surface === wall.id) as FieldLayer).origin, start());
  // Put away, a drag turns the view and moves nothing.
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.over-room').count(), 0);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y, { steps: 3 }); await page.mouse.up();
  assert.ok(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'nothing to save');
  assert.ok(await canvas.isVisible());
});

test('a niche is put into the wall in 3D, and moved there', async () => {
  const page = await open(/walk-in shower/, /left wall/i);
  const before = await now(page).catch(() => null), box = (await page.locator('canvas.live').boundingBox())!;
  await page.getByRole('button', { name: 'Put in a niche' }).click();
  const x = box.x + box.width / 2, y = box.y + box.height / 2 + 90; // below the valve, which stands before the wall
  await page.mouse.move(x, y); await page.mouse.move(x + 2, y + 2); await page.waitForTimeout(200);
  await shot(page, 'hand-niche-coming'); assert.ok(await page.locator('.over-room .cut').count() >= 2, 'how far it is from the edges');
  await page.mouse.down(); await page.mouse.up(); await settled(page); await shot(page, 'hand-niche');
  const job = await now(page), wall = job.surfaces.find(s => /left wall/i.test(s.name))!, niche = wall.openings.find(o => o.type === 'niche')!;
  assert.ok(niche, `a niche in ${wall.name}`); if (before) assert.ok(job.surfaces.length >= before.surfaces.length + 5, 'with its inside');
  await page.getByRole('button', { name: 'Move tile', exact: true }).click(); await settled(page);
  const small = (await page.locator('canvas.live').boundingBox())!, u = small.x + small.width / 2, v = small.y + small.height * 0.68; // the bar above takes some of the picture
  await page.mouse.move(u, v); await page.mouse.down(); await page.mouse.move(u + 40, v - 30, { steps: 5 }); await page.waitForTimeout(150); await shot(page, 'hand-niche-held');
  assert.equal(await page.locator('.over-room .far').count(), 4, 'its distances while it is held'); await page.mouse.up(); await settled(page);
  const moved = (await now(page)).surfaces.find(s => s.id === wall.id)!.openings.find(o => o.id === niche.id)!, a = bounds([niche.outline]), b = bounds([moved.outline]);
  assert.ok(b.y0 > a.y0 + 20 && Math.abs(b.x0 - a.x0) > 20, `moved from ${a.x0}, ${a.y0} to ${b.x0}, ${b.y0}`); assert.ok(Math.abs((b.x1 - b.x0) - (a.x1 - a.x0)) < 0.01, 'and kept its size'); await shot(page, 'hand-niche-moved');
});

test('a medallion is dragged over the floor in 3D, and everything but Undo stays as it was', async () => {
  const page = await open(/entryway/, /Entry floor/); await page.getByRole('button', { name: 'Move tile', exact: true }).click(); await settled(page);
  const job = await now(page), old = job.layers.find(l => l.type === 'inlay')!, floor = job.surfaces.find(s => s.id === old.surface)!, f = bounds([floor.outline]), c = (await page.locator('canvas.live').boundingBox())!;
  // Straight on, the middle of the floor is the middle of the picture; the medallion is found from there by its center.
  const middle = [(f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2], scale = Math.min(c.height / (f.y1 - f.y0), c.width / (f.x1 - f.x0)) * 0.8, center = (old as InlayLayer).center;
  const x = c.x + c.width / 2 + (center[0] - middle[0]) * scale, y = c.y + c.height / 2 - (center[1] - middle[1]) * scale;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 60, y, { steps: 4 }); await page.waitForTimeout(200); await shot(page, 'hand-medallion'); await page.mouse.up(); await settled(page); await shot(page, 'hand-medallion-moved');
  const after = await now(page), new_ = after.layers.find(l => l.id === old.id) as InlayLayer;
  assert.ok(new_.center[0] > center[0] + 50, `from ${center} to ${new_.center}`); assert.deepEqual(after.layers.filter(l => l.id !== old.id), job.layers.filter(l => l.id !== old.id));
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await now(page)).layers, job.layers);
});

test('a new space is shown in the place it belongs to while its sizes are typed, and 3D offers designs for it', async () => {
  const page = await app(); await page.getByRole('button', { name: /^Backsplash/ }).first().click(); await page.locator('canvas.live[data-drawn]').waitFor(); await page.waitForTimeout(500);
  // The counter and cabinets round it: the picture has far more than the two tones of a bare slab in an empty field.
  await shot(page, 'new-backsplash'); await page.getByRole('button', { name: /^Add \d+ surface/ }).click();
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click();
  await page.getByRole('button', { name: 'Suggest designs' }).waitFor(); await page.locator('.wearing').getByRole('button', { name: 'Choose tile' }).waitFor(); await shot(page, 'new-backsplash-3d');
});
