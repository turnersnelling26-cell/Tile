// The gallery in the real app: own designs before the samples, by room, one large, taken out and put back, and opened.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { readHidden } from '../src/core/gallery.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { sceneMark } from '../src/core/marks.ts';
import { newJob } from '../src/core/starter.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), at = { x: 0, y: 0, z: 0 };
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  ending.push(() => server.close(), () => browser.close());
});

test('own designs hang before the samples, one is shown large and opened, and what is taken out stays out', async () => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), shot = async (name: string) => { if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }); };
  page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; });
  await page.goto(server.url); await page.getByText('What are you tiling?').waitFor();
  const jpeg = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 1000; const x = c.getContext('2d')!; x.fillStyle = '#4a7f8c'; x.fillRect(0, 0, 800, 1000); return c.toDataURL('image/jpeg'); });
  const tub = { ...sample('white-star-tub'), id: 'lake', name: 'Lake bath', client: 'Ortiz family' }, picture = { id: 'p1', name: 'From the door', from: at, to: { ...at, y: 1 }, fovDeg: 50, width: 800, height: 1000, surroundings: true, made: sceneMark(tub), jpeg };
  server.store.create(writeJob({ ...tub, pictures: [{ ...picture, id: 'p0', name: 'Before', made: sceneMark(sample('emerald-shower')) }, picture] }), 'app:9'); server.store.create(writeJob(newJob('bare', 'Nothing laid', 'in')), 'app:9');
  await page.reload(); await page.getByRole('button', { name: 'Gallery' }).click();
  const frames = page.locator('.hung .frame'); await page.getByRole('button', { name: 'Show Lake bath large' }).waitFor();
  assert.equal(await frames.first().getAttribute('data-piece'), 'lake'); assert.equal(await frames.count(), 23, 'one own design and 22 samples; a job without tile has nothing to show');
  assert.ok(!(await page.locator('body').innerText()).includes('Ortiz'), 'a customer does not read who other customers are');
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.hung img')].slice(0, 4).every(i => i.naturalWidth > 0)); await shot('gallery');

  await page.getByRole('button', { name: /^Tubs/ }).click(); assert.equal(await frames.count(), 4);
  await page.getByRole('button', { name: 'Show Lake bath large' }).click(); const large = page.getByRole('dialog', { name: 'Lake bath' });
  // The picture of the design as it is now comes first, though it was made last.
  assert.match(await large.locator('.scene img').getAttribute('src') ?? '', /\/pictures\/p1\?/); await large.getByRole('list', { name: 'Tile' }).getByText('Marazzi').first().waitFor(); await shot('gallery-large');
  await large.getByRole('button', { name: 'Before', exact: true }).click(); await large.getByText('Taken before the design was last changed.').waitFor();
  await page.keyboard.press('ArrowRight'); await page.getByRole('dialog', { name: 'White star tub' }).getByText('2 of 4').waitFor(); await page.getByRole('dialog').getByRole('list', { name: 'Tile' }).waitFor();
  await page.keyboard.press('ArrowLeft'); await large.getByText('1 of 4').waitFor(); await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'detached' });

  await frames.nth(1).hover(); await page.getByRole('button', { name: 'Take out White star tub' }).click(); await page.getByRole('button', { name: 'Taken out (1)' }).waitFor(); assert.equal(await frames.count(), 3);
  await page.waitForTimeout(400); assert.deepEqual(readHidden(server.store.shared('gallery').text!), ['sample/white-star-tub']);
  await page.reload(); await page.getByRole('button', { name: 'Taken out (1)' }).click(); await page.locator('.hung li').first().hover(); await page.getByRole('button', { name: 'Put back White star tub' }).click(); await page.getByRole('button', { name: /^All rooms 23/ }).waitFor();

  // Closing a design that was opened here leads back here, and so does the assistant's word.
  await page.getByRole('button', { name: 'Show Lake bath large' }).click(); await large.getByRole('button', { name: 'Open this design' }).click(); await page.waitForFunction(() => location.hash === '#job=lake');
  await page.locator('.editor > header button.home').click(); await page.getByRole('heading', { name: 'Gallery' }).waitFor(); await page.getByRole('button', { name: 'Start page' }).click(); await page.getByText('What are you tiling?').waitFor();
  await fetch(new URL('api/gallery/show', server.url), { method: 'POST', headers: { 'X-Tile-By': 'mcp:1' } }); await page.getByRole('heading', { name: 'Gallery' }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing past the edge of a phone'); await shot('gallery-phone');
});
