// Steps shared by the tests of the 3D view and the realistic pictures. SCREENSHOTS=<folder> keeps what they saw.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { writeJob, type FieldLayer, type Job, type View } from '../src/core/job.ts';
import { straightOn } from '../src/view/camera.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { app, type } from './browser.ts';
import { agreement, samplePoints } from './pixels.ts';

export const keep = (name: string, png: Buffer) => { if (process.env.SCREENSHOTS) writeFileSync(join(process.env.SCREENSHOTS, name + '.png'), png); };

/** The sample, plus one view of each kind of tile that is close enough to see the joints. */
export function job(): Job {
  const j = backsplash(), [range, side] = j.surfaces;
  j.things = []; delete j.room; // joints are found by how light they are next to the tile, so nothing may stand before it, and glossy tile mirrors the edges of a hood and cabinets
  j.views = [
    { id: 'field', name: 'Field', ...straightOn(side, 1.2) },
    { id: 'accent', name: 'Accent', ...straightOn({ ...range, outline: (j.layers[1] as FieldLayer).region! }, 1.2) },
  ];
  return j;
}
export async function open3d(j: Job, options = {}): Promise<Page> {
  const page = await app(options);
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(j));
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByRole('button', { name: '3D view' }).click();
  await page.locator('canvas.live[data-drawn]').waitFor();
  return page;
}
/** Goes to a saved view and returns what the canvas shows, without the buttons on top of it. */
export async function live(page: Page, view: string): Promise<{ png: Buffer; width: number; height: number }> {
  const canvas = page.locator('canvas.live'), drawn = await canvas.getAttribute('data-drawn');
  await page.getByRole('button', { name: view, exact: true }).click();
  await page.waitForFunction(n => document.querySelector<HTMLElement>('canvas.live')!.dataset.drawn !== n, drawn);
  await page.addStyleTag({ content: '.views, .panels { opacity: 0 }' });
  const png = await canvas.screenshot();
  return { png, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}
export async function still(page: Page, view: string, width: number, height: number, quality = 'Draft'): Promise<Buffer> {
  await page.getByRole('button', { name: view, exact: true }).click();
  if (!await page.getByLabel('Picture size').isVisible()) await page.getByText('Realistic picture').click();
  await page.getByLabel('Picture size').selectOption('own');
  await type(page, 'Pixels wide', String(width));
  await type(page, 'Pixels high', String(height));
  await page.getByLabel('Quality').selectOption(quality);
  await page.getByRole('button', { name: 'Make picture' }).click();
  await page.getByText(/Save PNG|Back to 3D/).first().waitFor({ timeout: 120000 });
  assert.equal(await page.locator('.still .problem').count(), 0, await page.locator('.still').innerText());
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByText('Save PNG').click()]);
  const chunks: Buffer[] = [];
  for await (const c of await download.createReadStream()) chunks.push(c as Buffer);
  await page.getByRole('button', { name: 'Back to 3D' }).click();
  const png = Buffer.concat(chunks);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
  return png;
}
/** Both kinds of tile are where the drawing has them, and the check would notice if they were moved. */
export async function matchesDrawing(page: Page, j: Job, view: View, png: Buffer, width: number, height: number, what: string) {
  const [layer, joint] = view.id === 'field' ? ['window-field', 'darker'] as const : ['range-accent', 'lighter'] as const;
  const picture = what !== 'live', pairs = samplePoints(j, layer, view, width, height, [0, 0], picture), share = await agreement(page, png, pairs, joint);
  assert.ok(pairs.length > 60, `only ${pairs.length} joints in the picture`);
  assert.ok(share > 0.97, `${what}, ${view.name}: ${(share * 100).toFixed(1)}% of ${pairs.length} joints are where they should be`);
  const moved = await agreement(page, png, samplePoints(j, layer, view, width, height, [11, 4], picture), joint); // off every joint, whether level, upright or at 45°
  assert.ok(moved < 0.5, `${what}, ${view.name}: moved by 11 and 4 mm it still matches ${(moved * 100).toFixed(1)}%`);
}
/** Pictures need WebGPU. Without it their tests are skipped, and say so. */
export const canRender = (page: Page) => page.evaluate(async () => !!await (navigator as any).gpu?.requestAdapter());
