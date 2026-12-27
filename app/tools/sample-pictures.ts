// Makes the pictures of the sample jobs for the start page: realistic ones, taken in the real app from a saved view of each sample.
// Run it after a sample or the way pictures are made has changed. node tools/sample-pictures.ts [sample file name ...]
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

/** What the button on the start page is called, and the saved view that shows the sample best. */
const SAMPLES: Record<string, [sample: string, view: string]> = {
  'curtain-powder-room': ['curtain powder room', 'From the door'], 'cube-kitchen': ['cube kitchen', 'From the front'], 'tree-ring-tub': ['tree ring tub', 'From the door'],
  'emerald-shower': ['emerald shower', 'From the room'], 'green-to-white-shower': ['green to white shower', 'From the room'], 'white-star-tub': ['white star tub', 'From the door'], 'deep-water-shower': ['deep water shower', 'From the room'], 'green-kitchen': ['green kitchen', 'From the front'],
  'herringbone-shower': ['petrol herringbone shower', 'From the room'], 'golden-string-bar': ['whisky bar', 'From the stools'], 'star-entry': ['entry of stars', 'From the door'],
  'kitchen-backsplash': ['kitchen backsplash', 'Range, from the left'], 'walk-in-shower': ['walk-in shower', 'Front'], 'painted-kitchen': ['painted kitchen', 'Range, from the left'], entryway: ['entryway floor', 'From the front door'],
  'hill-country-shower': ['Hill Country shower', 'Front'], 'marble-bathroom': ['marble bathroom', 'From the door'], 'corner-shower': ['corner shower', 'From the door'], 'rose-wall-bath': ['rose wall bath', 'From the door'], 'restaurant-bar': ['restaurant bar', 'From the stools'], 'mural-wall': ['mural wall', 'Whole wall'], 'mosaic-panel': ['mosaic panel', 'Whole panel'],
};
const root = fileURLToPath(new URL('..', import.meta.url)), outDir = join(root, 'node_modules', '.app-tests', `pictures-${process.pid}`), folder = join(root, 'src', 'assets', 'samples');
const wanted = process.argv.slice(2);
await mkdir(folder, { recursive: true });
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  for (const [file, [sample, view]] of Object.entries(SAMPLES).filter(([f]) => !wanted.length || wanted.includes(f))) {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), start = Date.now();
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(server.resolvedUrls!.local[0]);
    await page.getByRole('button', { name: `Open the ${sample} sample` }).click();
    await page.getByRole('button', { name: '3D view', exact: true }).click();
    await page.getByRole('group', { name: 'Views' }).getByRole('button', { name: view, exact: true }).click();
    await page.getByText('Realistic picture', { exact: true }).click();
    await page.getByLabel('Picture size').selectOption('own');
    for (const [label, size] of [['Pixels wide', 1440], ['Pixels high', 960]] as const) { await page.getByLabel(label).fill(String(size)); await page.keyboard.press('Enter'); }
    await page.getByRole('button', { name: 'Make picture' }).click();
    const link = page.getByRole('link', { name: 'Save PNG' });
    await link.waitFor({ timeout: 300000 });
    // Drawn at twice the size it is kept in, which takes what grain is left away.
    const data = await page.evaluate(async url => {
      const image = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: 960, resizeHeight: 640, resizeQuality: 'high' }), c = new OffscreenCanvas(960, 640);
      c.getContext('2d')!.drawImage(image, 0, 0);
      return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.82 })).arrayBuffer())];
    }, (await link.getAttribute('href'))!);
    await writeFile(join(folder, `${file}.webp`), new Uint8Array(data));
    console.log(`${file}.webp  ${Math.round(data.length / 1024)} KB  ${Math.round((Date.now() - start) / 1000)} s`);
    await page.context().close();
  }
} finally {
  await browser.close(); await server.close();
  await rm(outDir, { recursive: true, force: true, maxRetries: 5 });
}
