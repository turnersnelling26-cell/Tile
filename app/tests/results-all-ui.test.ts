// Was it worth it over all jobs, in the real app with a jobs folder: every finished job is there, one press keeps the averages, and the receipts are one file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from '../server/server.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { noUsual, readUsual, startOffer } from '../src/core/price.ts';
import { addHours, addReceipt } from '../src/core/result.ts';
import { dist, ending, jobs } from './home.ts';

type Spent = [task: 'walls' | 'wet-floors' | 'grout' | 'wet' | null, people: number, hours: number][];
/** A sample as a job that was done: a rate for the wall tile, a lump for the rest, hours and one receipt. */
function made(sample: string, id: string, name: string, rate: number, rest: number, spent: Spent, paid: number, finished: string | null): Job {
  let job = readJob(readFileSync(new URL(`../samples/${sample}.json`, import.meta.url), 'utf8')); job = { ...job, id, name }; const offer = startOffer(job, noUsual());
  job = { ...job, offer: { ...offer, labor: [...offer.labor.filter(l => l.of === 'walls').map(l => ({ ...l, rate })), { id: 'rest', text: 'Everything else', of: 'typed', count: 1, per: 'job', rate: rest, optional: false }] } };
  for (const [task, people, hours] of spent) job = { ...job, ...addHours(job, { task, people, hours, on: '2026-11-20', note: '' }) };
  job = { ...job, ...addReceipt(job, { on: '2026-11-18', kind: 'materials', from: 'Tile House', text: 'Tile and setting', amount: paid }) };
  return { ...job, site: { ...job.site, closing: finished ? { finished, promise: '' } : undefined } };
}

test('all jobs side by side, from the job that is open, and the averages kept with one press', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), { url } = server, browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(async () => { await browser.close(); await server.close(); });
  const send = async (job: Job) => assert.ok((await fetch(`${url}api/jobs`, { method: 'POST', body: writeJob(job), headers: { 'X-Tile-By': 'app:test' } })).ok);
  await send(made('kitchen-backsplash', 'ortiz', 'Ortiz kitchen', 24, 450, [['walls', 1, 9], ['grout', 1, 3]], 200, '2026-11-21')); await send(made('kitchen-backsplash', 'lane', 'Lane kitchen', 24, 450, [['walls', 1, 14], ['grout', 1, 4]], 240, '2026-12-02')); await send(made('walk-in-shower', 'smith', 'Smith shower', 26, 3900, [['walls', 2, 22], ['grout', 1, 8], ['wet', 1, 6]], 700, '2026-12-12')); await send(made('kitchen-backsplash', 'open', 'Bell kitchen', 24, 450, [['walls', 1, 2]], 180, null));
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), shot = (n: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${n}.png`) }) : null; page.setDefaultTimeout(20000); const broke: string[] = []; page.on('pageerror', e => broke.push(e.message));
  await page.goto(url); await page.getByRole('button', { name: /Ortiz kitchen/ }).first().click(); await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name: 'On site', exact: true }).click(); await page.getByRole('button', { name: 'Hours, receipts, was it worth it?' }).click(); await page.getByRole('button', { name: 'All my jobs' }).first().click();
  const rows = page.getByRole('table', { name: 'Jobs' }).locator('tbody tr'); await rows.nth(3).waitFor(); assert.equal(await rows.count(), 4); assert.match(await rows.last().innerText(), /Bell kitchen[^]*not finished/); await page.getByText('Ortiz kitchen (open now)').waitFor(); await page.getByRole('heading', { name: /pays best, but that is one job/ }).waitFor();
  await page.getByLabel('An hour has to bring in').fill('75'); await page.keyboard.press('Enter'); const learned = page.getByRole('table', { name: 'Speeds, rates and waste' }); await learned.getByText('Rate that brings in $75.00 an hour').waitFor(); await shot('all-1');
  await learned.scrollIntoViewIfNeeded(); await page.getByRole('button', { name: 'Keep these as my usual ones' }).click(); await page.getByText('Your jobs stay as they are.', { exact: false }).last().waitFor(); await page.getByRole('button', { name: 'Kept as my usual ones' }).waitFor(); await shot('all-2');
  const kept = readUsual(await (await fetch(`${url}api/shared/usual`)).text()); assert.equal(kept.hour, 75); assert.ok(kept.pace!.times.some(t => t.task === 'walls')); assert.ok(!kept.pace!.times.some(t => t.task === 'wet'), 'waterproofing was done on one job only');
  await page.getByRole('button', { name: 'Newest first' }).click(); assert.match(await rows.first().innerText(), /Smith shower/);
  const file = page.waitForEvent('download'); await page.getByRole('button', { name: 'All receipts (CSV)' }).click(); const text = await readFile(await (await file).path(), 'utf8'); assert.equal(text.trim().split('\r\n').length, 5); assert.match(text, /2026-11-18,Smith shower,[^\n]*,Tile House,Tile and setting,Materials,700,,/);
  await page.emulateMedia({ colorScheme: 'dark' }); await page.getByRole('heading', { name: 'All my jobs' }).scrollIntoViewIfNeeded(); await shot('all-dark');
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: 'light' }); for (const [i, name] of ['All my jobs', 'Every job', 'For the next jobs'].entries()) { await page.getByRole('heading', { name, exact: true }).evaluate(e => e.scrollIntoView()); await shot(`all-phone-${i + 1}`); }
  assert.ok(await page.locator('.all-jobs').evaluate(e => e.scrollWidth <= e.clientWidth), 'nothing is off to the side on a phone');
  await page.getByRole('button', { name: 'Back to this job' }).click(); await page.getByRole('region', { name: 'Was it worth it' }).waitFor(); assert.deepEqual(broke, []);
});
