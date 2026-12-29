// Sign-in: off, nothing changes; on, every address is closed to strangers, a designer may do all but what is the owner's, and the programs of this PC go on.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { cookieName, forbidden, keyOf, People } from '../server/people.ts';
import { startServer } from '../server/server.ts';

const jobs = mkdtempSync(join(tmpdir(), 'tile-people-')), dist = mkdtempSync(join(tmpdir(), 'tile-people-dist-')); writeFileSync(join(dist, 'index.html'), 'the app');
const start = () => startServer({ port: 0, jobs, dist, version: 'v' });
let server = await start(); after(async () => { await server.close(); for (const f of [jobs, dist]) rmSync(f, { recursive: true, force: true, maxRetries: 5 }); });
const OWNER = 'four white tiles', ANA = 'grout and sponge', OWN = 'my own long words';
/** One browser: it holds its cookie, and says what it was answered. */
const browser = (by = 'app:t') => { const b = { cookie: '', async ask(method: string, path: string, body?: unknown, more: Record<string, string> = {}) {
  const a = await fetch(`${server.url}api/${path}`, { method, headers: { 'X-Tile-By': by, ...b.cookie ? { Cookie: `${cookieName(server.port)}=${b.cookie}` } : {}, ...more }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), set = a.headers.get('set-cookie');
  if (set) { assert.match(set, /; HttpOnly; SameSite=Strict/); b.cookie = /^[^=]+=([^;]*)/.exec(set)![1]; } const text = await a.text(); let said: any = null; try { said = JSON.parse(text); } catch { /* not JSON */ } return { status: a.status, said, text };
} }; return b; };
const owner = browser(), ana = browser(), stranger = browser(), mcp = new Client(server.url, 'mcp:t', null, () => keyOf(jobs));
/** Every address of the server with how it is asked, read off its own code, so that a new one cannot be forgotten. */
const source = readFileSync(new URL('../server/server.ts', import.meta.url), 'utf8');
const routes = [...source.matchAll(/\bis\('([A-Z]+)', ([^)]*)\)/g)].map(m => [m[1], m[2].split(', ').map(a => a === 'true' ? 'lake' : a.slice(1, -1)).join('/')] as const).concat([['GET', 'jobs/lake/books/1/a.pdf'], ['GET', 'jobs/lake/sent/1/a.pdf'], ['GET', 'people'], ['POST', 'people'], ['PUT', 'people/on'], ['POST', 'people/start'], ['PUT', 'people/x'], ['DELETE', 'people/x']]);

test('off, everybody at this PC works as before, and an assistant cannot turn it on', async () => {
  server.store.create(writeJob(newJob('lake', 'Lake bath', 'in')), 'app:1'); server.store.create(writeJob(newJob('hall', 'Hall', 'in')), 'app:1');
  assert.deepEqual((await stranger.ask('GET', 'me')).said, { on: false, who: null }); assert.equal((await stranger.ask('GET', 'jobs')).said.length, 2); assert.ok(!existsSync(join(jobs, '_people')));
  assert.equal((await browser('mcp:t').ask('POST', 'people/start', { name: 'Bot', password: OWNER })).status, 403); assert.equal((await stranger.ask('POST', 'people', { name: 'A', role: 'designer', password: ANA })).status, 409);
  for (const [name, password, words] of [['', OWNER, /name/], ['Sam', 'short', /at least 10/], ['Sam', 'aaaaaaaaaaaa', /easy to guess/], ['Sam Sam Sam', 'sam sam sam', /easy to guess/]] as const) { const a = await owner.ask('POST', 'people/start', { name, password }); assert.equal(a.status, 422); assert.match(a.said.error, words); }
});

test('on, a stranger gets nothing at any address, and neither passwords nor what browsers hold are on the disk', async () => {
  const a = await owner.ask('POST', 'people/start', { name: ' Sam  Lee ', password: OWNER }); assert.equal(a.status, 200); assert.equal(a.said.who.name, 'Sam Lee'); assert.equal(a.said.who.role, 'owner');
  assert.ok(routes.length > 55, String(routes.length));
  for (const [how, path] of routes) if (path !== 'hello') assert.equal((await stranger.ask(how, path, how === 'GET' ? undefined : '{}')).status, 401, `${how} ${path}`);
  const hello = (await stranger.ask('GET', 'hello')).said; assert.equal(hello.app, 'tile'); assert.equal(hello.jobs, ''); assert.equal((await stranger.ask('GET', 'jobs', undefined, { 'X-Tile-Key': 'guess' })).status, 401);
  const wrong = browser(); wrong.cookie = 'x'.repeat(43); assert.equal((await wrong.ask('GET', 'jobs')).status, 401);
  const kept = readFileSync(join(jobs, '_people', 'people.json'), 'utf8'); assert.ok(!kept.includes(OWNER) && !kept.includes(owner.cookie)); assert.equal(server.store.list().length, 2, 'the folder of people is no job');
  assert.equal((await owner.ask('GET', 'jobs')).status, 200);
});

