// Taking out the old in the real app: listed, corrected, printed and charged; and sizes of a scan that wait for the tape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('what comes out is listed under Setting, and stands in the estimate and the work plan', async () => {
  const page = await app(), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), kept = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await step('Setting');
  await page.getByRole('button', { name: 'List what comes out' }).click(); await page.getByRole('heading', { name: 'Taking out the old' }).waitFor(); await page.getByRole('button', { name: 'List what comes out' }).click();
  const list = page.getByRole('list', { name: 'Walls and floors that come out' }); await list.getByRole('listitem').first().waitFor();
  const first = (await kept()).tearout!; assert.equal(await list.getByRole('listitem').count(), first.faces.length); assert.ok(first.faces.length >= 3 && !first.faces.some(f => /curb|niche|bench/i.test(f.name)));
  const [wall] = first.faces.filter(f => f.kind === 'wall'), sum = page.locator('.old .sum'), before = await sum.textContent();
  await page.getByLabel(`Behind ${wall.name}`, { exact: true }).selectOption('mortar'); assert.notEqual(await sum.textContent(), before);
  await page.getByLabel(`Behind ${wall.name}, thick`).fill('1 1/2'); await page.keyboard.press('Enter'); await page.getByRole('button', { name: '+ Tub' }).click(); await page.getByRole('button', { name: '+ Toilet' }).click();
  await page.getByLabel('Built before 1978').selectOption('yes'); await page.getByText('The house is from before 1978').waitFor();
  const now = (await kept()).tearout!; assert.equal(now.faces.find(f => f.id === wall.id)!.behindThick, 38.1); assert.deepEqual(now.things.slice(-2).map(x => [x.name, x.keep]), [['Tub', false], ['Toilet', true]]);
  await page.locator('.old .sum').evaluate(e => e.scrollIntoView()); await shot(page, 'tearout'); await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await shot(page, 'tearout-small');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing runs off the screen'); await page.emulateMedia({ colorScheme: 'light' }); await page.setViewportSize({ width: 1440, height: 900 });
  if (process.env.SCREENSHOTS) { const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as a web page' }).click()]), sheet = await page.context().newPage(); await file.saveAs(`${process.env.SCREENSHOTS}/tearout.html`); await sheet.setViewportSize({ width: 1060, height: 1250 }); await sheet.goto(`file:///${process.env.SCREENSHOTS.replaceAll('\\', '/')}/tearout.html`); await shot(sheet, 'tearout-sheet'); await sheet.close(); }
  await page.getByRole('button', { name: '← Setting' }).click(); await page.getByRole('button', { name: 'Look at it or change it' }).first().waitFor(); await shot(page, 'tearout-setting');
  await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click(); await page.getByLabel('Rate: Take out old walls').waitFor(); assert.equal(await page.getByLabel('Rate: Tear out and haul away').count(), 0); await shot(page, 'tearout-estimate');
  await step('Install'); await page.getByRole('button', { name: 'Work plan' }).click(); await page.getByLabel('Time: Take out the old').waitFor(); await page.getByLabel('Time: Prepare walls and floors').waitFor();
});

test('a size taken by tape goes into the drawing from wherever it is asked for', async () => {
  const page = await app(), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), kept = async () => { await save(page); return readJob(await stored(page)); };
  page.setDefaultTimeout(10000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); const job = await kept(), wide = (j: Job) => { const s = j.surfaces.find(s => /back wall/i.test(s.name))!, b = bounds([s.outline]); return b.x1 - b.x0; }, high = (j: Job) => { const s = j.surfaces.find(s => /back wall/i.test(s.name))!, b = bounds([s.outline]); return b.y1 - b.y0; };
  // The same shower as if a video had given its sizes.
  const back = job.surfaces.find(s => /back wall/i.test(s.name))!, scanned: Job = { ...job, scans: [{ id: 'shower', name: 'Shower', file: 'a.mp4', on: '2026-12-24', about: 0.02, at: { x: back.place.x, y: back.place.y, z: back.place.z }, width: wide(job), depth: 900, height: high(job), taped: [], surfaces: job.surfaces.map(s => s.id) }] };
  await page.evaluate(t => (window as any).store('job.json', t), writeJob(scanned)); await page.reload(); await page.getByRole('button', { name: /^Open a (job )?file|^Open a job|^Open/ }).first().click();
  await step('Cutting'); const ask = page.getByRole('region', { name: 'Check by tape' }); await ask.waitFor(); await shot(page, 'tape');
  await ask.getByLabel('Shower, width by tape').fill('20 in'); await page.keyboard.press('Enter'); await ask.getByRole('alert').waitFor();
  const mm = wide(job) + 12.7; await ask.getByLabel('Shower, width by tape').fill(`${mm / 25.4} in`); await page.keyboard.press('Enter'); await ask.getByLabel('Shower, width by tape').waitFor({ state: 'detached' });
  const after = await kept(); assert.ok(Math.abs(wide(after) - mm) < 0.01); assert.equal(high(after), high(job)); assert.deepEqual(after.scans![0].taped, ['width']);
  await step('Buying list'); await ask.getByLabel('Shower, height by tape').waitFor(); assert.equal(await ask.getByLabel('Shower, width by tape').count(), 0);
  await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'tape-small'); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await step('Materials'); await page.getByRole('button', { name: /^(Choose|Change the) fixtures/ }).click(); await ask.getByLabel('Shower, height by tape').waitFor(); await shot(page, 'tape-glass');
  await step('On site'); await ask.getByText('By tape', { exact: true }).waitFor();
});
