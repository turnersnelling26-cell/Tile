// From the assistant's question to the finished book, in the real app: the page a person approves on, the book that follows by itself, and what happens to it after a change.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, type Page } from 'playwright-core';
import { Client } from '../server/client.ts';
import { Eyes } from '../server/eyes.ts';
import { readPlan } from '../server/readers/plan.ts';
import { startServer } from '../server/server.ts';
import { makeTools } from '../server/tools.ts';
import type { Issue } from '../src/core/issue.ts';
import { approve } from '../src/core/approve.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { versionOf } from '../src/share/stamp.ts';
import { dist, ending, jobs } from './home.ts';

const server = await startServer({ port: 0, jobs, dist, version: 't' }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
ending.push(() => server.close(), () => browser.close());
const mcp = new Client(server.url, 'mcp:t'), person = new Client(server.url, 'app:t'), eyes = new Eyes(server.url), opened: string[] = [], tools = makeTools({ client: mcp, eyes, open: hash => opened.push(hash) });
ending.push(() => eyes.close());
const run = async (name: string, args: Record<string, unknown>) => await tools.find(t => t.name === name)!.run(args), shot = (page: Page, name: string) => process.env.SCREENSHOTS ? page.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null;
const start = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
const priced = { ...start, client: 'Ann Example', offer: { ...start.offer, showPrice: true, from: 'Example Tile\n1 Main Street', lines: [{ id: 'work', text: 'Tile work', amount: 9800, optional: false }] } };
const { id } = await mcp.create(writeJob(priced)), kept = async () => readJob((await mcp.read(id)).text);
const settled = async (n: number): Promise<Issue> => { for (let i = 0; i < 400; i++) { const x = (await mcp.books(id)).issues.find(b => b.number === n); if (x && x.state !== 'making') return x; await new Promise(d => setTimeout(d, 300)); } throw new Error(`Book ${n} was not finished.`); };
const pageOf = async (i: Issue, copy: string, n = 1) => { const f = i.files.find(f => f.copy === copy)!; return (await readPlan(f.name, readFileSync(join(jobs, id, 'books', String(i.number), f.name)), n)).sheet; }, text = (s: Awaited<ReturnType<typeof pageOf>>) => s.words.map(w => w.s).join(' ').replace(/\s+/g, ' ');

test('the assistant can lead to the page and not approve', async () => {
  const said = (await run('approval', { job: id })).text;
  assert.match(said, /APPROVAL: not approved yet/); assert.match(said, /ASK THE USER.*Days/s); assert.match(said, /Price: \$9,800/); assert.match(said, /BOOKS\nNone yet/);
  assert.match((await run('approval', { job: id, open: true })).text, /Opened the approval page/); assert.deepEqual(opened, [`#approve=${id}`]);
  assert.ok((await kept()).pictures.length >= 3, 'the page has pictures');
  await assert.rejects(run('approval', { job: id, page: 1 }), /made once a person has approved/); await assert.rejects(run('approval', { job: id, make: true }), /is not approved/);
  const { text: now, rev } = await mcp.read(id), was = readJob(now), forged = { ...was, approvals: [approve(was, { by: 'Ann Example', role: 'client', on: '2026-12-25', note: '', total: null, surfaces: was.surfaces.map(s => s.id) })] };
  await assert.rejects(mcp.write(id, writeJob(forged), rev), /Only a person can record/); await assert.rejects(mcp.create(writeJob(forged)), /Only a person can record/);
  assert.equal((await kept()).approvals.length, 0);
});

test('a person approves, the book is made from that version, and a change puts it out of date', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; });
  await page.goto(`${server.url}#approve=${id}`); const yes = page.getByRole('button', { name: 'Approve the design and the price' }); await yes.waitFor(); await page.getByText('Not settled yet').waitFor(); await shot(page, 'approve'); if (process.env.SCREENSHOTS) { await page.getByRole('heading', { name: 'What goes where' }).evaluate(h => h.scrollIntoView()); await shot(page, 'approve-places'); await page.getByRole('heading', { name: 'Price' }).evaluate(h => h.scrollIntoView({ block: 'end' })); await shot(page, 'approve-goods'); await page.getByRole('button', { name: 'Look round' }).click(); await page.waitForTimeout(3000); await page.getByRole('button', { name: 'Look round' }).scrollIntoViewIfNeeded(); await shot(page, 'approve-live'); }
  assert.equal(await page.getByLabel('Name of the client').inputValue(), 'Ann Example'); assert.ok(await page.getByText('$9,800.00').count());
  // The assistant changes the job while the page is read: the page says so and shows the new state.
  await run('edit_job', { job: id, changes: [{ at: '', set: { notes: 'Changed meanwhile' } }] }); await page.getByText('Changed a moment ago by the assistant').waitFor();
  await yes.click(); await page.getByText('Approved by Ann Example').first().waitFor(); await page.getByText(/^Making book 1/).waitFor(); await shot(page, 'approve-making');
  const one = await settled(1), job = await kept(); assert.equal(one.state, 'ready', one.problem); assert.equal(one.version, versionOf(job)); assert.deepEqual(one.files.map(f => f.copy), ['complete', 'client', 'installer', 'buyer']);
  const cover = text(await pageOf(one, 'client')); assert.match(cover, /Approved by Ann Example on .* Book 1, version \w{3}-\w{3}/); assert.ok(cover.includes(one.version)); assert.doesNotMatch(cover, /not approved/i);
  await page.getByRole('link', { name: /Installer’s copy/ }).waitFor(); await shot(page, 'approve-ready');
  const got = await page.request.get(await page.getByRole('link', { name: /Installer’s copy/ }).evaluate(a => (a as HTMLAnchorElement).href)); assert.equal(got.headers()['content-type'], 'application/pdf'); assert.equal((await got.body()).subarray(0, 4).toString(), '%PDF');
  const seen = await run('approval', { job: id, page: 1, copy: 'installer' }); assert.match(seen.text, /Book 1, .*installer\.pdf, page 1 of \d+/); assert.ok(seen.jpeg!.length > 10000);
  assert.match((await run('approval', { job: id })).text, /approved as it is now, by Ann Example.*Book 1, version .* is ready\. In /s);
  // Nothing that the client sees changed: still approved. Another joint is another design.
  await run('edit_job', { job: id, changes: [{ at: '', set: { notes: 'Only a note' } }] }); assert.match((await run('approval', { job: id })).text, /approved as it is now/);
  const layer = job.layers.find(l => l.type === 'field')!; await run('edit_job', { job: id, changes: [{ at: `layers/${layer.id}`, set: { joint: '1/4 in' } }] });
  await page.getByText('Out of date.').waitFor(); await page.getByText('needs a change order').waitFor(); await shot(page, 'approve-changed');
  const old = (await run('approval', { job: id })).text; assert.match(old, /OUT OF DATE\. Ann Example approved.*joints/s); assert.match(old, /change_orders/); assert.match(old, /is ready, but OUT OF DATE/);
  assert.equal((await mcp.books(id)).issues.length, 1, 'a change alone makes no book');
  await page.close();
});

