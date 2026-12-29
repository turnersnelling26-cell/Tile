// The app of a company as people meet it at its web address: the first owner, a designer, Claude let in, the files it saved. A small program in front plays Caddy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { Client as Mcp, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { readJob, writeJob } from '../src/core/job.ts';
import { Client } from '../server/client.ts';
import { keyOf } from '../server/people.ts';
import { startServer } from '../server/server.ts';
import { dist, ending, jobs } from './home.ts';

test('first owner, designer, and Claude let in by the designer', async () => {
  let to = 0, port = 0; const front = createServer((req, res) => { const on = request({ host: '127.0.0.1', port: to, method: req.method, path: req.url, headers: { ...req.headers, host: `tile.test:${port}`, 'x-forwarded-for': req.socket.remoteAddress ?? '' } }, a => { res.writeHead(a.statusCode!, a.headers); a.pipe(res); }); on.on('error', () => res.destroy()); res.on('close', () => on.destroy()); req.pipe(on); });
  await new Promise<void>(done => front.listen(0, '127.0.0.1', done)); port = (front.address() as { port: number }).port; const site = `http://tile.test:${port}`, server = await startServer({ port: 0, jobs, dist, version: 'v', web: site }); to = server.port;
  const flags = ['--host-resolver-rules=MAP tile.test 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${site}`], browser = await chromium.launch({ channel: 'msedge', args: flags }).catch(() => chromium.launch({ channel: 'chrome', args: flags })); ending.push(() => server.close(), async () => { front.closeAllConnections(); front.close(); }, () => browser.close());
  const { id } = server.store.create(writeJob({ ...readJob(readFileSync(new URL('../samples/star-entry.json', import.meta.url), 'utf8')), name: 'Star hall', client: '' }), 'app:9'), inside = new Client(server.url, 'launcher', null, () => keyOf(jobs));
  const blocked: string[] = [];
  const page = async (): Promise<Page> => { const p = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => { throw e; }); p.on('console', m => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); }); return p; }, shot = async (p: Page, name: string) => { if (process.env.SCREENSHOTS) await p.screenshot({ path: join(process.env.SCREENSHOTS, `web-${name}.png`) }); };

  const sam = await page(); await sam.goto(site); await sam.getByRole('heading', { name: 'The first owner' }).waitFor(); await sam.getByLabel('Code from the server').waitFor(); assert.equal(await sam.getByText('Star hall').count(), 0);
  const { code, at } = await inside.ownerCode(); await sam.goto(`${at}/#first=${code}`); await sam.reload(); await sam.getByLabel('Your name').fill('Sam'); await sam.getByLabel('Your password').fill('four white tiles'); await shot(sam, 'first'); await sam.getByRole('button', { name: 'Begin' }).click();
  await sam.getByText('Star hall').first().waitFor(); assert.ok(!sam.url().includes(code)); const people = sam.getByRole('region', { name: 'People' }); await people.getByRole('button', { name: 'People' }).click(); assert.equal(await people.getByRole('button', { name: 'Turn sign-in off' }).count(), 0);
  await people.getByLabel('Name', { exact: true }).fill('Ana'); await people.getByLabel(/^First password/).fill('grout and sponge'); await people.getByRole('button', { name: 'Add', exact: true }).click(); await people.getByText('Ana can sign in now').waitFor(); assert.equal(await sam.getByRole('button', { name: 'Keep copies somewhere else' }).count(), 0);

  // Claude sends Ana here. She signs in, chooses her own password, and allows it.
  const secret = randomBytes(32).toString('base64url'), back = 'http://localhost:59999/callback', client = 'claude-test', q = new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: back, state: 's', code_challenge: createHash('sha256').update(secret).digest('base64url'), code_challenge_method: 'S256', resource: `${site}/mcp` });
  const ana = await page(); await ana.route('http://localhost:59999/**', r => r.fulfill({ contentType: 'text/html', body: '<p>back in Claude</p>' })); await ana.setContent(`<a href="${site}/oauth/authorize?${q.toString().replace(/&/g, '&amp;')}">connect</a>`); await ana.getByText('connect').click();
  const door = ana.getByRole('dialog'); await door.getByLabel('Name').fill('Ana'); await door.getByLabel('Password').fill('grout and sponge'); await door.getByRole('button', { name: 'Sign in' }).click(); await door.getByLabel('Your new password').fill('my own long words'); await door.getByRole('button', { name: 'Save and go on' }).click();
  await ana.getByRole('heading', { name: 'Let Claude Code work here?' }).waitFor(); await ana.getByText('in your name, Ana').waitFor(); await shot(ana, 'let-in'); await ana.getByRole('button', { name: 'Allow it' }).click(); await ana.getByText('back in Claude').waitFor();
  const got = new URL(ana.url()).searchParams.get('code')!, keys = await (await fetch(`http://127.0.0.1:${port}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: got, client_id: client, redirect_uri: back, code_verifier: secret }) })).json() as { access_token: string }; assert.ok(keys.access_token, JSON.stringify(keys));

  // Shown on Ana's screen and not on Sam's; what it saves is behind an address. With the real MCP client.
  await ana.goto(site); await ana.getByText('Star hall').first().waitFor();
  const mcp = new Mcp({ name: 'test', version: '1' }); await mcp.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${keys.access_token}` } } })); ending.push(() => mcp.close());
  const call = async (name: string, args: Record<string, unknown>) => { const a = await mcp.callTool({ name, arguments: args }, { timeout: 180000 }), c = a.content as { type: string; text?: string }[]; assert.ok(!a.isError, JSON.stringify(c).slice(0, 400)); return c; };
  assert.match((await call('show_job', { job: id }))[0].text!, /The app is open/); await ana.waitForURL(`**/#job=${id}`); await sam.waitForTimeout(500); assert.ok(!sam.url().includes('#job=')); assert.equal(await sam.getByRole('button', { name: 'Open it' }).count(), 0);
  assert.ok((await call('look', { job: id })).some(c => c.type === 'image')); const saved = await call('save_package', { job: id }); assert.ok(saved[0].text!.includes(`Saved in ${site}/#files=${id}`), saved[0].text); assert.ok(!saved[0].text!.includes(jobs));
  await ana.goto(`${site}/#files=${id}`); await ana.reload(); await ana.getByRole('heading', { name: 'Files of this job' }).waitFor(); await ana.getByRole('link', { name: 'book.pdf' }).waitFor(); await shot(ana, 'files'); await ana.setViewportSize({ width: 390, height: 800 }); assert.ok(await ana.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a phone'); await shot(ana, 'files-phone'); await ana.setViewportSize({ width: 1280, height: 860 });
  const pdf = await ana.evaluate(async () => { const a = await fetch(document.querySelector<HTMLAnchorElement>('a[href$="book.pdf"]')!.href); return [a.status, (await a.text()).slice(0, 4)]; }); assert.deepEqual(pdf, [200, '%PDF']);
  assert.match((await call('approval', { job: id, paper: true }))[0].text!, /paper/i); assert.ok((await call('approval', { job: id, page: 1, copy: 'paper' })).some(c => c.type === 'image'), 'the paper for the client, made and read back');
  await ana.getByRole('button', { name: 'Open the job' }).click(); await ana.waitForURL(`**/#job=${id}`);

  await ana.goto(site); await ana.getByRole('button', { name: 'Ana' }).click(); const own = ana.getByRole('dialog', { name: 'Your sign-in' }); assert.equal(await own.getByLabel('Address for Claude').inputValue(), `${site}/mcp`); await own.getByText(/^Claude Code/).waitFor(); await shot(ana, 'connected');
  await own.getByRole('button', { name: 'Disconnect' }).click(); await own.getByText(/^Claude Code since/).waitFor({ state: 'detached' }); await assert.rejects(mcp.callTool({ name: 'list_jobs', arguments: {} }));
  assert.deepEqual(blocked, [], 'the page runs under its own rules for scripts');
});
