// A client who decides at home, in the real app: the paper is made, a program cannot answer it, and a person writes the answer down in one press, for the version on the paper.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { approvedJob } from '../src/core/approve.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const mcp = new Client(server.url, 'mcp:t'), eyes = new Eyes(server.url), tools = makeTools({ client: mcp, eyes, open: () => {} });
ending.push(() => eyes.close());
const run = async (args: Record<string, unknown>, name = 'approval') => await tools.find(t => t.name === name)!.run({ job: id, ...args }), shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;
const start = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
const { id } = await mcp.create(writeJob({ ...start, client: 'Ann Example', offer: { ...start.offer, showPrice: true, materials: false, from: 'Example Tile', lines: [{ id: 'work', text: 'Tile work', amount: 9800, optional: false }] } })), kept = async () => readJob((await mcp.read(id)).text);
const joint = async (to: string) => run({ changes: [{ at: `layers/${start.layers[0].id}`, set: { joint: to } }] }, 'edit_job');
const answer = (by: string, n = 1) => fetch(`${server.url}api/jobs/${id}/sent/${n}/answer`, { method: 'POST', headers: { 'X-Tile-By': by }, body: JSON.stringify({ said: 'yes', by: 'Ann Example', on: '2026-01-02', how: 'phone', words: '' }) });

test('the assistant makes the paper and sees it, and cannot answer it', async () => {
  assert.match((await run({})).text, /PAPER FOR THE CLIENT AT HOME\nNone yet/); await assert.rejects(run({ page: 1, copy: 'paper' }), /no paper for the client yet/);
  const said = (await run({ paper: true })).text; assert.match(said, /Paper 1, version \w{3}-\w{3}, made .*sends nothing/); assert.match(said, /No answer is written down/); assert.match(said, /still what the paper shows/);
  const [p] = (await mcp.books(id)).papers; assert.equal(p.state, 'ready', p.problem); assert.ok(p.pages >= 3 && p.pages <= 6, `${p.pages} pages`); assert.equal(p.total, 9800); assert.ok(existsSync(join(jobs, id, 'sent', '1', p.file)));
  const seen = await run({ page: p.pages, copy: 'paper' }); assert.ok(seen.jpeg!.length > 10000); if (process.env.SCREENSHOTS) writeFileSync(join(process.env.SCREENSHOTS, 'forhome-last.jpg'), seen.jpeg!);
  for (const by of ['mcp:t', 'mcp', 'launcher']) { const a = await answer(by); assert.equal(a.status, 403, by); assert.match((await a.json()).error, /Only a person/); }
  await assert.rejects(mcp.setFiles(id, 'sent', [{ name: 'paper.json', text: '{}' }]), /Not a name/);
  assert.equal((await kept()).approvals.length, 0); assert.equal((await mcp.books(id)).papers[0].answer, null);
});

test('they want changes: their words are kept with the paper, in the notes, and for the assistant', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; }); await page.goto(`${server.url}#approve=${id}`);
  const file = page.getByRole('link', { name: /Open the PDF/ }); await file.waitFor(); await file.scrollIntoViewIfNeeded(); await shot(page, 'forhome-made');
  const got = await page.request.get(await file.evaluate(a => (a as HTMLAnchorElement).href)); assert.equal((await got.body()).subarray(0, 4).toString(), '%PDF');
  await page.getByRole('button', { name: 'They want changes' }).click(); await page.getByLabel(/What they want changed/).fill('A darker floor, please'); await page.getByLabel('How they answered').selectOption('phone'); await shot(page, 'forhome-changes');
  await page.getByRole('button', { name: 'Keep what they want changed' }).click(); await page.getByText('Ann Example wants changes').waitFor(); await shot(page, 'forhome-wanted');
  assert.match((await kept()).notes, /The client wants changes \(Ann Example.*by phone.*\):\nA darker floor, please/s); assert.match((await run({})).text, /WANTS CHANGES, by phone.*“A darker floor, please”/); assert.equal((await kept()).approvals.length, 0);
  await page.close();
});

test('a yes in one press goes to the version on the paper, though the job changed since', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }); page.on('pageerror', e => { throw e; }); await page.goto(`${server.url}#approve=${id}`);
  await page.getByRole('button', { name: 'Make a new paper' }).click(); await page.getByText(/Paper 2, version/).waitFor({ timeout: 90000 }); await page.getByRole('button', { name: 'They said yes' }).waitFor();
  // A job file on disk from before the last version of the app: it is upgraded when it is read, as any other.
  const at = join(jobs, id, 'sent', '2', 'job.json'), old = JSON.parse(readFileSync(at, 'utf8')); writeFileSync(at, JSON.stringify({ ...old, schemaVersion: old.schemaVersion - 1 }));
  await joint('1/4 in'); await page.getByText('The job has changed since this paper').waitFor(); assert.match((await run({})).text, /Different in the job since that paper:\n- .*joints/);
  const yes = page.getByRole('button', { name: 'They said yes' }); await yes.click(); await yes.scrollIntoViewIfNeeded(); await shot(page, 'forhome-yes-dark');
  await page.getByRole('button', { name: /Write down their yes to version/ }).click(); await page.getByText('Ann Example said yes').waitFor(); await shot(page, 'forhome-said-dark');
  const job = await kept(), [a] = job.approvals; assert.equal(job.approvals.length, 1); assert.equal(a.total, 9800); assert.equal(approvedJob(a).layers[0].joint, start.layers[0].joint); assert.notEqual(job.layers[0].joint, start.layers[0].joint);
  const said = (await run({})).text; assert.match(said, /OUT OF DATE\. Ann Example approved.*joints/s); assert.match(said, /said yes by text or email/); assert.match(said, /Older: Paper 1.*WANTS CHANGES/);
  assert.equal((await answer('app:t', 2)).status, 409, 'one yes for one paper'); await assert.rejects(run({ paper: true }), /change order/); assert.equal((await mcp.books(id)).issues.length, 0, 'no book of a design that nobody approved');
  await page.close();
});

test('a yes to the job as it still is makes the book, and the paper is under Client too', async () => {
  const made = await mcp.create(writeJob({ ...await kept(), approvals: [], notes: '' })), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; }); await page.goto(`${server.url}#job=${made.id}`);
  await page.getByRole('button', { name: 'Client', exact: true }).click(); await page.getByRole('button', { name: 'Make the paper to send' }).click(); await page.getByRole('button', { name: 'They said yes' }).click({ timeout: 90000 }); await page.getByRole('button', { name: 'They said yes' }).scrollIntoViewIfNeeded(); await shot(page, 'forhome-client');
  await page.getByRole('button', { name: /Write down their yes/ }).click(); await page.getByText('Ann Example said yes').waitFor(); await page.getByText('Making book 1').waitFor();
  assert.equal((await mcp.books(made.id)).issues[0].number, 1); await server.close(); await page.close();
});
