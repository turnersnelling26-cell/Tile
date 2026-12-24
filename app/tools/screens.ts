// Takes a picture of every screen of the real app, to look at before and after changing how it looks.
// node tools/screens.ts <folder> [width x height] [light|dark] [sample name] [tab, tab ...]
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';

const [folder = 'node_modules/.shots', size = '1440x900', colorScheme = 'light', sample = 'kitchen backsplash', tabs = 'Drawing,3D view,Materials,Setting,Buying list,Cutting,Install,On site,Client'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number), root = fileURLToPath(new URL('..', import.meta.url)), outDir = join(root, 'node_modules', '.app-tests', `screens-${process.pid}`);
await mkdir(folder, { recursive: true });
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await (await browser.newContext({ viewport: { width, height }, colorScheme: colorScheme as 'light' | 'dark' })).newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(server.resolvedUrls!.local[0]);
  const shot = async (name: string) => { await page.screenshot({ path: join(folder, `${name}.png`) }); console.log(name); };
  await page.waitForTimeout(500);
  await shot('start');
  await page.getByRole('button', { name: `Open the ${sample}` }).click();
  for (const tab of tabs.split(',')) {
    await page.getByRole('navigation').getByRole('button', { name: tab, exact: true }).click();
    await page.waitForTimeout(tab === '3D view' ? 4000 : 1200);
    await shot(tab.toLowerCase().replaceAll(' ', '-'));
  }
} finally {
  await browser.close(); await server.close();
  await rm(outDir, { recursive: true, force: true, maxRetries: 5 });
}
