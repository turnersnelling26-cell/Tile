// Openings, borders and designs pulled to another size by their handles in the 3D view, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { fitIn } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type BorderLayer, type InlayLayer, type Job } from '../src/core/job.ts';
import { newBorder, newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { drawnSize } from '../src/ui/moving.ts';
import { app, save, shot, stored } from './browser.ts';

const now = async (page: Page) => { if (await page.getByRole('button', { name: 'Save', exact: true }).isEnabled()) await save(page); return readJob(await stored(page)); };
const settled = async (page: Page) => { await page.waitForFunction(() => { const c = document.querySelector<HTMLElement>('canvas.live'); return c?.dataset.drawn && !c.dataset.painting; }); await page.waitForTimeout(400); };
const grip = (page: Page, name: string | RegExp) => page.locator('.grips').getByRole('button', { name });
const pull = async (page: Page, name: string | RegExp, dx: number, dy: number, held?: () => Promise<void>) => {
  const b = (await grip(page, name).first().boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2; assert.ok(b.width >= 44 && b.height >= 44, 'room for a finger');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.waitForTimeout(150); if (held) await held(); await page.mouse.up(); await settled(page);
};
const to3d = async (page: Page, wall: RegExp) => {
  await page.getByRole('navigation').getByRole('button', { name: '3D view', exact: true }).click(); await page.locator('canvas.live[data-drawn]').waitFor();
  await page.getByRole('complementary', { name: 'Surfaces' }).getByRole('button', { name: wall }).first().click();
  await page.getByRole('button', { name: /^Straight on/ }).click(); await settled(page); await page.locator('.hand-tools').getByRole('button', { name: 'Move tile' }).click(); await settled(page);
};
const close = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.02, `${what}: ${a}, not ${b}`);
const steps = (mm: number, what: string) => close(mm / 6.35, Math.round(mm / 6.35), `${what}, in quarter inches`);

function wall(): Job {
  const job = newJob('bath', 'Bath', 'in'); job.surfaces = [newSurface('wall', 'Long wall', 'wall', inches(96), inches(84))];
  job.layers = [{ ...newField('field', 'Field', 'wall', 'white-gloss-3x6', 'grout-grey'), pattern: { type: 'grid' } }];
  const made = fitIn(job, 'wall', 'niche', [inches(30), inches(52)]).job, strip: BorderLayer = { ...newBorder('strip', 'Strip', 'wall', made.materials.find(m => m.id === 'white-gloss-3x6')!, made.materials, 'grout-grey').layer, region: null, strip: { upright: false, at: inches(20), span: null }, width: inches(3) };
  return { ...made, layers: [...made.layers, strip] };
}

test('a niche and a strip are pulled by their edges in 3D', async () => {
  const page = await app(); page.setDefaultTimeout(15000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(wall())); await page.getByRole('button', { name: 'Open a job file' }).click(); await to3d(page, /Long wall/);
  const c = (await page.locator('canvas.live').boundingBox())!, niche = async (j?: Job) => bounds([(j ?? await now(page)).surfaces.find(s => s.id === 'wall')!.openings[0].outline]), strip = (j: Job) => j.layers.find(l => l.id === 'strip') as BorderLayer;
  assert.equal(await page.locator('.grip').count(), 0, 'no handles until something is chosen');
  // Straight on, the middle of the wall is the middle of the picture, and the wall takes about 0.92 of its height.
  const first = await now(page), a = await niche(first), at = async (x: number, y: number) => page.evaluate(([u, v]) => { const f = document.querySelector('canvas.live')!.getBoundingClientRect(); return [f.left + f.width / 2 + u, f.top + f.height / 2 + v]; }, [x, y]);
  const scale = Math.min(c.width / inches(96), c.height / inches(84)) * 0.92, spot = (x: number, y: number) => at((x - inches(48)) * scale, (inches(42) - y) * scale);
  const [nx, ny] = await spot((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2); await page.mouse.click(nx, ny); await grip(page, /upper right corner/).waitFor(); await shot(page, 'size-niche');
  assert.equal(await page.locator('.over-room .size').count(), 1, 'its size stands in it');
  const before = await page.locator('.over-room .size').textContent();
  await pull(page, /upper right corner/, 40, -30, async () => { assert.notEqual(await page.locator('.over-room .size').textContent(), before, 'the size follows'); assert.ok(await page.locator('.over-room .far').count() >= 3, 'its distances too'); await shot(page, 'size-niche-held'); });
  const second = await now(page), b = await niche(second); await shot(page, 'size-niche-done');
  assert.ok(b.x1 > a.x1 + 20 && b.y1 > a.y1 + 20, 'larger'); close(b.x0, a.x0, 'left'); close(b.y0, a.y0, 'bottom'); steps(b.x1, 'right'); steps(b.y1, 'top');
  assert.ok(second.surfaces.some((s, i) => s.id !== 'wall' && JSON.stringify(s.outline) !== JSON.stringify(first.surfaces[i].outline)), 'its inside follows');
  // The arrow keys do the same on a handle that has the focus, one step to undo each, and Esc while it is held changes nothing.
  await grip(page, /upper right corner/).focus(); await page.keyboard.press('ArrowRight'); await settled(page); close((await niche()).x1, b.x1 + inches(1 / 4), 'one key');
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await niche(), b);
  const g = (await grip(page, /upper right corner/).boundingBox())!; await page.mouse.move(g.x + 22, g.y + 22); await page.mouse.down(); await page.mouse.move(g.x + 80, g.y - 20, { steps: 3 }); await page.keyboard.press('Escape'); await page.mouse.move(g.x + 90, g.y - 10); await page.mouse.up();
  await page.waitForTimeout(150); assert.deepEqual(await niche(), b); assert.ok(await page.locator('.grip').count() >= 4, 'still chosen, with all its handles'); assert.equal(await page.locator('.hand-tools').getByRole('button', { name: 'Move tile' }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual(await niche(), a);

  // Where there is no room it says so while it is held, and nothing is changed.
  await pull(page, /upper left corner/, -260, 0, async () => { await page.locator('.over-room .size.no', { hasText: 'past the edge' }).waitFor(); await shot(page, 'size-niche-no'); }); assert.deepEqual(await niche(), a);

  // The strip: its upper edge makes it wider, its lower edge too, and all of it goes up.
  const [sx, sy] = await spot(inches(70), inches(21.5)); await page.mouse.click(sx, sy); await grip(page, /Strip: upper edge/).waitFor(); await shot(page, 'size-strip');
  await pull(page, /Strip: upper edge/, 0, -30, () => shot(page, 'size-strip-held') as any); let s = strip(await now(page)); assert.ok(s.width > inches(4), `wider: ${s.width}`); close(s.strip!.at, inches(20), 'its lower edge stays');
  const wide = s.width; await pull(page, /Strip: lower edge/, 0, 24); s = strip(await now(page)); assert.ok(s.width > wide + 10); close(s.strip!.at + s.width, inches(20) + wide, 'its upper edge stays');
  const [ux, uy] = await spot(inches(70), s.strip!.at + s.width / 2); await page.mouse.move(ux, uy); await page.mouse.down(); await page.mouse.move(ux, uy - 50, { steps: 4 }); await page.mouse.up(); await settled(page); await shot(page, 'size-strip-moved');
  const t = strip(await now(page)); assert.ok(t.strip!.at > s.strip!.at + 50, 'moved up'); close(t.width, s.width, 'as wide as it was');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await now(page)).layers, first.layers, 'one step for each');
});

test('a ready-made niche keeps its size in 3D', async () => {
  const job = wall(), s = job.surfaces.find(s => s.id === 'wall')!, o = s.openings[0], b = bounds([o.outline]);
  s.openings = [{ ...o, ready: { product: 'x', item: 'y', size: [b.x1 - b.x0, b.y1 - b.y0], flange: [0, 0] } }];
  const page = await app(); page.setDefaultTimeout(15000); await page.evaluate(t => (window as any).store('job.json', t), writeJob(job)); await page.getByRole('button', { name: 'Open a job file' }).click(); await to3d(page, /Long wall/);
  const c = (await page.locator('canvas.live').boundingBox())!, scale = Math.min(c.width / inches(96), c.height / inches(84)) * 0.92;
  await page.mouse.click(c.x + c.width / 2 + ((b.x0 + b.x1) / 2 - inches(48)) * scale, c.y + c.height / 2 + (inches(42) - (b.y0 + b.y1) / 2) * scale);
  await page.locator('.over-room .size', { hasText: 'this size only' }).waitFor(); assert.equal(await page.locator('.grip').count(), 0); await shot(page, 'size-ready');
});

test('a medallion is turned and made larger by its handles in 3D', async () => {
  const page = await app(); page.setDefaultTimeout(15000); await page.getByRole('button', { name: /entryway/ }).click(); await to3d(page, /Entry floor/);
  const job = await now(page), old = job.layers.find(l => l.type === 'inlay') as InlayLayer, f = bounds([job.surfaces.find(s => s.id === old.surface)!.outline]), c = (await page.locator('canvas.live').boundingBox())!, scale = Math.min(c.height / (f.y1 - f.y0), c.width / (f.x1 - f.x0)) * 0.945;
  await page.mouse.click(c.x + c.width / 2 + (old.center[0] - (f.x0 + f.x1) / 2) * scale, c.y + c.height / 2 - (old.center[1] - (f.y0 + f.y1) / 2) * scale); await grip(page, /: turn/).waitFor(); await shot(page, 'size-medallion');
  await pull(page, /: turn/, 60, 20, () => shot(page, 'size-medallion-turning') as any); const turned = (await now(page)).layers.find(l => l.id === old.id) as InlayLayer;
  assert.ok(turned.rotationDeg < old.rotationDeg - 5 && Number.isInteger(turned.rotationDeg), `turned to ${turned.rotationDeg}`); assert.equal(turned.scale, old.scale);
  await grip(page, /: size/).first().waitFor(); await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await now(page)).layers, job.layers);
  const corner = (await grip(page, /: size/).first().boundingBox())!, away = Math.sign(corner.x + 22 - (c.x + c.width / 2 + (old.center[0] - (f.x0 + f.x1) / 2) * scale)); await pull(page, /: size/, away * 25, 25 * Math.sign(corner.y + 22 - (c.y + c.height / 2 - (old.center[1] - (f.y0 + f.y1) / 2) * scale)));
  const large = (await now(page)).layers.find(l => l.id === old.id) as InlayLayer; assert.ok(large.scale > old.scale * 1.2, `from ${old.scale} to ${large.scale}`); assert.deepEqual(large.center, old.center); steps(drawnSize(large)[0], 'its width'); await shot(page, 'size-medallion-large');
  await page.getByRole('button', { name: 'Undo' }).click(); assert.deepEqual((await now(page)).layers, job.layers);
  // The border that runs round the floor: its outer edge sets how far in it lies, and the inner one stays.
  const vine = job.layers.find(l => l.type === 'border') as BorderLayer; await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2 + ((f.y1 - f.y0) / 2 - vine.inset - vine.width / 2) * scale); await grip(page, /outer edge/).waitFor(); await shot(page, 'size-frame');
  await grip(page, /outer edge/).focus(); await page.keyboard.press('ArrowUp'); await settled(page); const narrower = (await now(page)).layers.find(l => l.id === vine.id) as BorderLayer;
  assert.ok(narrower.inset > vine.inset + 1, `in by ${narrower.inset}`); close(narrower.inset + narrower.width, vine.inset + vine.width, 'its inner edge');
});
