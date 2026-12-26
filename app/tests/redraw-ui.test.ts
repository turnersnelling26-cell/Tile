// Changing and making a drawing in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { readDesigns, type InlayDesign, type Part } from '../src/core/inlayDesign.ts';
import { readJob, writeJob, type InlayLayer, type MosaicLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newInlay, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';
import { readFile } from 'node:fs/promises';

const design: InlayDesign = { id: 'b9-test', canvas: { rect: [20, 20] }, ground: 'W', stones: { W: 'crema', V: 'emperador', R: 'rosa' }, seams: 'bisect', parts: [
  { t: 'rib', p: [[-7, 6], [0, 2], [7, 6]], w: 1, s: 'V' }, { t: 'disc', c: [-5, -5], r: 2, s: 'R' }, { t: 'disc', c: [5, -5], r: 2, s: 'R' }] };
async function start() {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('wall', 'Entry wall', 'wall', inches(60), inches(48))];
  const { layer, materials } = newInlay('inlay', 'Inlay', 'wall', design, [inches(30), inches(24)], [inches(60), inches(48)], job.materials, 'grout-white');
  job.layers = [{ ...layer, scale: 1.5, stones: layer.stones.map(s => s.code === 'R' ? { ...s, material: 'marble-1x2' } : s) }]; job.materials.push(...materials);
  const page = await app();
  page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  return page;
}
/** Where a point of the drawing, in its own inches, is on the screen. */
const spot = async (svg: Locator, x: number, y: number) => svg.evaluate((el, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!); return [p.x, p.y] as const; }, [x, y]);
async function drag(page: Page, svg: Locator, from: [number, number], to: [number, number]) {
  await page.mouse.move(...await spot(svg, ...from)); await page.mouse.down();
  await page.mouse.move(...await spot(svg, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2)); await page.mouse.move(...await spot(svg, ...to)); await page.mouse.up();
}
const close = (a: readonly number[], b: readonly number[], off = 0.06) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < off), `${a} is not ${b}`);
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** One of the stones of the drawing, by its picture. */
const stone = (page: Page, what: string, code: string) => page.getByRole('group', { name: what, exact: true }).getByRole('button', { name: new RegExp(`\\(${code}\\)$`) }).click();

test('parts are moved, recolored, reshaped, added and taken back, and the job gets the new drawing in one step', async () => {
  const page = await start();
  await click(page, 'Edit the drawing');
  const svg = page.getByRole('img', { name: 'Drawing being changed' });
  assert.ok(await page.locator('#save').isDisabled() && await page.getByRole('button', { name: 'Close' }).isDisabled());
  await drag(page, svg, [-5, -5], [-4, -6]);
  await stone(page, 'Part stone', 'V');
  assert.equal(await page.getByLabel('Radius', { exact: true }).inputValue(), '3 in', 'sizes are shown as laid, at one and a half times');
  await type(page, 'Radius', '2 1/4');
  await page.mouse.click(...await spot(svg, 0, 2)); // the stem, by its middle point
  await drag(page, svg, [0, 2], [1, 0]);
  await page.mouse.dblclick(...await spot(svg, 1, 0)); assert.equal(await svg.locator('circle.corner').count(), 2); // a point is taken away
  await page.mouse.dblclick(...await spot(svg, 0, 6)); assert.equal(await svg.locator('circle.corner').count(), 3); // and one put in
  await click(page, 'Undo change'); await click(page, 'Undo change');
  await click(page, 'Leaf');
  await stone(page, 'New parts in', 'R');
  await drag(page, svg, [0, -1], [0, -8]);
  await click(page, 'Dot'); await page.mouse.click(...await spot(svg, 8, 8));
  await page.keyboard.press('Control+z'); // the dot is gone again, and nothing else
  await page.mouse.click(...await spot(svg, 9, -9.5));
  await drag(page, svg, [2, -8], [9, -2]); // a box round the dot on the right
  await click(page, 'Duplicate'); await click(page, 'Delete');
  await shot(page, 'redraw-parts');
  await click(page, 'Use this drawing');
  await page.locator('[data-layer=inlay] path.tiles').first().waitFor({ state: 'attached' });
  await save(page);
  const job = readJob(await stored(page)), l = job.layers[0] as InlayLayer, [stem, moved, still, leaf] = l.design.parts as any[];
  assert.equal(l.design.id, 'b9-test-edited', 'the ratings are of the design as it was');
  assert.equal(l.design.parts.length, 4);
  close(moved.c, [-4, -6]); assert.equal(moved.s, 'V'); assert.equal(moved.r, 1.5);
  close(stem.p[1], [1, 0]); assert.deepEqual(stem.p[0], [-7, 6]);
  assert.deepEqual(still, design.parts[2]);
  assert.equal(leaf.t, 'leaf'); assert.equal(leaf.s, 'R'); close(leaf.b, [0, -1]); close(leaf.e, [0, -8]);
  assert.equal(l.stones.find(s => s.code === 'R')!.material, 'marble-1x2', 'the chosen material is kept');
  assert.equal(l.scale, 1.5); assert.ok(layoutSurface(job, 'wall').layers[0].pieces.length > 4);
  await click(page, 'Undo'); // one step in the job
  await page.locator('p.hint', { hasText: /^b9-test:/ }).waitFor();
  await click(page, 'Edit the drawing');
  await page.mouse.click(...await spot(svg, 5, -5)); await page.keyboard.press('Delete');
  await page.getByText('2 parts', { exact: true }).waitFor();
  await click(page, 'Cancel'); // the test says yes to dropping the changes
  await page.locator('p.hint', { hasText: /^b9-test:/ }).waitFor();
});

