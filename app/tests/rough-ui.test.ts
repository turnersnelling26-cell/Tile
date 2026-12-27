// The rough price in the real app: numbers are typed in while the client is on the phone, kept for the next call, copied as a message, and the call becomes a job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from '../server/server.ts';
import { readJob } from '../src/core/job.ts';
import { readUsual } from '../src/core/price.ts';
import { dist, ending, jobs } from './home.ts';

test('from nothing to a price on the phone, and on to a job', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), { url } = server, browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(async () => { await browser.close(); await server.close(); });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), shot = (n: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${n}.png`) }) : null; page.setDefaultTimeout(60000); const broke: string[] = []; page.on('pageerror', e => broke.push(e.message));
  await page.goto(url); await page.getByRole('button', { name: /^Rough price/ }).click(); const box = page.getByRole('dialog', { name: 'Rough price' }), type = async (label: string, v: string) => { await box.getByLabel(label, { exact: true }).fill(v); await page.keyboard.press('Tab'); };
  await box.getByText(/numbers missing/).waitFor(); await shot('rough-1'); assert.equal(await box.getByLabel('Message for the client').count(), 0);
  await box.getByRole('button', { name: 'Floor', exact: true }).click(); await type('Width', '10'); await type('Tile, cheapest, a sq ft', '4'); await type('Tile, dearest, a sq ft', '9'); await type('Mortar, grout, mat, a sq ft', '3'); await type('Set floor tile, a sq ft', '14');
  await box.getByText('$1,700 to $2,400', { exact: true }).waitFor(); assert.equal(await box.getByLabel('Width', { exact: true }).inputValue(), "10'", 'a bare 10 is feet'); assert.match(await box.getByLabel('Message for the client').inputValue(), /a floor of 10' x 8', I would expect \$1,700 to \$2,400/); await shot('rough-2');
  await box.getByRole('button', { name: 'Add another space' }).click(); await box.getByRole('group', { name: 'Kind of space, space 2' }).getByRole('button', { name: 'Shower' }).click(); await box.getByText(/numbers missing/).waitFor(); await shot('rough-3');
  await type('Board to grout, shower or tub, a sq ft', '13'); for (const [l, v] of [['Hang backer board, a sq ft', '4'], ['Waterproofing, a sq ft', '5'], ['Set shower floor tile, a sq ft', '25'], ['Set wall tile, a sq ft', '18'], ['Tile benches, curbs and sills, a sq ft', '22']]) await type(l, v);
  await box.locator('.rough-sum').getByText(/^\$[\d,]+ to \$[\d,]+$/).waitFor(); await shot('rough-4'); await page.emulateMedia({ colorScheme: 'dark' }); await shot('rough-dark'); await page.emulateMedia({ colorScheme: 'light' });
  // A rate that was mistyped is put right where it is seen.
  const sum = box.locator('.rough-sum b'), was = await sum.innerText(); await type('Set wall tile, a sq ft', '30'); await page.waitForFunction(w => document.querySelector('.rough-sum b')?.textContent !== w, was); await type('Set wall tile, a sq ft', '18'); await box.getByText(was, { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 }); await shot('rough-phone'); assert.ok(await box.locator('.rough').evaluate(e => e.scrollWidth <= e.clientWidth), 'nothing is off to the side on a phone'); await page.setViewportSize({ width: 1024, height: 700 }); await shot('rough-small');
  const kept = readUsual(await (await fetch(`${url}api/shared/usual`)).text()); assert.deepEqual([kept.rough?.tile, kept.rough?.dry, kept.rough?.wet], [[4, 9], 3, 13]); assert.equal(kept.labor.find(l => l.of === 'floors')?.rate, 14);
  await type('Client’s name', 'Pat Lane'); await box.getByRole('button', { name: 'Start this job' }).click(); await page.getByRole('navigation', { name: 'Show as' }).waitFor(); await shot('rough-job');
  const [{ id }] = await (await fetch(`${url}api/jobs`)).json() as { id: string }[], job = readJob(await (await fetch(`${url}api/jobs/${id}`)).text()); assert.equal(job.client, 'Pat Lane'); assert.ok(job.surfaces.some(s => s.name === 'Room floor')); assert.match(job.notes, /Rough price told on/); assert.deepEqual(broke, []);
});
