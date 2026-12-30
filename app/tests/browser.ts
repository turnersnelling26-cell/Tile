// Drives the real app in the Edge or Chrome installed on this PC. SCREENSHOTS=<folder> keeps pictures of it.
import { after, before } from 'node:test';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core';
import { build, preview, type PreviewServer } from 'vite';

// Test files run at the same time, so each builds the app into a folder of its own. A shared folder (such as the dev
// server's cache) would be deleted by one while another is reading it.
// check.py builds it once for all of them; nobody writes to that one.
const root = fileURLToPath(new URL('..', import.meta.url)), ready = process.env.TILE_TEST_DIST, outDir = ready ?? join(root, 'node_modules', '.app-tests', String(process.pid));
let server: PreviewServer, browser: Browser, url: string;
before(async () => {
  if (!ready) await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
  server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
  url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
});
after(async () => {
  await browser?.close();
  await server?.close();
  if (!ready) await rm(outDir, { recursive: true, force: true, maxRetries: 5 });
});

/** Opens the app. The file pickers, which a script cannot click, hand back a real file in the browser's private storage. */
export async function app(options: BrowserContextOptions = {}): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 }, ...options })).newPage();
  page.on('pageerror', e => { throw e; });
  page.on('dialog', d => d.accept());
  // Long, because the whole suite runs at once: what is broken fails either way, only later.
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => {
    const file = async (name: string) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
    const w = window as any;
    w.pickName = 'job.json';
    localStorage.setItem('tile-checks-open', '1'); // what was found stays listed, as for a user who opened the list once
    localStorage.setItem('tile-all-settings', '1'); // and so do all settings of a tile
    w.showSaveFilePicker = () => file(w.pickName);
    w.showOpenFilePicker = async () => [await file(w.pickName)];
    w.stored = async (name: string) => (await (await file(name)).getFile()).text();
    w.store = async (name: string, text: string) => { const out = await (await file(name)).createWritable(); await out.write(text); await out.close(); };
  });
  await page.goto(url);
  return page;
}
export const stored = (page: Page, name = 'job.json') => page.evaluate(n => (window as any).stored(n) as Promise<string>, name);
export const type = async (page: Page, label: string, text: string) => { await page.getByLabel(label, { exact: true }).fill(text); await page.keyboard.press('Enter'); };
export const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }) : null;
export const save = async (page: Page) => { await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.locator('header .status').getByText('Saved.').waitFor(); };