test('a new drawing is made from nothing, saved as a design file and laid as a mosaic', async () => {
  const page = await start();
  await click(page, 'Add mosaic'); await click(page, 'Start a new drawing');
  const svg = page.getByRole('img', { name: 'Drawing being changed' });
  await page.getByText('0 parts', { exact: true }).waitFor();
  await click(page, 'Stem');
  for (const p of [[-8, 9], [-3, 3], [2, 2], [7, -6]] as [number, number][]) await page.mouse.click(...await spot(svg, ...p));
  await page.keyboard.press('Enter');
  await click(page, 'Outline');
  for (const p of [[-9, -9], [-4, -10], [-5, -5]] as [number, number][]) await page.mouse.click(...await spot(svg, ...p));
  await page.mouse.dblclick(...await spot(svg, -9, -5));
  await click(page, 'Flower'); await page.mouse.click(...await spot(svg, 6, 6));
  await click(page, 'Repeat round the middle'); await type(page, 'Times', '4');
  await click(page, 'Take apart');
  await page.getByText('4 parts', { exact: true }).waitFor();
  await page.getByText('6 parts', { exact: true }).waitFor();
  await page.keyboard.press('Control+a'); await click(page, 'Turn right'); await click(page, 'Undo change');
  await click(page, 'Add a stone');
  await click(page, 'Stone A'); await click(page, 'Verde Guatemala');
  await stone(page, 'Background stone', 'A');
  await type(page, 'Drawing name', 'Garden gate'); await type(page, 'Drawing width', '26');
  await shot(page, 'redraw-new');
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'Save as a design file')]);
  assert.equal(file.suggestedFilename(), 'Garden-gate.json');
  const [kept] = readDesigns(await readFile(await file.path(), 'utf8'));
  await click(page, 'Use this drawing');
  await page.locator('[data-layer=mosaic] path.tiles').first().waitFor({ state: 'attached' });
  await save(page);
  const job = readJob(await stored(page)), l = job.layers[1] as MosaicLayer, kinds = l.design.parts.map((p: Part) => p.t);
  assert.deepEqual(l.design, kept, 'the file is what was laid');
  assert.deepEqual(kinds, ['rib', 'shape', 'flower', 'flower', 'flower', 'flower']);
  assert.deepEqual(l.design.canvas, { rect: [26, 24] }); assert.equal(l.design.ground, 'A');
  assert.equal((l.design.parts[1] as any).p.length, 4, 'the double click adds one point, not two');
  assert.equal(job.materials.find(m => m.id === l.stones[0].material)!.name.toLowerCase().includes('verde'), true);
  await shot(page, 'redraw-laid');
});
