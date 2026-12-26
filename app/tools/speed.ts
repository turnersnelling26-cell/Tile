// How long the screen stands still while somebody works: opens each sample, goes through its surfaces, moves the tile and opens every step. Prints what blocks it for more than 0.1 s, in ms.
// node tools/speed.ts [part of a sample's name]
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
const root = fileURLToPath(new URL('..', import.meta.url)), outDir = join(root, 'node_modules', '.app-tests', `speed-${process.pid}`);
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ channel: 'msedge' });
const only = process.argv[2];
try {
  for (const sample of ['Hill Country shower','Marble bathroom','walk-in shower','kitchen backsplash','entryway','rose','mural','mosaic']) {
    if (only && !sample.includes(only)) continue;
    const page = await (await browser.newContext({ viewport: { width: 1400, height: 850 } })).newPage();
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.addInitScript(() => { const w = window as any; w.long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) w.long.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true }); });
    await page.goto(server.resolvedUrls!.local[0]); await page.waitForTimeout(600);
    // What blocks the screen is told only after it is over, so a wait that was itself held up must not end the measuring.
    const quiet = async () => { for (let last = -1, now = 0; now !== last;) { last = now; await page.waitForTimeout(150); now = await page.evaluate(() => (window as any).long.length); } };
    const run = async (name: string, f: () => Promise<unknown>, settle?: () => Promise<unknown>) => { await page.evaluate(() => { (window as any).long = []; }); await f(); await page.waitForTimeout(700); if (settle) await settle(); await quiet(); const l: number[] = await page.evaluate(() => (window as any).long); if (l.length && Math.max(...l) > 100) console.log(sample, '|', name, '|', l.join(' ')); };
    await run('open', () => page.getByRole('button', { name: new RegExp(`Open the ${sample}`, 'i') }).first().click());
    const list = page.getByRole('complementary', { name: 'Surfaces' }).locator('.surfaces button');
    const n = await list.count();
    for (let i = 0; i < n; i++) { const name = await list.nth(i).getAttribute('aria-label'); await run(`choose ${name}`, () => list.nth(i).click());
      const mv = page.getByRole('button', { name: 'Move tile', exact: true });
      if (await mv.count() && await mv.isEnabled()) { await mv.click(); await page.waitForTimeout(200);
        await run(`nudge ${name}`, () => page.keyboard.press('ArrowRight'));
        await page.mouse.move(700, 450); await page.mouse.down();
        await run(`drag 3 steps ${name}`, async () => { for (const d of [10, 20, 30]) { await page.mouse.move(700 + d, 450); await page.waitForTimeout(50); } });
        await run(`drop ${name}`, () => page.mouse.up()); await page.getByRole('button', { name: 'Look round', exact: true }).click(); } }
    /** Until the 3D view is there with all its stone, not only with what stands in for it. */
    const inFull = async () => { const from = Date.now(), first = await page.waitForFunction(() => (document.querySelector('canvas.live') as HTMLElement | null)?.dataset.seen, null, { timeout: 60000 }).then(() => Date.now() - from); await page.waitForFunction(() => (document.querySelector('canvas.live') as HTMLElement).dataset.drawn, null, { timeout: 60000 }); console.log(sample, '|', `3D seen after ${first + 700} ms, finished after ${Date.now() - from + 700} ms`); };
    for (const tab of ['3D view','Materials','Setting','Buying list','Estimate','Cutting','Install','On site','Client','Drawing']) await run(`tab ${tab}`, () => page.getByRole('navigation').getByRole('button', { name: tab, exact: true }).click(), tab === '3D view' ? inFull : undefined);
    await page.context().close();
  }
} finally { await browser.close(); await server.close(); await rm(outDir, { recursive: true, force: true, maxRetries: 5 }); }
