// Drawing a tile on the screen: with the mouse and with a finger, its copies, undo, rubbing out, and what is handed on. The screen stands alone here, on a page of its own.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = join(root, 'node_modules', '.sketch-tests', String(process.pid)); let server: ViteDevServer, browser: Browser;
const CODE = `import { createElement as h, useState } from 'react'; import { createRoot } from 'react-dom/client'; import '/src/ui/style.css'; import { PatternPicker } from '/src/ui/PatternPicker.tsx'; import { sketchOf } from '/src/core/tileSketch.ts';
  const Page = () => { const [open, set] = useState(true); return open && h(PatternPicker, { start: null, border: false, onPick() {}, onClose() { set(false); }, drawn: window.drawn, onDraw(...a) { window.handed = a; window.drawn = { sketch: sketchOf(a[0]), name: a[2] }; set(false); setTimeout(() => window.again && set(true), 50); } }); }; createRoot(document.getElementById('root')).render(h(Page));`;
before(async () => {
  server = await createServer({ root, cacheDir, logLevel: 'error', server: { port: 0, host: '127.0.0.1', watch: null, hmr: false }, plugins: [{ name: 'sketch-page', resolveId: id => id === '/sketch-trial.js' ? id : undefined, load: id => id === '/sketch-trial.js' ? CODE : undefined,
    configureServer: s => { s.middlewares.use('/trial-page', async (_, res) => { res.setHeader('content-type', 'text/html'); res.end(await s.transformIndexHtml('/trial-page', '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/sketch-trial.js"></script></body></html>')); }); } }] }); await server.listen();
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
});
after(async () => { await browser?.close(); await server?.close(); await rm(cacheDir, { recursive: true, force: true, maxRetries: 5 }); });
async function open(options: BrowserContextOptions, dark = false): Promise<{ page: Page; at: (x: number, y: number) => Promise<[number, number]>; draw: (points: number[][]) => Promise<void> }> {
  const page = await (await browser.newContext(options)).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept()); await page.goto(`${server.resolvedUrls!.local[0]}trial-page`); if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.getByRole('button', { name: 'Draw your own tile' }).click(); const tile = page.getByRole('img', { name: 'The tile to draw on' }); await tile.waitFor();
  const at = async (x: number, y: number): Promise<[number, number]> => { const b = (await tile.boundingBox())!; return [b.x + (x + 9) / 118 * b.width, b.y + (y + 9) / 118 * b.height]; };
  return { page, at, draw: async points => { await page.mouse.move(...await at(points[0][0], points[0][1])); await page.mouse.down(); for (const [x, y] of points.slice(1)) await page.mouse.move(...await at(x, y), { steps: 8 }); await page.mouse.up(); } };
}
const shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }) : null;
const strokes = (page: Page) => page.locator('.sketch-tile [data-item]').count();
async function flower({ page, draw }: Awaited<ReturnType<typeof open>>) {
  const pick = (name: string) => page.getByRole('button', { name, exact: true }).click(), wide = (v: number) => page.getByLabel('Width').fill(String(v));
  await pick('Four make one'); await pick('Eight-fold'); await wide(14); await draw([[50, 44], [44, 30], [50, 12]]); await pick('Color 4'); await pick('Dot'); await draw([[50, 50], [57, 50]]);
  await pick('None'); await pick('Color 5'); await pick('Brush'); await wide(6); await draw([[-4, 50], [12, 62], [20, 80], [50, 104]]); await pick('Color 3'); await pick('Four-way'); await pick('Shape'); await draw([[10, 10], [22, 8], [26, 22], [12, 24], [10, 12]]);
}

