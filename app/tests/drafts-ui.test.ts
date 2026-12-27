// Work that was not saved is still there after the window goes away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, stored, type } from './browser.ts';

const kept = (page: Awaited<ReturnType<typeof app>>) => page.evaluate(() => new Promise<string[]>(done => {
  const open = indexedDB.open('tile-drafts', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('drafts', { keyPath: 'key' });
  open.onsuccess = () => { const all = open.result.transaction('drafts').objectStore('drafts').getAll(); all.onsuccess = () => { open.result.close(); done(all.result.map(d => d.text)); }; };
}));
const until = async (page: Awaited<ReturnType<typeof app>>, good: (texts: string[]) => boolean) => {
  for (let i = 0; i < 60; i++) { if (good(await kept(page))) return; await page.waitForTimeout(100); }
  assert.fail(`not as expected: ${(await kept(page)).map(t => t.slice(0, 200))}`);
};

test('unsaved work comes back after a crash, and goes back into its own file', async () => {
  const page = await app();
  page.setDefaultTimeout(60000);
  await page.getByLabel('Job name').fill('Hall');
  await page.getByRole('button', { name: 'Create job' }).click();
  await page.getByRole('button', { name: 'Add rectangle' }).click();
  await until(page, t => t.length === 1);
  await save(page);
  await until(page, t => t.length === 0); // saved, so nothing is left to keep
  await type(page, 'Surface name', 'North wall');
  await until(page, t => t.length === 1 && t[0].includes('North wall'));

  await page.reload(); // the test accepts the browser's warning
  const section = page.getByRole('region', { name: 'Work that was not saved' });
  await section.getByText('Hall').waitFor();
  assert.ok(!(await stored(page)).includes('North wall'));
  await section.getByRole('button', { name: 'Continue' }).click();
  assert.equal(await page.getByLabel('Surface name').inputValue(), 'North wall');
  await page.evaluate(() => { (window as any).pickName = 'another.json'; }); // only asked for when the job has lost its file
  await save(page);
  const job = readJob(await stored(page));
  assert.equal(job.surfaces[0].name, 'North wall');
  assert.match(JSON.stringify(job.history.at(-1)), /North wall/, 'the history says what changed since the last save');
  await until(page, t => t.length === 0);
});

test('closing on purpose, and removing, leave nothing behind; a sample nobody changed is not kept', async () => {
  const page = await app(), section = page.getByRole('region', { name: 'Work that was not saved' });
  page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the kitchen backsplash sample' }).click();
  await page.waitForTimeout(1200);
  assert.deepEqual(await kept(page), []);
  await type(page, 'Surface name', 'Changed');
  await until(page, t => t.length === 1);
  await page.getByRole('button', { name: 'Close' }).click(); // the test accepts the question
  await page.getByRole('button', { name: 'Open a job file' }).waitFor();
  assert.deepEqual(await kept(page), []);
  assert.equal(await section.count(), 0);

  await page.getByRole('button', { name: 'Open the kitchen backsplash sample' }).click();
  await type(page, 'Surface name', 'Changed');
  await until(page, t => t.length === 1);
  await page.reload();
  await section.getByRole('button', { name: 'Remove' }).click();
  await section.waitFor({ state: 'detached' });
  assert.deepEqual(await kept(page), []);
});
