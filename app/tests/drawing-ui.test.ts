// Drawing in steps, typed places, the pieces shown while drawing, and a border drawn from nothing, in the real app.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright-core';
import { readBorders } from '../src/core/borderDesign.ts';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { readJob, writeJob, type BorderLayer, type InlayLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newInlay, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { app, save, shot, stored, type } from './browser.ts';
import { readFile } from 'node:fs/promises';

const design: InlayDesign = { id: 'b9-test', canvas: { rect: [20, 20] }, ground: 'W', stones: { W: 'crema', V: 'emperador', R: 'rosa' }, seams: 'bisect', parts: [{ t: 'disc', c: [-5, -5], r: 2, s: 'R' }, { t: 'shape', p: [[3, 3], [7, 3], [7, 7]], s: 'V' }] };
async function start() {
  const job = newJob('entry', 'Entry', 'in');
  job.surfaces = [newSurface('floor', 'Entry floor', 'floor', inches(120), inches(96))];
  const { layer, materials } = newInlay('inlay', 'Inlay', 'floor', design, [inches(60), inches(48)], [inches(120), inches(96)], job.materials, 'grout-white');
  job.layers = [{ ...newField('field', 'Field', 'floor', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' } }, layer]; job.materials.push(...materials);
  const page = await app();
  page.setDefaultTimeout(30000);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(job));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  return page;
}
const spot = async (svg: Locator, x: number, y: number) => svg.evaluate((el, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform((el as SVGSVGElement).getScreenCTM()!); return [p.x, p.y] as const; }, [x, y]);
async function drag(page: Page, svg: Locator, from: [number, number], to: [number, number]) {
  await page.mouse.move(...await spot(svg, ...from)); await page.mouse.down();
  await page.mouse.move(...await spot(svg, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2)); await page.mouse.move(...await spot(svg, ...to)); await page.mouse.up();
}
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const drawing = (page: Page) => page.getByRole('img', { name: 'Drawing being changed' });

test('parts go by steps, by the arrow keys and to typed places, and the pieces can be seen while drawing', async () => {
  const page = await start(), svg = drawing(page);
  /** Boxes follow a moment after a drag. */
  const shows = async (label: string, text: string) => { const box = page.getByLabel(label, { exact: true }), end = Date.now() + 3000; while (await box.inputValue() !== text && Date.now() < end) await page.waitForTimeout(30); assert.equal(await box.inputValue(), text, label); };
  await click(page, 'Edit the drawing');
  await page.getByLabel('Snap to', { exact: true }).selectOption({ label: '1 in' });
  await drag(page, svg, [-5, -5], [-2.3, -5.1]); // to a whole inch, and still level
  await shows('Middle, from left', '8 in'); await shows('Middle, from bottom', '15 in'); // 2 left of the middle and 5 above it, on a sheet of 20
  await drag(page, svg, [-2, -5], [0.1, -5]); // caught by the middle
  await shows('Middle, from left', '10 in');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await shows('Middle, from left', '11 in'); await shows('Middle, from bottom', '14 in');
  await type(page, 'Middle, from left', '4 1/2'); await page.getByLabel('Middle, from bottom', { exact: true }).fill('16'); // no Enter: clicking another part takes it in, for the part it was typed for
  // A corner of the outline: dragged by steps, and then typed.
  await page.mouse.click(...await spot(svg, 6, 4)); await drag(page, svg, [3, 3], [1.8, 2.2]);
  await shows('Point 1, from left', '12 in'); await type(page, 'Point 1, from bottom', '8 1/4');
  await click(page, 'Dot'); await page.mouse.click(...await spot(svg, 6.93, 2.95)); // on a corner of the outline
  // The pieces: background with the two parts taken out, the dot and the outline.
  await click(page, 'Show the cut pieces'); await page.getByText(/^\d+ pieces at the size laid/).waitFor(); assert.ok(Number(await svg.locator('g[data-pieces]').getAttribute('data-pieces')) >= 4);
  await shot(page, 'drawing-pieces'); await page.keyboard.press('Delete'); await page.getByText('2 parts', { exact: true }).waitFor(); await page.getByText(/^\d+ pieces at the size laid/).waitFor();
  const seen = Number(await svg.locator('g[data-pieces]').getAttribute('data-pieces'));
  await click(page, 'Use this drawing'); await page.locator('[data-layer=inlay] path.tiles').first().waitFor({ state: 'attached' }); await save(page);
  const job = readJob(await stored(page)), [dot, outline] = (job.layers[1] as InlayLayer).design.parts as any[];
  assert.deepEqual(dot.c, [-5.5, -6]); assert.deepEqual(outline.p, [[2, 1.75], [7, 3], [7, 7]]);
  assert.equal(layoutSurface(job, 'floor').layers[1].pieces.length, seen);
});

test('a border is drawn from nothing, with its corner, seen beside itself, and laid round the floor', async () => {
  const page = await start(), svg = drawing(page);
  await click(page, 'Add border'); await click(page, 'Start a new drawing');
  assert.equal(await svg.locator('[data-beside]').count(), 2); // itself on both sides
  await page.getByLabel('Snap to', { exact: true }).selectOption({ label: '1/2 in' });
  await click(page, 'Outline');
  for (const p of [[-4, 0.5], [4, 0.5], [4, 1], [-4, 1]] as [number, number][]) await page.mouse.click(...await spot(svg, ...p));
  await page.keyboard.press('Enter'); await page.getByLabel('Smooth curves through the points').uncheck();
  await shot(page, 'border-repeat'); await click(page, 'Use this drawing');
  await page.getByText('Repeats on each side').waitFor();
  await click(page, 'Draw the corner'); assert.equal(await svg.locator('[data-beside]').count(), 2);
  await click(page, 'Outline');
  for (const p of [[-2, 0.5], [0.5, 0.5], [0.5, -2], [1, -2], [1, 1], [-2, 1]] as [number, number][]) await page.mouse.click(...await spot(svg, ...p));
  await page.keyboard.press('Enter'); await page.getByLabel('Smooth curves through the points').uncheck();
  await click(page, 'Show the cut pieces'); await page.getByText(/^3 pieces at the size laid/).waitFor();
  await shot(page, 'border-corner'); await click(page, 'Use this drawing');
  await click(page, 'Edit the corner'); await click(page, 'Use this drawing'); // nothing was changed
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'Save as a design file')]);
  await save(page); await shot(page, 'border-drawn');
  const job = readJob(await stored(page)), l = job.layers[2] as BorderLayer, { design } = l.fill as Extract<BorderLayer['fill'], { type: 'inlay' }>;
  assert.deepEqual(readBorders(await readFile(await file.path(), 'utf8')), [design]); assert.equal(design.id, 'my-border');
  assert.deepEqual((design.repeat.parts[0] as any).p, [[-4, 0.5], [4, 0.5], [4, 1], [-4, 1]]); assert.equal(design.corner!.parts.length, 1); assert.equal(design.turn, null);
  assert.ok(layoutSurface(job, 'floor').layers[2].pieces.length > 40);
});
