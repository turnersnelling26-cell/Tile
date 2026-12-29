// Whoever watches the AI sees that the client said yes, at once and without anybody touching that window; a change after it takes the view back to work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { calling, Client } from '../server/client.ts';
import { startServer } from '../server/server.ts';
import { approve } from '../src/core/approve.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { dist, ending, jobs } from './home.ts';

test('a yes of the client ends the view for watching with “Approved”, and nothing private is shown', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 'test' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => { throw e; });
  const ai = new Client(server.url, 'mcp:test'), person = new Client(server.url, 'app:1'), end = page.getByRole('region', { name: 'The design', exact: true }), full = readJob(readFileSync(new URL('../samples/green-kitchen.json', import.meta.url), 'utf8'));
  await page.goto(`${server.url}#watch`); await page.getByRole('heading', { name: 'The wall is ready.' }).waitFor();
  const { id } = await calling.run('create_job:1', () => ai.create(writeJob({ ...full, layers: [], approvals: [], client: 'Pat Lane' })));
  const write = async (who: Client, how: (j: Job) => Job, tool = '') => { const { text, rev } = await who.read(id), go = () => who.write(id, writeJob(how(readJob(text))), rev); await (tool ? calling.run(tool, go) : go()); };
  await write(ai, j => ({ ...j, layers: full.layers }), 'lay_tile:2'); await page.locator('.caption').getByText(/^Laid /).waitFor(); await page.locator('canvas:not([data-arriving]):not([data-painting])').waitFor(); await page.waitForTimeout(4000);
  assert.equal(await end.count(), 0);
  const laid = full.surfaces.filter(s => full.layers.some(l => l.surface === s.id)).map(s => s.id);
  await write(person, j => ({ ...j, approvals: [approve(j, { by: 'Pat Lane', role: 'client', on: '2026-12-27', note: '', total: 4242, surfaces: laid })] }));
  await end.getByText('Approved', { exact: true }).waitFor(); assert.match(await page.getByRole('status').innerText(), /Approved/); assert.doesNotMatch(await page.locator('.watch').innerText(), /Pat Lane|4,?242|\$/);
  if (process.env.SCREENSHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: join(process.env.SCREENSHOTS, 'watch-approved.png') }); }
  await write(ai, j => ({ ...j, layers: j.layers.map(l => l.type === 'field' ? { ...l, joint: l.joint + 1 } : l) }), 'lay_tile:3'); await end.waitFor({ state: 'detached' });
  // A yes that comes while the step is still being shown is not lost.
  await write(person, j => ({ ...j, approvals: [approve(j, { by: 'Pat Lane', role: 'client', on: '2026-12-27', note: '', total: 4242, surfaces: laid })] })); await end.getByText('Approved', { exact: true }).waitFor();
});