test('a designer chooses their own password first, and then may do all but what is the owner’s', async () => {
  assert.equal((await owner.ask('POST', 'people', { name: 'Ana', role: 'installer', password: ANA })).status, 422); const made = (await owner.ask('POST', 'people', { name: 'Ana', role: 'designer', password: ANA })).said; assert.equal(made.fresh, true); assert.ok(!('hash' in made) && !('salt' in made));
  assert.equal((await owner.ask('POST', 'people', { name: 'ANA', role: 'designer', password: ANA })).status, 409);
  assert.equal((await ana.ask('POST', 'me/in', { name: 'ana', password: ANA })).status, 200); assert.match((await ana.ask('GET', 'jobs')).said.error, /own password first/);
  assert.equal((await ana.ask('PUT', 'me/password', { now: ANA, next: ANA })).status, 422); assert.equal((await ana.ask('PUT', 'me/password', { now: ANA, next: OWN })).said.who.fresh, false);
  const { text, rev } = server.store.read('lake'); assert.equal((await ana.ask('PUT', 'jobs/lake', text.replace('Lake bath', 'Lake shower'), { 'X-Tile-Rev': rev })).status, 200); assert.match(server.store.read('lake').text, /Lake shower/);
  for (const [how, path] of [['DELETE', 'jobs/lake'], ['PUT', 'copies'], ['POST', 'copies/back'], ['POST', 'stop'], ['GET', 'people'], ['POST', 'people'], ['PUT', `people/${made.id}`], ['DELETE', `people/${made.id}`], ['PUT', 'people/on'], ['POST', 'people/start']]) { const a = await ana.ask(how, path, how === 'GET' ? undefined : { role: 'owner' }); assert.equal(a.status, 403, `${how} ${path}`); assert.match(a.said.error, /Only an owner/); }
  // All else, told apart without running it: scans, catalogs and papers take minutes.
  const designer = { kind: 'person' as const, person: { ...made, fresh: false } }, closed = routes.filter(([how, path]) => forbidden(designer, how, path.split('/'), 'app:t')).map(r => r.join(' ')).filter(r => !/ people/.test(r)).sort();
  assert.deepEqual([...new Set(closed)], ['DELETE jobs/lake', 'POST copies/back', 'POST stop', 'PUT copies']);
  assert.equal((await owner.ask('DELETE', 'jobs/hall')).status, 200);
});

test('the assistant works on with the key of this PC, but does not speak for people', async () => {
  const { text, rev } = await mcp.read('lake'); assert.equal((await mcp.list()).length, 1); await mcp.write('lake', text.replace('Lake shower', 'Lake bath'), rev);
  await assert.rejects(new Client(server.url, 'mcp:t').list(), /Sign in first/); const key = { 'X-Tile-Key': keyOf(jobs)! };
  for (const [how, path] of [['GET', 'people'], ['POST', 'people'], ['PUT', 'people/on'], ['DELETE', 'people/x']]) assert.equal((await browser('mcp:t').ask(how, path, how === 'GET' ? undefined : '{}', key)).status, 403, path);
  assert.match((await browser('app:t').ask('PUT', 'jobs/lake', text, key)).said.error, /speak for a person/);
});

test('a window hears nothing more once its person is removed, and the last owner stays', async () => {
  const hearing = await fetch(`${server.url}api/events`, { headers: { Cookie: `${cookieName(server.port)}=${ana.cookie}` } }), read = hearing.body!.getReader(); await read.read();
  const people = (await owner.ask('GET', 'people')).said as { id: string; name: string }[], id = (n: string) => people.find(p => p.name === n)!.id;
  assert.equal((await owner.ask('DELETE', `people/${id('Sam Lee')}`)).status, 422); assert.equal((await owner.ask('PUT', `people/${id('Sam Lee')}`, { role: 'designer' })).status, 422);
  assert.equal((await owner.ask('DELETE', `people/${id('Ana')}`)).status, 200); for (;;) if ((await read.read()).done) break;
  assert.equal((await ana.ask('GET', 'jobs')).status, 401); assert.equal((await ana.ask('POST', 'me/in', { name: 'Ana', password: OWN })).status, 401);
});

test('somebody stays signed in when Tile starts again, out is out, and a list that cannot be read opens nothing', async () => {
  await server.close(); server = await start(); assert.equal((await owner.ask('GET', 'jobs')).status, 200);
  const held = owner.cookie; await owner.ask('POST', 'me/out'); owner.cookie = held; assert.equal((await owner.ask('GET', 'jobs')).status, 401, 'also with what the browser held before');
  const bad = mkdtempSync(join(tmpdir(), 'tile-people-bad-')); mkdirSync(join(bad, '_people')); for (const text of ['{"on":', '{"on":true,"people":[],"sessions":[]}']) { writeFileSync(join(bad, '_people', 'people.json'), text); assert.throws(() => new People(bad), /cannot be read/); } rmSync(bad, { recursive: true });
});

test('guessing has to wait, also with many guesses at once, and nobody learns which names there are', async () => {
  const tries = await Promise.all(Array.from({ length: 9 }, (_, i) => stranger.ask('POST', 'me/in', { name: 'Sam Lee', password: `wrong guess ${i}` }))); assert.deepEqual(tries.map(t => t.status).sort(), [401, 401, 401, 401, 401, 429, 429, 429, 429]);
  assert.match((await stranger.ask('POST', 'me/in', { name: 'sam lee', password: OWNER })).said.error, /Wait \d+ seconds/, 'also the right one'); const nobody = await stranger.ask('POST', 'me/in', { name: 'Nobody', password: OWNER }); assert.equal(nobody.said.error, tries.find(t => t.status === 401)!.said.error);
});

test('an owner who forgot the password turns sign-in off at this PC, and on again with a new one; the others are kept', async () => {
  const launcher = new Client(server.url, 'launcher', null, () => keyOf(jobs)); await launcher.signInOff(); assert.equal((await stranger.ask('GET', 'jobs')).status, 200);
  await stranger.ask('POST', 'people/start', { name: 'sam lee', password: 'another set of words' }); const list = (await stranger.ask('GET', 'people')).said; assert.equal(list.length, 1); assert.equal(list[0].role, 'owner');
});
