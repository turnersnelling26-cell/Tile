// What the customer picked and wished, in the real app: seen in the open job, settled, taken off and put right by a person, and back with undo.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { readJob } from '../src/core/job.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const mcp = new Client(server.url, 'mcp:t'), eyes = new Eyes(server.url), tools = makeTools({ client: mcp, eyes, open: () => {} }); ending.push(() => eyes.close());

test('the list of a session stands under the surfaces, and a person changes it', async () => {
  await tools.find(t => t.name === 'start_session')!.run({ place: 'shower', name: 'Hill shower', sizes: 'about 5 by 3, eight foot ceiling', words: 'Calm and warm, like the hills in the evening.', likes: ['warm brass'], picks: ['the calligo in almond', 'bee hive medley in purple', 'some Fireclay green'] });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: process.env.DARK ? 'dark' : 'light' })).newPage(), wishes = async () => readJob((await mcp.read('hill-shower')).text).wishes, until = async (is: (w: Awaited<ReturnType<typeof wishes>>) => boolean) => { for (let i = 0; i < 60; i++) { if (is(await wishes())) return; await new Promise(d => setTimeout(d, 250)); } assert.fail(JSON.stringify(await wishes())); };
  await page.goto(`${server.url}#job=hill-shower`); const part = page.locator('.wishes'); await part.waitFor();
  assert.match((await part.textContent())!, /What the customer wants.*3 tiles picked, 2 not settled, 1 like, their words/); await part.getByText('Daltile Calligo, Almond').waitFor(); await part.getByText('Not in the catalog').waitFor();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'wishes.png') });
  await part.getByRole('button', { name: /^Daltile Bee Hive Medley.*Black/ }).click(); await page.getByText(/“bee hive medley in purple” is Daltile Bee Hive Medley/).first().waitFor();
  await part.getByRole('button', { name: 'Remove the pick some Fireclay green' }).click(); await part.getByLabel('In their words').fill('Calm, and a little darker.'); await part.locator('summary').focus();
  assert.equal(await part.locator('[data-state]').count(), 2); if (await page.locator('#save').isVisible() && await page.locator('#save').isEnabled()) await page.locator('#save').click();
  await until(w => w?.words === 'Calm, and a little darker.' && w.picks.length === 2 && w.picks[1].state === 'sure' && w.picks[1].tiles[0].item === 'P011 8 1/2 x 10');
  for (const name of [/^Remove the pick the calligo/, /^Remove the pick bee hive/, /^Remove the like/]) await part.getByRole('button', { name }).click(); await part.getByLabel('In their words').fill(''); await part.locator('summary').focus(); await part.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await part.waitFor(); assert.equal(await part.getByLabel('In their words').inputValue(), 'Calm, and a little darker.');
});