test('the client agrees to the change order: book 2 says what changed, and book 1 stays as it was', async () => {
  const first = readFileSync(join(jobs, id, 'books', '1', (await settled(1)).files[0].name));
  await run('change_orders', { job: id, write: { title: 'Wider joints' } });
  await assert.rejects(async () => { const { text, rev } = await mcp.read(id), j = readJob(text); await mcp.write(id, writeJob({ ...j, orders: j.orders!.map(o => ({ ...o, state: 'agreed' as const, settled: { by: 'Ann Example', on: '2026-12-26' } })) }), rev); }, /Only a person/);
  const { text: now, rev } = await person.read(id), j = readJob(now); await person.write(id, writeJob({ ...j, orders: j.orders!.map(o => ({ ...o, state: 'agreed' as const, settled: { by: 'Ann Example', on: '2026-12-26' } })) }), rev);
  const two = await settled(2); assert.equal(two.state, 'ready', two.problem); assert.equal(two.on, '2026-12-26');
  for (const copy of ['installer', 'client']) { let found = ''; for (let n = 2; n < 6 && !found; n++) { const t = text(await pageOf(two, copy, n)); if (/Since book 1/.test(t) && /takes the place/.test(t)) found = t; } assert.match(found, /This is book 2\. It takes the place of book 1.*joints: /, copy); }
  if (process.env.SCREENSHOTS) for (const n of [1, 2, 3]) writeFileSync(join(process.env.SCREENSHOTS, `book2-${n}.jpg`), (await run('approval', { job: id, page: n, copy: 'installer' })).jpeg!);
  assert.deepEqual(readFileSync(join(jobs, id, 'books', '1', (await settled(1)).files[0].name)), first);
  // Going back to an earlier version keeps what a person wrote down.
  const versions = await mcp.versions(id); await run('undo', { job: id, version: versions.at(-1)!.version }); const back = await kept(); assert.equal(back.approvals.length, 1); assert.equal(back.orders!.length, 1);
  assert.match((await run('approval', { job: id })).text, /BOOKS\nBook 2, .*Older: book 1/s);
});

test('the page is reached from Client, and an open app is asked instead of taken over', async () => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 700 }, colorScheme: 'dark' }); page.on('pageerror', e => { throw e; }); await page.goto(`${server.url}#job=${id}`);
  await page.getByRole('button', { name: 'Client', exact: true }).click(); await page.getByText('Out of date.').waitFor(); await shot(page, 'approve-client');
  assert.match((await run('approval', { job: id, open: true })).text, /The app is open/); await page.getByText('The assistant asks you to approve').waitFor(); await page.getByRole('button', { name: 'Look at it' }).click();
  await page.getByRole('heading', { name: 'What goes where' }).waitFor(); await shot(page, 'approve-dark'); await page.getByRole('button', { name: 'Open the job' }).click();
  await page.getByRole('button', { name: 'Client', exact: true }).click(); await page.getByRole('button', { name: 'Open the approval page' }).click(); await page.getByRole('heading', { name: 'What goes where' }).waitFor();
});
