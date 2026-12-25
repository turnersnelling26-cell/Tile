// Makes the small pictures by which a finish is chosen under Materials: the board of the finishes (tests/board.ts) under a lamp, made with the app's own renderer.
// Run it after a finish or the way pictures are made has changed. node tools/finish-pictures.ts
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { SURFACE_IDS } from '../src/core/finishes.ts';
import { writeJob } from '../src/core/job.ts';
import { board } from '../tests/board.ts';

const root = fileURLToPath(new URL('..', import.meta.url)), outDir = join(root, 'node_modules', '.app-tests', `finishes-${process.pid}`), folder = join(root, 'src', 'assets', 'finishes');
await mkdir(folder, { recursive: true });
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.addInitScript(text => { (window as any).showOpenFilePicker = async () => { const f = await (await navigator.storage.getDirectory()).getFileHandle('board.json', { create: true }), out = await f.createWritable(); await out.write(text); await out.close(); return [f]; }; }, writeJob(board(true)));
  await page.goto(server.resolvedUrls!.local[0]);
  await page.getByRole('button', { name: 'Open a job file' }).click(); await page.getByRole('button', { name: '3D view', exact: true }).click();
  await page.getByText('Realistic picture', { exact: true }).click(); await page.getByLabel('Picture size').selectOption('own');
  for (const [label, size] of [['Pixels wide', 960], ['Pixels high', 660]] as const) { await page.getByLabel(label).fill(String(size)); await page.keyboard.press('Enter'); }
  for (const k of SURFACE_IDS) {
    await page.getByRole('button', { name: `See ${k}`, exact: true }).click(); await page.getByRole('button', { name: 'Make picture' }).click();
    const link = page.getByRole('link', { name: 'Save PNG' }); await link.waitFor({ timeout: 300000 });
    // The part round the mirror image of the lamp, drawn at twice the size it is kept in.
    const data = await page.evaluate(async url => {
      const image = await createImageBitmap(await (await fetch(url)).blob(), 260, 180, 460, 288, { resizeWidth: 230, resizeHeight: 144, resizeQuality: 'high' }), c = new OffscreenCanvas(230, 144);
      c.getContext('2d')!.drawImage(image, 0, 0); return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer())];
    }, (await link.getAttribute('href'))!);
    await writeFile(join(folder, `${k}.webp`), new Uint8Array(data)); console.log(`${k}.webp  ${(data.length / 1024).toFixed(1)} KB`);
    await page.getByRole('button', { name: 'Back to 3D' }).click();
  }
} finally { await browser.close(); await server.close(); await rm(outDir, { recursive: true, force: true, maxRetries: 5 }); }