test('with the mouse: strokes with their copies, undo by key, one rubbed out, and the tile handed on', async () => {
  const it = await open({ viewport: { width: 1440, height: 900 } }), { page, at } = it; assert.ok(await page.getByRole('button', { name: 'Put it on the tile' }).last().isDisabled()); await shot(page, 'sketch-empty'); await flower(it); assert.equal(await strokes(page), 4); await page.waitForTimeout(250); await shot(page, 'sketch-light');
  await page.keyboard.press('Control+z'); assert.equal(await strokes(page), 3); await page.keyboard.press('Control+Shift+z'); assert.equal(await strokes(page), 4); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+y'); assert.equal(await strokes(page), 4);
  await page.getByRole('button', { name: 'Rub out', exact: true }).click(); await page.mouse.click(...await at(50, 50)); assert.equal(await strokes(page), 3); await page.getByRole('button', { name: 'Undo' }).click(); assert.equal(await strokes(page), 4);
  await page.getByLabel('Name of the tile').fill('Porch flower'); await page.getByRole('dialog', { name: 'Draw your own tile' }).getByRole('button', { name: 'Put it on the tile' }).click();
  const [svg, turns, name] = await page.evaluate(() => (window as any).handed) as [string, number[][], string]; assert.match(svg, /^<svg[^>]* viewBox="0 0 100 100"/); assert.ok(svg.length < 60000, String(svg.length)); assert.deepEqual(turns, [[2, 3], [1, 0]]); assert.equal(name, 'Porch flower'); assert.equal(await page.locator('dialog').count(), 0);
});
test('from a pattern of the library, with mixed turns it says what stops at a joint, and Cancel goes back', async () => {
  const { page, draw } = await open({ viewport: { width: 1440, height: 900 } }, true); await page.getByLabel('Start from').selectOption('leaf-lens'); await draw([[30, 50], [104, 50]]); await page.waitForTimeout(250); await shot(page, 'sketch-from-dark');
  await page.getByRole('button', { name: 'Mixed', exact: true }).click(); await page.getByText(/they stop at the joint/).waitFor(); await page.getByText('Leaf lens joins only with “All alike”.').waitFor(); await page.getByRole('dialog', { name: 'Draw your own tile' }).getByRole('button', { name: 'Cancel' }).click(); await page.getByRole('heading', { name: 'Tile patterns' }).waitFor(); assert.equal(await page.locator('.tile-sketch').count(), 0);
});
test('with a finger on a tablet and on a phone: everything is big enough and nothing sticks out', async () => {
  for (const [name, viewport, dark] of [['tablet', { width: 800, height: 1000 }, false], ['tablet-dark', { width: 800, height: 1000 }, true], ['phone', { width: 390, height: 844 }, false]] as const) {
    const it = await open({ viewport, hasTouch: true, isMobile: true }, dark), { page, at } = it; await flower(it); assert.equal(await strokes(page), 4); await page.locator('.sketch-body').evaluate(e => { e.scrollTop = 0; });
    const cdp = await page.context().newCDPSession(page), touch = async (type: string, x: number, y: number) => { const [a, b] = await at(x, y); await cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b }] }); };
    await touch('touchStart', 70, 88); for (let i = 1; i < 9; i++) await touch('touchMove', 70 + i * 2, 88 - i * 3); await touch('touchEnd', 0, 0); await page.waitForTimeout(250); assert.equal(await strokes(page), 5, name); await shot(page, `sketch-${name}`);
    const small = await page.locator('.tile-sketch button').evaluateAll(all => all.filter(b => { const r = b.getBoundingClientRect(); return r.width && Math.min(r.width, r.height) < 36; }).map(b => b.textContent || b.getAttribute('aria-label'))); assert.deepEqual(small, [], name); assert.ok(await page.evaluate(() => { const d = document.querySelector('.sketch-body')!; return d.scrollWidth <= d.clientWidth + 1; }), name);
  }
});
test('weaker patterns wait behind “More patterns”, and a tile that was drawn is opened again and changed', async () => {
  const it = await open({ viewport: { width: 1440, height: 900 } }), { page } = it; await flower(it); await page.getByLabel('Name of the tile').fill('Porch flower'); await page.evaluate(() => { (window as any).again = true; });
  const done = (name: string) => page.getByRole('dialog', { name }).getByRole('button', { name: 'Put it on the tile' }).click(); await done('Draw your own tile'); const change = page.getByRole('button', { name: 'Change the drawing' }); await change.waitFor(); await shot(page, 'patterns-front');
  assert.equal(await page.locator('[data-pattern="half-moon"]').count(), 0); await page.getByRole('button', { name: 'More patterns (7)' }).click(); assert.equal(await page.locator('[data-pattern="half-moon"]').count(), 1); assert.equal(await page.locator('[data-pattern]').last().getAttribute('data-pattern'), 'ribbon-run'); await shot(page, 'patterns-more');
  await page.getByRole('button', { name: /^Arts and Crafts/ }).click(); assert.ok(await page.locator('[data-pattern="mission-tulip"]').isVisible(), 'a kind of nothing else shows them at once');
  const first = await page.evaluate(() => (window as any).handed[0] as string); await change.click(); assert.equal(await page.getByLabel('Name of the tile').inputValue(), 'Porch flower'); assert.equal(await strokes(page), 4); await page.waitForTimeout(250); await shot(page, 'sketch-again');
  await page.getByRole('button', { name: 'None', exact: true }).click(); await it.draw([[20, 90], [80, 94]]); assert.equal(await strokes(page), 5); await done('Change the drawing'); await change.waitFor(); const next = await page.evaluate(() => (window as any).handed[0] as string); assert.notEqual(next, first);
});
