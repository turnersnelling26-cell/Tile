// Drives the real app in the Edge or Chrome installed on this PC. SCREENSHOTS=<folder> keeps pictures of it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';
import { readJob, writeJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

let server: ViteDevServer, browser: Browser, url: string;
before(async () => {
  server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
  await server.listen();
  url = server.resolvedUrls!.local[0];
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
});
after(async () => { await browser?.close(); await server?.close(); });

/** Opens the app. The file pickers, which a script cannot click, hand back a real file in the browser's private storage. */
async function app(): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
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
const stored = (page: Page, name = 'job.json') => page.evaluate(n => (window as any).stored(n) as Promise<string>, name);
const type = async (page: Page, label: string, text: string) => { await page.getByLabel(label, { exact: true }).fill(text); await page.keyboard.press('Enter'); };
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }) : null;
const save = async (page: Page) => { await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByText('Saved.').waitFor(); };

test('a job entered by hand saves, and reopens identically', async () => {
  const page = await app();
  await page.getByLabel('Job name').fill('Test Kitchen');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await type(page, 'Corner 2 across', `10'`);
  await type(page, 'Corner 3 across', '120 1/8');
  await type(page, 'Corner 3 up', '18.25');
  await type(page, 'Corner 4 up', '457.2 mm');
  await page.getByRole('button', { name: 'Add opening' }).click();
  await page.locator('summary', { hasText: 'Opening 1' }).click();
  await type(page, 'From left', '14 1/2');
  await type(page, 'From bottom', '7');
  await page.getByRole('button', { name: 'Add field tile' }).click();
  await page.getByLabel('Pattern', { exact: true }).selectOption('herringbone');
  await type(page, 'Rotation', '45');
  await save(page);

  const text = await stored(page), job = readJob(text), [s] = job.surfaces;
  assert.deepEqual(s.outline, [[0, 0], [3048, 0], [inches(120.125), inches(18.25)], [0, 457.2]]);
  assert.deepEqual(s.openings[0].outline[0], [inches(14.5), inches(7)]);
  assert.equal(job.layers[0].pattern.type, 'herringbone');
  assert.equal(job.layers[0].rotationDeg, 45);

  await page.reload();
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.locator('path.tiles').waitFor({ state: 'attached' });
  await page.evaluate(() => { (window as any).pickName = 'copy.json'; });
  await page.getByRole('button', { name: 'Save as' }).click();
  await page.getByText('Saved.').waitFor();
  assert.equal(await stored(page, 'copy.json'), text);
});

test('the sample shows its tile, and dragging a corner is one undo step', async () => {
  const page = await app();
  await page.getByRole('button', { name: /sample/ }).click();
  await page.locator('path.tiles').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('path.tiles').count(), 2);
  assert.equal(await page.locator('path.opening').count(), 2);
  await shot(page, 'range-wall');
  await page.getByRole('button', { name: 'Window wall' }).click();
  await shot(page, 'window-wall');
  await page.getByRole('button', { name: 'Range wall' }).click();

  const before = await page.getByLabel('Corner 2 across', { exact: true }).inputValue();
  const box = (await page.locator('circle.corner').nth(1).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 60, box.y + 4, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await page.getByLabel('Corner 2 across', { exact: true }).inputValue(), before);
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await page.getByLabel('Corner 2 across', { exact: true }).inputValue(), before);
  assert.ok(await page.getByRole('button', { name: 'Undo' }).isDisabled());
  // Leaving a rounded number alone must not change the stored one.
  await page.getByLabel('Units').selectOption('mm');
  await page.getByLabel('Corner 3 up', { exact: true }).focus();
  await page.getByLabel('Corner 4 up', { exact: true }).focus();
  await page.getByLabel('Units').selectOption('in');
  await save(page);
  assert.equal(await stored(page), writeJob(backsplash()));
});

test('narrow cuts are shown, and a suggested start is applied', async () => {
  const page = await app();
  await page.getByRole('button', { name: /sample/ }).click();
  await page.getByRole('button', { name: 'Window wall' }).click();
  await page.getByRole('button', { name: 'Suggest a start' }).click();
  await shot(page, 'suggest');
  const best = page.locator('.starts button').first(), said = Number(/(\d+) narrow/.exec((await best.textContent())!)![1]);
  await best.click();
  // The drawing afterwards agrees with what the suggestion promised.
  const flagged = page.getByText(/cut pieces have a part narrower/);
  assert.equal(await flagged.count() ? Number(/^\d+/.exec((await flagged.textContent())!)![0]) : 0, said);
  await page.getByText('To buy for this surface').waitFor();
});

test('an outline can be drawn, and a typing mistake is not accepted', async () => {
  const page = await app();
  await page.getByLabel('Job name').fill('Entry');
  await page.getByLabel('Units').selectOption('mm');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Draw outline' }).click();
  const box = (await page.locator('svg.drawing').boundingBox())!;
  const corners = [[200, 500], [600, 500], [600, 300], [400, 300], [400, 150], [200, 150], [200, 500]];
  for (const [x, y] of corners) await page.mouse.click(box.x + x, box.y + y);
  assert.equal(await page.locator('.corners li').count(), 6);
  await type(page, 'Corner 1 across', 'wide');
  assert.equal(await page.getByLabel('Corner 1 across', { exact: true }).getAttribute('aria-invalid'), 'true');
  await shot(page, 'drawn');
  // Two corners swapped so the outline crosses itself: reported, not drawn as if it were fine.
  await type(page, 'Corner 2 across', '-5000');
  await type(page, 'Corner 2 up', '1500');
  await page.getByText('The outline crosses itself.').waitFor();
});

test('a file changed by something else is not overwritten, and a damaged one is refused', async () => {
  const page = await app();
  await page.getByRole('button', { name: /sample/ }).click();
  await save(page);
  await page.evaluate(() => (window as any).store('job.json', 'changed elsewhere'));
  await type(page, 'Surface name', 'Hood wall');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText(/Not saved.*changed somewhere else/).waitFor();
  assert.equal(await stored(page), 'changed elsewhere');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Open a job file' }).click();
  await page.getByText(/could not be opened.*not valid JSON/).waitFor();
});
