// Borders and designs pulled to another size, turned and moved on the flat drawing, as in the 3D view, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { isTile, readJob, writeJob, type BorderLayer, type InlayLayer } from '../src/core/job.ts';
import { newBorder, newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';

const now = async (page: Page) => { if (await page.getByRole('button', { name: 'Save', exact: true }).isEnabled()) await save(page); return readJob(await stored(page)); };
const grip = (page: Page, name: RegExp | string) => page.locator('.grips').getByRole('button', { name });
/** The dot of a handle is taken and dragged by so many pixels. */
const pull = async (page: Page, name: RegExp | string, dx: number, dy: number, nth = 0, up = true) => { const b = (await grip(page, name).nth(nth).boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); if (up) await page.mouse.up(); };
const open = async (sample: RegExp, wall: RegExp) => { const page = await app(); page.setDefaultTimeout(30000); await page.getByRole('button', { name: sample }).click(); await page.getByRole('complementary', { name: 'Surfaces' }).getByRole('button', { name: wall }).first().click(); return page; };

test('a strip is chosen, moved, made wider by its edge and by the keys, with its height in sight', async () => {
  const page = await app(); page.setDefaultTimeout(30000);
  const job = newJob('bath', 'Bath', 'in'); job.surfaces = [newSurface('wall', 'Bath wall', 'wall', inches(96), inches(90))];
  const field = newField('field', 'Field', 'wall', 'sand-matte-12x12', 'grout-grey'), tile = job.materials.find(isTile)!;
  const strip: BorderLayer = { ...newBorder('band', 'Accent', 'wall', tile, job.materials, 'grout-grey').layer, width: inches(4), strip: { upright: false, at: inches(40), span: null } };
  job.layers = [field, strip];
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click();
  const band = page.locator('[data-layer=band]'); await band.waitFor(); assert.equal(await page.locator('.grips').count(), 0, 'nothing to pull before it is chosen');
  const box = (await band.boundingBox())!, x = box.x + box.width * 0.3, y = box.y + box.height / 2; await page.mouse.click(x, y);
  await grip(page, 'Accent: upper edge').waitFor(); await page.waitForTimeout(500); assert.ok(await page.getByLabel('Lower edge, from bottom', { exact: true }).evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'its settings are in sight'); assert.equal(await grip(page, /Accent/).count(), 4, 'two edges and two ends');
  assert.deepEqual((await page.locator('.to-edge text').allTextContents()).sort(), ['4 in wide', '40 in', '46 in'].sort()); await shot(page, 'draw-strip');
  const own = async () => (await now(page)).layers.find(l => l.id === 'band') as BorderLayer;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 20); await page.mouse.move(x, y - 40); await shot(page, 'draw-strip-held'); await page.mouse.up();
  const moved = await own(); assert.ok(moved.strip!.at > inches(43), `moved up to ${moved.strip!.at / 25.4}`); assert.equal(moved.width, inches(4));
  await pull(page, 'Accent: upper edge', 0, -30); const wide = await own(); assert.ok(wide.width > inches(6), `${wide.width / 25.4} wide`); assert.equal(wide.strip!.at, moved.strip!.at, 'the other edge stays');
  await grip(page, 'Accent: lower edge').focus(); await page.keyboard.press('ArrowDown'); const down = await own(); assert.ok(Math.abs(down.width - wide.width - inches(1 / 4)) < 0.5, 'a quarter inch by a key'); assert.ok(down.strip!.at < wide.strip!.at);
  // Esc while it is held leaves it, and one Undo is one drag.
  await pull(page, 'Accent: upper edge', 0, -40, 0, false); await page.keyboard.press('Escape'); await page.mouse.up(); assert.deepEqual(await own(), down);
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await own()).width, wide.width);
  // An end is pulled in, and out again to the edge of the wall.
  await pull(page, 'Accent: right end', -120, 4); const short = (await own()).strip!.span!; assert.ok(short[0] === 0 && short[1] < inches(85) && short[1] > inches(60), `${short}`); await shot(page, 'draw-strip-short'); assert.ok(await page.locator('.to-edge text').filter({ hasText: /^\d.* long$/ }).count() === 1);
  await pull(page, 'Accent: right end', 124, 0); assert.equal((await own()).strip!.span, null);
  // Where it leaves slivers of tile it says so, and one press moves it to where there are none.
  await type(page, 'Lower edge, from bottom', '37'); const low = await own(), line = page.locator('.band-line'); await line.getByText(/leaves \d+ narrow cuts more/).waitFor(); await shot(page, 'draw-strip-line');
  await line.getByRole('button', { name: /^Move it .* none left$/ }).click(); const good = await own(); assert.ok(Math.abs(good.strip!.at - low.strip!.at) < inches(3), `${good.strip!.at / 25.4}`); assert.equal(good.width, low.width); await page.waitForTimeout(1200); assert.equal(await line.count(), 0);
});

test('a medallion is made larger, turned and moved on the drawing, and only it changes', async () => {
  const page = await open(/entryway/, /Entry floor/), job = await now(page), old = job.layers.find(l => l.type === 'inlay') as InlayLayer, own = async () => (await now(page)).layers.find(l => l.id === old.id) as InlayLayer;
  const b = (await page.locator(`[data-layer="${old.id}"]`).boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await grip(page, /: turn$/).waitFor(); assert.equal(await grip(page, /: size$/).count(), 4); await shot(page, 'draw-medallion');
  assert.deepEqual((await own()).center, old.center, 'a click moves nothing');
  await pull(page, /: size$/, 30, -30, 2); const large = await own(); assert.ok(large.scale > old.scale * 1.05, `${old.scale} to ${large.scale}`); assert.deepEqual(large.center, old.center);
  await pull(page, /: turn$/, 60, 10); const turned = await own(); assert.ok(turned.rotationDeg < old.rotationDeg, `turned to ${turned.rotationDeg}`); assert.equal(turned.scale, large.scale); await shot(page, 'draw-medallion-turned');
  assert.deepEqual((await now(page)).layers.filter(l => l.id !== old.id), job.layers.filter(l => l.id !== old.id));
  // What is chosen on the drawing is chosen in 3D, too, once things are moved there.
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.locator('canvas.live[data-drawn]').waitFor(); await page.getByRole('button', { name: /^Straight on/ }).click(); await page.getByRole('button', { name: 'Move tile', exact: true }).click();
  await grip(page, /: turn$/).waitFor(); await shot(page, 'draw-then-3d');
});
