// Putting a niche, valve and outlet into a tiled wall by clicking on the drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('a niche is clicked into a wall, pulled to size, set to the joints and taken out', async () => {
  const page = await app();
  await page.getByRole('button', { name: /Open the Marble bathroom/i }).first().click(); await page.getByRole('button', { name: 'Shower right wall' }).click();
  const svg = page.locator('svg.drawing'), b = (await svg.boundingBox())!, mid = [b.x + b.width / 2, b.y + b.height / 2] as const, status = page.locator('header .status');
  const job = async () => { await save(page); return readJob(await stored(page)); }, wallOf = (j: Awaited<ReturnType<typeof job>>) => j.surfaces.find(s => s.id === 'shower-right-wall')!;
  await page.getByRole('button', { name: 'Put in a niche' }).click(); await page.mouse.move(...mid);
  assert.equal(await page.locator('.coming').count(), 1); assert.equal(await page.locator('.to-edge').count(), 4); await shot(page, 'niche-coming');
  // Outside the wall it says why not, and a click changes nothing.
  await page.mouse.move(b.x + 40, mid[1]); await page.getByText(/run past the edge of Shower right wall/).waitFor(); await page.mouse.click(b.x + 40, mid[1]); await status.getByText(/no room for it here/).waitFor();
  await page.mouse.click(...mid); await status.getByText(/Niche added with back, sill, top and sides, tiled like this wall/).waitFor();
  await page.getByRole('button', { name: 'Shower niche 2, sill' }).waitFor();
  let now = await job(), o = wallOf(now).openings[0], box = bounds([o.outline]); assert.equal(o.name, 'Niche 2'); assert.equal(Math.round(box.x1 - box.x0), Math.round(inches(12))); assert.equal(now.surfaces.length, 18);
  // It is chosen, so its fields show, and its corners can be pulled.
  assert.equal(await page.getByLabel('Opening depth').inputValue(), '3 1/2 in');
  const grip = (await page.locator('.grip[data-grip=x1y1]').boundingBox())!; await page.mouse.move(grip.x + 6, grip.y + 6); await page.mouse.down(); await page.mouse.move(grip.x + 14, grip.y + 60, { steps: 4 }); await page.mouse.up();
  now = await job(); const pulled = bounds([wallOf(now).openings[0].outline]); assert.ok(pulled.x1 > box.x1 && pulled.y1 < box.y1 && pulled.x0 === box.x0 && pulled.y0 === box.y0);
  const back = bounds([now.surfaces.find(s => s.id === 'shower-niche-2-back')!.outline]); assert.ok(Math.abs(back.x1 - (pulled.x1 - pulled.x0)) < 0.01, 'its back follows');
  await page.getByRole('button', { name: /Size it for whole tile above and below/ }).click(); await page.getByText('Whole tile above and below.').waitFor();
  await type(page, 'Opening depth', '3'); now = await job(); assert.equal(bounds([now.surfaces.find(s => s.id === 'shower-niche-2-top')!.outline]).y1, inches(3));
  // Undo goes one step at a time; Escape lets go; a click on it chooses it again; Delete takes it out with its inside.
  // Sized to the joints it need not lie in the middle of the drawing any more: its own middle, between two opposite corners.
  const [low, high] = await Promise.all(['x0y0', 'x1y1'].map(async g => (await page.locator(`.grip[data-grip=${g}]`).boundingBox())!)), within = [(low.x + high.x + high.width) / 2, (low.y + high.y + high.height) / 2] as const; assert.ok(Math.abs(within[0] - mid[0]) < 80 && Math.abs(within[1] - mid[1]) < 80);
  await page.mouse.click(b.x + 30, b.y + b.height - 60); assert.equal(await page.locator('.grip').count(), 0);
  await page.mouse.click(...within); assert.equal(await page.locator('.grip').count(), 4); await page.keyboard.press('Escape'); assert.equal(await page.locator('.grip').count(), 0);
  await page.mouse.click(...within); await page.keyboard.press('Delete'); await status.getByText(/Niche 2 taken out, with its inside/).waitFor();
  now = await job(); assert.equal(now.surfaces.length, 13); assert.equal(wallOf(now).openings.length, 0);
  // A valve is a round hole, measured to its middle.
  await page.getByRole('button', { name: 'Put in a valve' }).click(); await page.mouse.click(...mid); await page.getByLabel('Hole across').waitFor(); assert.equal(await page.getByLabel('Hole across').inputValue(), '4 in');
  await page.context().close();
});

test('the tools fit beside the panels on a small screen, and a floor has none for walls', async () => {
  const page = await app({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' });
  await page.getByRole('button', { name: /Open the Marble bathroom/i }).first().click(); assert.equal(await page.getByRole('button', { name: 'Put in a niche' }).count(), 0);
  await page.getByRole('button', { name: 'Shower right wall' }).click();
  const tools = (await page.locator('.pick-tool').boundingBox())!, stage = (await page.locator('.board').boundingBox())!; assert.ok(tools.x + tools.width <= stage.x + stage.width, 'nothing lies under the panel');
  await page.context().close();
});
