// The line about copies on the start page, in the real app: choose a folder, lose a job, and get it back.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

let server: Running, browser: Browser;
const to = mkdtempSync(join(tmpdir(), 'tile-second-'));
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
  ending.push(async () => rmSync(to, { recursive: true, force: true }), () => server.close(), () => browser.close());
});

test('jobs are copied to a folder the user types, and come back beside what is there', async () => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })).newPage(), part = page.getByRole('region', { name: 'Copies' });
  page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  const shot = async (name: string) => { if (process.env.SCREENSHOTS) { await part.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') }); } };
  await page.goto(server.url); await page.getByText('What are you tiling?').waitFor(); await page.waitForTimeout(300); assert.equal(await part.count(), 0, 'nothing to lose, nothing to say');
  server.store.create(writeJob({ ...newJob('lake', 'Lake bath', 'in'), client: 'Ortiz' }), 'app:9'); server.store.create(writeJob(newJob('hall', 'Hall floor', 'in')), 'app:9'); await page.reload();
  await part.getByText('Your jobs are only on this one disk.').waitFor(); await shot('copies-none');
  await part.getByRole('button', { name: 'Keep copies somewhere else' }).click();
  await part.getByLabel('Folder for copies').fill('backup'); await part.getByRole('button', { name: 'Use this folder' }).click(); await part.getByText(/Give the whole path/).waitFor();
  await part.getByLabel('Folder for copies').fill(to); await part.getByRole('button', { name: 'Use this folder' }).click();
  await part.getByText(/^Last copy today, .* to /).waitFor(); assert.ok(existsSync(join(to, 'Tile copies')));

  server.store.remove('hall'); await part.getByRole('button', { name: /Today, .*2 jobs/ }).click(); await shot('copies-open');
  await part.getByRole('button', { name: 'Bring back Hall floor' }).click(); await part.getByText('Brought back: Hall floor.').waitFor(); assert.equal(readJob(server.store.read('hall').text).name, 'Hall floor');
  await page.getByRole('region', { name: 'Your jobs', exact: true }).getByText('Hall floor').waitFor();
  await part.getByRole('button', { name: 'Bring back Lake bath' }).click(); await part.getByText('Lake bath: it is here already, exactly like this.').waitFor();
  // The disk is pulled out: it is said, and the date of the last good copy stays.
  renameSync(to, `${to}-out`); await part.getByRole('button', { name: 'Copy now' }).click(); await part.getByText(/No new copy since today.*cannot be reached/).waitFor(); await shot('copies-gone');
  renameSync(`${to}-out`, to); await part.getByRole('button', { name: 'Copy now' }).click(); await part.getByText(/^Last copy today/).waitFor();
});
