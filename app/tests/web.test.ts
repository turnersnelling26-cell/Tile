// The app of a company at a web address (server.ts, `web`): closed to everybody until the first owner comes with the code, no way in with the key of the machine, tries
// counted by where they come from, and people's own assistants connected the way Claude does it. The program in front (Caddy) is played by what these tests send.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { appAt } from '../server/connect.ts';
import { papersOf } from '../server/issues.ts';
import { keyOf, placeOf } from '../server/people.ts';
import { startServer } from '../server/server.ts';

const SITE = 'https://tile.example.com', BACK = 'https://claude.ai/api/mcp/auth_callback', jobs = mkdtempSync(join(tmpdir(), 'tile-web-')), dist = mkdtempSync(join(tmpdir(), 'tile-web-dist-')); writeFileSync(join(dist, 'index.html'), 'the app');
const server = await startServer({ port: 0, jobs, dist, version: 'v', web: SITE, slow: 1500 }); after(async () => { await server.close(); for (const f of [jobs, dist]) rmSync(f, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
type Said = { status: number; said: any; text: string; headers: Record<string, string | string[] | undefined> };
/** As it arrives through the program in front: by the name of the site, with the address it came from. */
const send = (method: string, path: string, { body, headers = {}, ip = '203.0.113.7' }: { body?: string; headers?: Record<string, string>; ip?: string | null } = {}): Promise<Said> => new Promise((done, fail) => {
  const r = request({ host: '127.0.0.1', port: server.port, method, path, headers: { Host: 'tile.example.com', ...ip ? { 'X-Forwarded-For': ip } : {}, ...headers } }, a => { let text = ''; a.setEncoding('utf8').on('data', d => { text += d; }).on('end', () => { let said: any = null; try { said = JSON.parse(text); } catch { /* not JSON */ } done({ status: a.statusCode!, said, text, headers: a.headers }); }); });
  r.on('error', fail); r.end(body);
});
const browser = (ip = '203.0.113.7') => { const b = { cookie: '', async ask(method: string, path: string, body?: unknown, more: Record<string, string> = {}) { const a = await send(method, `/api/${path}`, { ip, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'X-Tile-By': 'app:t', ...b.cookie ? { Cookie: b.cookie } : {}, ...more } }), set = a.headers['set-cookie']?.[0]; if (set) { assert.match(set, /^__Host-tile=[^;]*; Path=\/; HttpOnly; SameSite=Strict; Secure; Max-Age=/); b.cookie = set.split(';')[0]; } return a; } }; return b; };
const OWNER = 'four white tiles', ANA = 'grout and sponge', OWN = 'my own long words', owner = browser(), ana = browser('198.51.100.4'), inside = new Client(server.url, 'launcher', null, () => keyOf(jobs));

test('without people it is closed, and the first owner needs the code of the server', async () => {
  server.store.create(writeJob(newJob('lake', 'Lake bath', 'in')), 'app:1'); const stranger = browser();
  assert.deepEqual((await stranger.ask('GET', 'me')).said, { on: false, who: null, web: true }); assert.equal((await stranger.ask('GET', 'jobs')).status, 401); assert.equal((await stranger.ask('GET', 'jobs', undefined, { 'X-Tile-Key': keyOf(jobs)! })).status, 401, 'the key of the machine opens nothing from outside');
  stranger.cookie = `__Host-tile=${keyOf(jobs)}`; assert.equal((await stranger.ask('GET', 'jobs')).status, 401); stranger.cookie = '';
  assert.equal((await stranger.ask('POST', 'people/start', { name: 'Eve', password: OWNER })).status, 401); assert.equal((await stranger.ask('POST', 'people/code')).status, 401); assert.equal((await fetch(`${server.url}api/jobs`)).status, 401, 'nor is it open on the machine itself');
  const { code, at } = await inside.ownerCode(); assert.equal(at, SITE); assert.match(code, /^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/); assert.ok(!readFileSync(join(jobs, '_people', 'first'), 'utf8').includes(code));
  const a = await owner.ask('POST', 'people/start', { name: 'Sam', password: OWNER, code: ` ${code.toUpperCase()} ` }); assert.equal(a.status, 200, a.text); assert.equal(a.said.who.role, 'owner'); assert.equal((await owner.ask('GET', 'jobs')).said.length, 1);
  assert.equal((await stranger.ask('POST', 'people/start', { name: 'Eve', password: OWNER, code })).status, 401); await assert.rejects(inside.ownerCode(), /on already/);
  assert.equal((await owner.ask('PUT', 'people/on', false)).status, 403, 'sign-in cannot be turned off from outside'); assert.equal((await owner.ask('POST', 'stop')).status, 403); assert.equal((await owner.ask('PUT', 'copies', { to: '/etc' })).status, 409); assert.equal((await owner.ask('PUT', 'phone', { open: true })).status, 409);
});

test('only the address of the site is answered, and other pages get nothing', async () => {
  for (const headers of [{ Host: 'evil.example' }, { Host: `127.0.0.1:${server.port}` }, { Origin: 'https://evil.example' }, { 'Sec-Fetch-Site': 'cross-site' }]) assert.equal((await send('GET', '/api/me', { headers: headers as unknown as Record<string, string> })).status, 403, JSON.stringify(headers));
  assert.equal((await send('GET', '/api/me', { headers: { Origin: SITE } })).status, 200); const page = await send('GET', '/', { headers: { 'Sec-Fetch-Site': 'cross-site' } }); assert.equal(page.status, 200); assert.equal(page.headers['x-frame-options'], 'DENY'); assert.match(String(page.headers['content-security-policy']), /frame-ancestors 'none'/);
  assert.equal((await send('POST', '/api/me/in', { body: 'x'.repeat(40000), headers: { 'X-Tile-By': 'app:t' } }).catch(() => ({ status: 413 }))).status, 413, 'nobody fills the memory before signing in');
});

test('wrong tries shut out the address they come from, not the person', async () => {
  const eve = browser('192.0.2.66'); for (let i = 0; i < 5; i++) assert.equal((await eve.ask('POST', 'me/in', { name: 'Sam', password: `wrong wrong ${i}` })).status, 401);
  assert.equal((await eve.ask('POST', 'me/in', { name: 'Sam', password: OWNER })).status, 429); assert.equal((await browser('198.51.100.9').ask('POST', 'me/in', { name: 'Sam', password: OWNER })).status, 200, 'Sam signs in from elsewhere');
  const list = browser('192.0.2.67'); let stopped = 0; for (let i = 0; i < 24; i++) if ((await list.ask('POST', 'me/in', { name: `Name ${i}`, password: 'wrong wrong 1' })).status === 429) stopped++; assert.ok(stopped >= 3, 'many names from one address');
});

/** What Claude does to be connected, up to the page where the person says yes. */
const secret = randomBytes(32).toString('base64url'), challenge = createHash('sha256').update(secret).digest('base64url');
const register = async (back = BACK) => (await send('POST', '/oauth/register', { body: JSON.stringify({ client_name: 'Claude', redirect_uris: [back] }), headers: { 'Content-Type': 'application/json' } }));
const authorize = (client: string, more: Record<string, string> = {}) => send('GET', `/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: client, redirect_uri: BACK, state: 'st&1', code_challenge: challenge, code_challenge_method: 'S256', resource: `${SITE}/mcp`, scope: 'studio', ...more })}`);
const give = (q: Record<string, string>) => send('POST', '/oauth/token', { body: new URLSearchParams(q).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
const mcp = (key: string, method: string, params: unknown = {}, id = 1) => send('POST', '/mcp', { body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-06-18' } });
const answered = (a: Said) => a.said ?? JSON.parse(a.text.split('\n').filter(l => l.startsWith('data: ')).at(-1)!.slice(6));
const tool = async (key: string, name: string, args: unknown) => { const { result } = answered(await mcp(key, 'tools/call', { name, arguments: args })); return { error: result.isError === true, text: result.content[0].text as string }; };
let key = '', next = '', client = '';

test('Claude is connected by a person who signs in and allows it, and gets keys of its own', async () => {
  const p = (await owner.ask('POST', 'people', { name: 'Ana', role: 'designer', password: ANA })).said; await ana.ask('POST', 'me/in', { name: 'ana', password: ANA }); assert.equal((await ana.ask('GET', 'me/connected')).status, 401, 'first a password of her own'); assert.equal((await ana.ask('PUT', 'me/password', { now: ANA, next: OWN })).status, 200);
  const no = await mcp('', 'tools/list'); assert.equal(no.status, 401); assert.match(String(no.headers['www-authenticate']), /resource_metadata="https:\/\/tile\.example\.com\/\.well-known\/oauth-protected-resource\/mcp"/);
  const about = (await send('GET', '/.well-known/oauth-protected-resource/mcp')).said; assert.equal(about.resource, `${SITE}/mcp`); const at = (await send('GET', '/.well-known/oauth-authorization-server')).said; assert.equal(at.issuer, about.authorization_servers[0]); assert.deepEqual(at.code_challenge_methods_supported, ['S256']);
  assert.equal((await register('https://evil.example/callback')).status, 400); for (const [back, app] of [[BACK, 'Claude'], ['http://localhost:51234/callback', 'Claude Code'], ['http://127.0.0.1/callback', 'Claude Code'], ['https://claude.ai.evil.example/api/mcp/auth_callback', null], ['http://localhost.evil.example/callback', null], ['http://a@localhost/callback', null], ['https://claude.ai/api/mcp/auth_callback?x', null]] as const) assert.equal(appAt(back), app, back);
  const made = await register(); assert.equal(made.status, 201); client = made.said.client_id;
  for (const bad of [{ redirect_uri: 'https://evil.example/' }, { code_challenge_method: 'plain' }, { resource: 'https://elsewhere.example/mcp' }]) { const a = await authorize(client, bad as unknown as Record<string, string>); assert.equal(a.status, 400); assert.equal(a.headers.location, undefined); }
  const asked = async () => /^\/#connect=([\w-]{43})$/.exec(String((await authorize(client)).headers.location))![1];
  const first = await asked(); assert.equal((await browser().ask('POST', `me/asked/${first}`, { yes: true })).status, 401); assert.deepEqual((await ana.ask('GET', `me/asked/${first}`)).said, { app: 'Claude', at: 'claude.ai' });
  const nay = new URL((await ana.ask('POST', `me/asked/${first}`, { yes: false })).said.to); assert.equal(nay.searchParams.get('error'), 'access_denied'); assert.equal((await ana.ask('POST', `me/asked/${first}`, { yes: true })).status, 404);
  const yes = async () => { const to = new URL((await ana.ask('POST', `me/asked/${await asked()}`, { yes: true })).said.to); assert.equal(to.origin + to.pathname, BACK); assert.equal(to.searchParams.get('state'), 'st&1'); assert.equal(to.searchParams.get('iss'), SITE); return to.searchParams.get('code')!; }, form = (code: string, more = {}) => give({ grant_type: 'authorization_code', code, client_id: client, redirect_uri: BACK, code_verifier: secret, resource: `${SITE}/mcp`, ...more });
  const spoiled = await yes(); assert.equal((await form(spoiled, { code_verifier: 'x'.repeat(43) })).said.error, 'invalid_grant'); assert.equal((await form(spoiled)).status, 400, 'a code counts once');
  const good = await form(await yes()); assert.equal(good.status, 200, good.text); key = good.said.access_token; next = good.said.refresh_token;
  const kept = readFileSync(join(jobs, '_people', 'connected.json'), 'utf8'); assert.ok(!kept.includes(key) && !kept.includes(next)); assert.equal((await ana.ask('GET', 'me/connected')).said.list.length, 1); assert.equal((await owner.ask('GET', 'me/connected')).said.list.length, 0); assert.ok(p.id);
  assert.equal((await send('GET', '/api/jobs', { headers: { Authorization: `Bearer ${key}` } })).status, 401, 'its key works for the assistant only');
});

test('the assistant works in the name of its person, and may do no more than they may', async () => {
  const hello = answered(await mcp(key, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })); assert.match(hello.result.instructions, /shared by a company at https:\/\/tile\.example\.com/);
  const list = answered(await mcp(key, 'tools/list')).result.tools as { name: string; inputSchema: object }[]; assert.ok(list.length > 60, String(list.length));
  // Whatever names a file of this machine is called “file”, which is what webMcp.ts refuses.
  for (const t of list) for (const [, name, about] of JSON.stringify(t.inputSchema).matchAll(/"(\w+)":\{[^{}]*"description":"([^"]*)"/g)) if (/\bpath (of|on)|on this PC/i.test(about)) assert.equal(name, 'file', `${t.name}: ${about}`);
  assert.match((await tool(key, 'list_jobs', {})).text, /Lake bath/); const made = await tool(key, 'create_job', { name: 'Hall', units: 'in' }); assert.ok(!made.error, made.text);
  const hall = server.store.list().find(j => j.name === 'Hall')!; assert.equal(server.store.lastWho(hall.id), 'Ana'); assert.match(server.store.lastBy(hall.id), /^mcp/);
  for (const [name, args] of [['price_lists', { file: join(jobs, '_people', 'key'), maker: 'X' }], ['floor_plan', { file: '/etc/passwd' }], ['scan_space', { job: hall.id, file: '/etc/passwd' }], ['picture_on_tile', { job: hall.id, file: '/etc/passwd' }]] as const) { const a = await tool(key, name, args); assert.ok(a.error && !a.text.includes('root:'), a.text); if (name !== 'picture_on_tile') assert.match(a.text, /No file can be read from here|invalid/i); }
  const back = await tool(key, 'job_copies', { do: 'bring_back', copy: 'x/2026-01-01' }); assert.ok(back.error); assert.match((await tool(key, 'show_job', { job: hall.id })).text, new RegExp(`${SITE}/#job=${hall.id}`));
  await assert.rejects(new Client(server.url, 'mcp:t', null, () => keyOf(jobs), 'nobody').list(), /Sign in/);
});

test('files an assistant saves are opened by address, by people who signed in', async () => {
  const { folder } = await new Client(server.url, 'mcp:t', null, () => keyOf(jobs)).setFiles('lake', 'package', [{ name: 'book.pdf', base64: Buffer.from('%PDF').toString('base64') }]); assert.equal(folder, `${SITE}/#files=lake`);
  assert.deepEqual((await ana.ask('GET', 'jobs/lake/files')).said.map((f: { folder: string; name: string }) => `${f.folder}/${f.name}`), ['package/book.pdf']); assert.equal((await ana.ask('GET', 'jobs/lake/files/package/book.pdf')).text, '%PDF'); assert.equal((await browser().ask('GET', 'jobs/lake/files/package/book.pdf')).status, 401);
  for (const path of ['earlier/a.json', '..%2F_people/key.txt', 'package/..%2Fjob.json', 'package/none.pdf']) assert.equal((await ana.ask('GET', `jobs/lake/files/${path}`)).status, 404, path);
});

test('keys are changed for new ones, an old one that turns up ends the connection, and so does the person or the owner', async () => {
  const again = (t: string) => give({ grant_type: 'refresh_token', refresh_token: t, client_id: client }), a = await again(next); assert.equal(a.status, 200); assert.equal((await mcp(key, 'tools/list')).status, 401, 'the key before is gone'); key = a.said.access_token;
  const b = await again(a.said.refresh_token); assert.equal(b.status, 200); assert.equal((await mcp(b.said.access_token, 'tools/list')).status, 200); assert.equal((await again(`${'0'.repeat(12)}-${'x'.repeat(43)}`)).said.error, 'invalid_grant'); assert.equal((await mcp(b.said.access_token, 'tools/list')).status, 200, 'a made-up one ends nothing');
  assert.equal((await again(next)).said.error, 'invalid_grant', 'two changes old'); assert.equal((await mcp(b.said.access_token, 'tools/list')).status, 401, 'somebody has a stolen one: nobody keeps the connection');
  const connect = async () => { const id = String((await authorize(client)).headers.location).split('=')[1], to = new URL((await ana.ask('POST', `me/asked/${id}`, { yes: true })).said.to); return (await give({ grant_type: 'authorization_code', code: to.searchParams.get('code')!, client_id: client, redirect_uri: BACK, code_verifier: secret })).said.access_token as string; };
  const one = await connect(), [{ id }] = (await ana.ask('GET', 'me/connected')).said.list; assert.equal((await owner.ask('DELETE', `me/connected/${id}`)).status, 200); assert.equal((await mcp(one, 'tools/list')).status, 200, 'not one of theirs'); await ana.ask('DELETE', `me/connected/${id}`); assert.equal((await mcp(one, 'tools/list')).status, 401);
  const two = await connect(), who = (await owner.ask('GET', 'people')).said.find((p: { name: string }) => p.name === 'Ana').id; assert.equal((await mcp(two, 'tools/list')).status, 200); await owner.ask('DELETE', `people/${who}`); assert.equal((await mcp(two, 'tools/list')).status, 401);
  assert.equal(readJob(server.store.read('lake').text).name, 'Lake bath');
});

test('the package for the server has all the server reads, and nothing people keep', () => {
  const parts = JSON.parse(/const PARTS = (\[[^\]]*\])/.exec(readFileSync(new URL('../tools/pack-server.ts', import.meta.url), 'utf8'))![1].replace(/'/g, '"')) as string[], folder = new URL('../server/', import.meta.url);
  assert.ok(!parts.some(p => /jobs|autopilot|runs|\.venv|\.env/.test(p)), String(parts));
  for (const f of readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts'))) for (const [, path] of readFileSync(new URL(f.replace(/\\/g, '/'), folder), 'utf8').matchAll(/new URL\('(\.\.\/[^']+)', import\.meta\.url\)/g)) {
    const at = new URL(path, new URL(f.replace(/\\/g, '/'), folder)).href.slice(new URL('../../', import.meta.url).href.length).replace(/\/$/, ''); if (at) assert.ok(parts.some(p => at === p || at.startsWith(`${p}/`) || p.startsWith(`${at}/`)), `${f} reads ${at}`);
  }
  for (const f of ['setup.sh', 'update.sh', 'owner-code.sh', 'ceramic.service', 'Caddyfile']) assert.ok(!readFileSync(new URL(`../../hosting/${f}`, import.meta.url), 'utf8').includes('\r'), f);
});

test('strangers cannot use up what others need', async () => {
  const at = (ip: string) => send('GET', `/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: 'x', redirect_uri: BACK, code_challenge: challenge, code_challenge_method: 'S256' })}`, { ip }), mine = String((await at('198.51.100.50')).headers.location).split('=')[1];
  for (let i = 0; i < 600; i++) await at('192.0.2.200'); assert.equal((await owner.ask('GET', `me/asked/${mine}`)).status, 200, 'a request to connect waits, whatever others send');
  const t = Date.now(), ended = await new Promise<string>(done => { const r = request({ host: '127.0.0.1', port: server.port, method: 'POST', path: '/api/me/in', headers: { Host: 'tile.example.com', 'X-Tile-By': 'app:t', 'Content-Length': '500' } }, a => { a.resume(); done(String(a.statusCode)); }); r.on('error', () => done('cut off')); r.write('{'); });
  assert.equal(ended, 'cut off'); assert.ok(Date.now() - t < 10000, 'a question that never ends');
  const id = await new Promise<number>((done, fail) => { const text = writeJob(newJob('slow', 'Slow line', 'in')), r = request({ host: '127.0.0.1', port: server.port, method: 'POST', path: '/api/jobs', headers: { Host: 'tile.example.com', 'X-Tile-By': 'app:t', Cookie: owner.cookie, 'Content-Length': String(Buffer.byteLength(text)) } }, a => { a.resume(); done(a.statusCode!); }); r.on('error', fail); r.write(text.slice(0, 9)); setTimeout(() => r.end(text.slice(9)), 2500); });
  assert.equal(id, 201, 'somebody who signed in may have a slow line');
  assert.equal(placeOf('2001:db8:1:2:aaaa::1'), placeOf('2001:DB8:1:2::9')); assert.notEqual(placeOf('2001:db8:1:2::1'), placeOf('2001:db8:1:3::1')); assert.equal(placeOf('::ffff:192.0.2.1'), '192.0.2.1'); assert.equal(placeOf('::1'), '0:0:0:0');
});

test('an assistant gets at the papers for the client with the key it works with', async () => {
  const who = (await owner.ask('GET', 'me')).said.who.id as string;
  // Without the key and the person this said “Sign in first”.
  await assert.rejects(papersOf(new Client(server.url, 'mcp:t', null, () => keyOf(jobs), who), 'lake').since(7), (e: Error) => !/[Ss]ign in/.test(e.message));
});
