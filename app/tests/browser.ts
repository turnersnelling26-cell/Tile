// Drives the real app in the Edge or Chrome installed on this PC. SCREENSHOTS=<folder> keeps pictures of it.
import { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';

let server: ViteDevServer, browser: Browser, url: string;
before(async () => {
  server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
});
after(async () => { await browser?.close(); await server?.close(); });

/** Opens the app. The file pickers, which a script cannot click, hand back a real file in the browser's private storage. */
export async function app(options: BrowserContextOptions = {}): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 }, ...options })).newPage();
  page.on('pageerror', e => { throw e; });
  page.on('dialog', d => d.accept());
  await page.addInitScript(() => {
    const file = async (name: string) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
    const w = window as any;
    w.pickName = 'job.json';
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
export const save = async (page: Page) => { await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByText('Saved.').waitFor(); };
