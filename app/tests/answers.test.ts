// Where each job stands with its client, as the list of jobs says it: worked out from the approvals, change orders and papers, on the start page and through MCP.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { heardOf, standOf, standWords } from '../src/core/answers.ts';
import { approve } from '../src/core/approve.ts';
import type { Paper } from '../src/core/issue.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { writeOrder } from '../src/core/orders.ts';
import { Client } from '../server/client.ts';
import { startServer, type Running } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

const start: Job = { ...readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), approvals: [], orders: undefined, plan: undefined };
const laid = [...new Set(start.layers.map(l => l.surface))], NOW = '2027-01-10';
const agreed = (on: string, total: number | null = 4242, job = start): Job => ({ ...job, approvals: [approve(job, { by: 'Ann Example', role: 'client', on, note: '', total, surfaces: laid })] });
const wider = (job: Job): Job => { const [first, ...rest] = job.layers; return { ...job, layers: [{ ...first, joint: first.joint * 2 }, ...rest] }; };
const paper = (on: string, answer: Paper['answer'] = null, total: number | null = 4242): Paper => ({ number: 1, version: 'v', on, made: `${on}T10:00:00Z`, state: 'ready', problem: '', file: 'p.pdf', pages: 3, total, answer });
const says = (job: Job, papers: Paper[] = []) => { const s = standOf(job, papers); return s && `${s.state}: ${standWords(s, NOW)}`; };

test('a job says where it stands with its client', () => {
  assert.equal(says(start), null); assert.equal(heardOf(start), false);
  assert.equal(says(agreed('2027-01-04')), 'approved: Approved Jan 4'); assert.equal(says(agreed('2026-12-20')), 'approved: Approved Dec 20, 2026');
  const planned = (day: string) => says({ ...agreed('2027-01-04'), plan: { start: day, weekends: false, hours: 8, times: [] } });
  assert.equal(planned('2027-01-18'), 'approved: Approved, starts Jan 18'); assert.equal(planned('2027-01-10'), 'approved: Approved, started Jan 10');
  assert.equal(says(wider(agreed('2027-01-04'))), 'altered: Changed since the yes of Jan 4');
  assert.equal(says({ ...agreed('2027-01-04'), site: { ...start.site, closing: { finished: '2027-01-09', promise: '' } } }), 'finished: Finished Jan 9');
  // A yes of an architect is not one of the client.
  const own = agreed('2027-01-04'); assert.equal(says({ ...own, approvals: own.approvals.map(a => ({ ...a, role: 'designer' })) as Job['approvals'] }), null);
});
test('a paper and a change order wait until they are answered', () => {
  assert.equal(says(start, [paper('2027-01-10')]), 'waiting: Paper 1: no answer yet'); assert.equal(says(start, [paper('2027-01-09')]), 'waiting: Paper 1: no answer yet, 1 day'); assert.equal(says(start, [paper('2027-01-05')]), 'waiting: Paper 1: no answer yet, 5 days');
  assert.equal(says(start, [{ ...paper('2027-01-05'), state: 'failed' }]), null, 'one that was never finished went to nobody');
  assert.equal(says(start, [paper('2027-01-05', { said: 'changes', by: 'Ann Example', on: '2027-01-07', how: 'phone', words: 'Darker grout', approval: null })]), 'wants: Ann Example wants changes, Jan 7');
  // Said yes on the approval page instead, on the same day; and a design alone, whose price goes out later.
  assert.equal(says(agreed('2027-01-05'), [paper('2027-01-05')]), 'approved: Approved Jan 5'); assert.equal(says(agreed('2027-01-05', null), [paper('2027-01-08')]), 'waiting: Paper 1: no answer yet, 2 days');
  const now = wider(agreed('2027-01-04')), order = writeOrder(now, { on: '2027-01-08', title: 'Wider joints' });
  assert.equal(says({ ...now, orders: [order] }), 'waiting: Change order 1: no answer yet, 2 days');
  assert.equal(says({ ...now, orders: [{ ...order, state: 'agreed', settled: { by: 'Ann Example', on: '2027-01-09' } }] }), 'approved: Approved Jan 9');
});

let server: Running, browser: Browser;
before(async () => {
  server = await startServer({ port: 0, jobs, dist, version: 'v' });
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
});
test('the start page shows it on each card and finds jobs by it, and a program is told', async () => {
  const add = (job: Job, name: string) => server.store.create(writeJob({ ...job, id: name.toLowerCase(), name, client: `${name} client` }), 'app').id;
  add(start, 'Drawn'); add(agreed('2026-12-20'), 'Agreed'); add(wider(agreed('2026-12-21')), 'Altered'); const asked = add(start, 'Asked'), folder = join(server.store.dir(asked), 'sent', '1');
  mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, 'paper.json'), JSON.stringify(paper('2026-12-22')));
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(10000); page.on('pageerror', e => { throw e; }); await page.goto(server.url);
  const list = page.getByRole('region', { name: 'Your jobs' }), only = list.getByRole('group', { name: 'Where they stand' }), cards = () => list.locator('.card b').allTextContents();
  await list.getByRole('button', { name: /^Altered.*Changed since the yes of Dec 21/ }).waitFor(); await list.getByRole('button', { name: /^Asked.*Paper 1: no answer yet/ }).waitFor(); await list.getByRole('button', { name: /^Agreed.*Approved Dec 20/ }).waitFor();
  assert.equal(await list.locator('.stand').count(), 3, 'one that is only drawn says nothing');
  if (process.env.SCREENSHOTS) { await page.waitForTimeout(4000); await list.scrollIntoViewIfNeeded(); await page.screenshot({ path: join(process.env.SCREENSHOTS, 'stands.png') }); }
  await only.getByRole('button', { name: 'Waiting for an answer 1' }).click(); assert.deepEqual(await cards(), ['Asked']);
  await only.getByRole('button', { name: 'Approved 1', exact: true }).click(); assert.deepEqual(await cards(), ['Agreed']);
  await only.getByRole('button', { name: 'All 4' }).click(); assert.equal((await cards()).length, 4);
  // The answer is written down: the card follows without a reload.
  const client = new Client(server.url, 'mcp:test'); writeFileSync(join(folder, 'paper.json'), JSON.stringify(paper('2026-12-22', { said: 'changes', by: 'Ann', on: '2026-12-23', how: 'phone', words: 'x', approval: null })));
  assert.equal((await client.list()).find(j => j.id === asked)!.stand, undefined, 'an old answer is not given'); assert.equal((await client.stand(asked))!.state, 'wants'); assert.equal((await client.list()).find(j => j.id === asked)!.stand!.state, 'wants');
  await page.context().close();
});
