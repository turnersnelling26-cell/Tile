// What is decided and what is missing, at the head of Setting, Install and On site; and the 3D picture, which nothing at the bottom covers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { app, save, shot, stored } from './browser.ts';

test('Setting says what is missing, goes there, and Install says the same', async () => {
  const page = await app({ viewport: { width: 1366, height: 768 } }), step = (name: string) => page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name, exact: true }).click(); page.setDefaultTimeout(15000);
  await page.getByRole('button', { name: 'Open the marble bathroom sample' }).click(); await step('Setting');
  const head = page.getByRole('region', { name: 'What is decided' }), tile = (name: string) => head.getByRole('button', { name: new RegExp(`^${name}`) });
  // Board, tray and curb of the system keep the water out by themselves: nothing is missing, though no membrane is named.
  await head.getByRole('heading', { name: 'Everything behind and around the tile is decided' }).waitFor(); assert.match(await tile('Waterproofing').innerText(), /Tight board, tray and curb/);
  assert.match(await page.locator('.under ol').innerText(), /Plywood or OSB\s+DITRA\s+ALL-SET/); await shot(page, 'standing-decided');

  // The same job without the mortar of one wall: one thing is open, and pressing it opens that wall.
  await save(page); const job = readJob(await stored(page)), wall = job.surfaces.find(s => s.name === 'Shower left wall')!, open = { ...job, layers: job.layers.map(l => l.surface === wall.id ? { ...l, mortar: null } : l) };
  const next = await app({ viewport: { width: 1366, height: 768 } }), go = (name: string) => next.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name, exact: true }).click(); next.setDefaultTimeout(15000);
  await next.evaluate(t => (window as any).store('job.json', t), writeJob(open)); await next.getByRole('button', { name: 'Open a job file' }).click(); await go('Setting');
  const list = next.getByRole('region', { name: 'What is decided' }); await list.getByRole('heading', { name: '1 thing still to decide behind and around the tile' }).waitFor();
  const mortar = list.getByRole('button', { name: /^Mortar/ }); assert.match(await mortar.innerText(), /Missing under 1 of 13/); await mortar.click(); await next.getByRole('heading', { name: 'Shower left wall', exact: true }).waitFor(); await next.locator('.under').getByText('Mortar: not chosen yet').waitFor(); await shot(next, 'standing-open');
  await go('Install'); const ready = next.getByRole('region', { name: 'Ready for the crew' }), behind = ready.getByRole('button', { name: /^Behind the tile/ }); assert.match(await behind.innerText(), /Open: mortar/);
  await ready.getByRole('button', { name: /^First day/ }).click(); await next.getByLabel('First day').waitFor(); await next.getByRole('button', { name: 'Sheets', exact: true }).click(); await behind.click(); await list.waitFor();
  await go('On site'); const site = next.getByRole('region', { name: 'How far the site is' }); assert.match(await site.innerText(), /0 of 13 surfaces/); await next.getByRole('img', { name: 'Sides of Shower left wall' }).waitFor();
});

test('the views in 3D stand under the picture and never over it', async () => {
  const page = await app({ viewport: { width: 1366, height: 768 } }); page.setDefaultTimeout(30000);
  await page.getByRole('button', { name: 'Open the walk-in shower sample' }).click(); await page.getByRole('navigation', { name: 'Show as' }).getByRole('button', { name: '3D view', exact: true }).click(); await page.locator('canvas.live[data-drawn]').waitFor();
  const [room, dock] = [(await page.locator('canvas.live').boundingBox())!, (await page.getByRole('group', { name: 'Views' }).boundingBox())!]; assert.ok(room.y + room.height <= dock.y + 1, `the picture ends at ${room.y + room.height}, the views begin at ${dock.y}`); assert.ok(room.height > 390, `the picture is ${room.height} high`);
});
