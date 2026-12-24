// The jobs folder, and who may reach it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { mergeJobs } from '../src/core/merge.ts';
import { readMaterials, writeMaterials } from '../src/core/library.ts';
import { joinRatings, readAllRatings, type Rating } from '../src/core/ratings.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { startServer } from '../server/server.ts';
import { Store, StoreError } from '../server/store.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'tile-store-')), status = (n: number) => (e: unknown) => e instanceof StoreError && e.status === n;
const named = (name: string, more: Partial<Job> = {}): Job => ({ ...newJob('kitchen', name, 'in'), ...more }), wall = (id: string) => newSurface(id, id, 'wall', 1000, 500);

test('a job is kept, changed and listed, and what it was before can be had back', () => {
  const store = new Store(folder()), a = store.create(writeJob(named('Kitchen')), 'app:1');
  assert.equal(a.id, 'kitchen');
  // A second one of the same name gets a folder of its own, and the id in the file is that of the folder.
  const b = store.create(writeJob(named('Kitchen')), 'app:1');
  assert.deepEqual([b.id, readJob(store.read(b.id).text).id], ['kitchen-2', 'kitchen-2']);
  const c = store.write('kitchen', writeJob(named('Lake house')), a.rev, 'mcp:1');
  assert.notEqual(c.rev, a.rev);
  assert.deepEqual(store.list().map(j => j.name).sort(), ['Kitchen', 'Lake house']);
  const [v] = store.versions('kitchen');
  assert.equal(v.by, 'mcp');
  assert.equal(store.version('kitchen', v.version), a.text);
  // Writing the same again is no change.
  assert.equal(store.write('kitchen', c.text, c.rev, 'mcp:1').rev, c.rev);
  assert.equal(store.versions('kitchen').length, 1);
});

test('one version is kept for the changes one window makes together, and one for each change through MCP', () => {
  const store = new Store(folder());
  let { rev } = store.create(writeJob(named('0')), 'app:1');
  const as = (by: string, name: string) => { ({ rev } = store.write('kitchen', writeJob(named(name)), rev, by)); return store.versions('kitchen').length; };
  assert.deepEqual([as('app:1', '1'), as('app:1', '2'), as('app:2', '3'), as('app:2', '4'), as('mcp:1', '5'), as('mcp:1', '6'), as('app:2', '7')], [0, 0, 1, 1, 2, 3, 4]);
  assert.deepEqual(store.versions('kitchen').map(v => readJob(store.version('kitchen', v.version)).name), ['6', '5', '4', '2']);
});

test('nobody overwrites a change they have not seen, and nothing but a job is kept', () => {
  const store = new Store(folder()), { rev } = store.create(writeJob(named('A')), 'app:1');
  store.write('kitchen', writeJob(named('B')), rev, 'app:1');
  assert.throws(() => store.write('kitchen', writeJob(named('C')), rev, 'app:2'), status(409));
  assert.equal(readJob(store.read('kitchen').text).name, 'B');
  assert.throws(() => store.write('kitchen', '{"kind":"tile-job"}', store.read('kitchen').rev, 'app:1'), status(422));
  assert.throws(() => store.setPicture('kitchen', Buffer.from('<svg/>')), status(422));
  for (const id of ['../kitchen', 'a/b', '..', 'removed', '', 'C:']) assert.throws(() => store.read(id), status(400), id);
  assert.throws(() => store.setFiles('kitchen', 'earlier', []), status(400));
  assert.throws(() => store.setFiles('kitchen', 'package', [{ name: '../job.json', text: '' }]), status(400));
  assert.throws(() => store.read('nothing'), status(404));
});

test('a job taken off the list is moved, not deleted, and a damaged one is named without hiding the others', () => {
  const dir = folder(), store = new Store(dir);
  store.create(writeJob(named('Gone')), 'app:1'); store.create(writeJob({ ...named('Stays'), id: 'stays' }), 'app:1');
  store.remove('kitchen');
  assert.deepEqual(store.list().map(j => j.id), ['stays']);
  const [kept] = readdirSync(join(dir, 'removed'));
  assert.equal(readJob(readFileSync(join(dir, 'removed', kept, 'job.json'), 'utf8')).name, 'Gone');
  store.create(writeJob({ ...named('Bad'), id: 'bad' }), 'app:1');
  writeFileSync(join(dir, 'bad', 'job.json'), '{');
  assert.deepEqual(store.list().map(j => [j.id, j.problem !== '']).sort(), [['bad', true], ['stays', false]]);
});

test('the library and the ratings are kept for all jobs, checked, and never overwritten unseen', () => {
  const dir = folder(), store = new Store(dir), lib = (...names: string[]) => writeMaterials(names.map((name, i) => ({ ...newMaterial('tile'), id: `m-${i}`, name })));
  assert.deepEqual(store.shared('materials'), { text: null, rev: '' });
  const one = store.setShared('materials', lib('Slate'), '');
  assert.equal(readMaterials(store.shared('materials').text!)[0].name, 'Slate'); assert.equal(store.shared('materials').rev, one.rev);
  assert.throws(() => store.setShared('materials', lib('Other'), ''), status(409)); assert.throws(() => store.setShared('materials', '{}', one.rev), status(422));
  for (const name of ['job', '../x', 'constructor', '']) assert.throws(() => store.shared(name), status(404));
  // The first change of a day keeps what was there; later ones that day do not replace it.
  const two = store.setShared('materials', lib('Slate', 'Marble'), one.rev); store.setShared('materials', lib('Marble'), two.rev);
  const [old, ...more] = readdirSync(join(dir, 'earlier')); assert.deepEqual(more, []); assert.equal(readFileSync(join(dir, 'earlier', old), 'utf8'), lib('Slate'));
  // Something damaged is put away before it is replaced.
  writeFileSync(join(dir, 'materials.json'), '{ broken'); store.setShared('materials', lib(), store.shared('materials').rev);
  assert.ok(readdirSync(join(dir, 'earlier')).some(f => f.includes('unreadable') && readFileSync(join(dir, 'earlier', f), 'utf8') === '{ broken'));
  // The form a browser kept its ratings in is taken too.
  const r = { verdict: 'keep', reasons: [], note: 'Good' }; store.setShared('ratings', JSON.stringify({ 'batch-007': { overall: '', ratings: { a: r } } }), '');
  assert.deepEqual(readAllRatings(store.shared('ratings').text!), { 'batch-007': { overall: '', ratings: { a: r } } });
  assert.deepEqual(joinRatings({ 'batch-007': { overall: '', ratings: { a: { ...r, verdict: 'reject' } as Rating } } }, { 'batch-007': { overall: 'Fine', ratings: { a: r as Rating, b: r as Rating } } }), { 'batch-007': { overall: 'Fine', ratings: { a: { ...r, verdict: 'reject' }, b: r } } });
  assert.throws(() => store.setShared('ratings', '{"kind":"photo"}', store.shared('ratings').rev), status(422));
  assert.deepEqual(store.list(), []); // neither is a job
});

test('the server answers this PC only, refuses other sites, and stays in its folder', async () => {
  const dist = join(folder(), 'dist'), jobs = folder();
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'the app'); writeFileSync(join(dist, '..', 'secret.txt'), 'no');
  const server = await startServer({ port: 0, jobs, dist, version: 'v' });
  try {
    const ask = (path: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<{ status: number; headers: Record<string, unknown>; text: string }>((done, fail) => {
      const r = request({ host: '127.0.0.1', port: server.port, path, method, headers }, a => { let text = ''; a.on('data', d => { text += d; }).on('end', () => done({ status: a.statusCode!, headers: a.headers, text })); });
      r.on('error', fail); r.end(method === 'POST' ? writeJob(named('X')) : undefined);
    });
    const own = `127.0.0.1:${server.port}`;
    assert.equal((await ask('/')).text, 'the app');
    assert.equal((await ask('/api/hello')).status, 200);
    assert.equal((await ask('/api/hello', { Host: `localhost:${server.port}` })).status, 200);
    // Another site whose name was pointed at this PC, a page of another site, and a form on one.
    assert.equal((await ask('/api/jobs', { Host: 'evil.example' })).status, 403);
    assert.equal((await ask('/', { Host: `evil.example:${server.port}` })).status, 403);
    assert.equal((await ask('/api/jobs', { Origin: 'http://evil.example' })).status, 403);
    assert.equal((await ask('/api/jobs', { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await ask('/api/jobs', { Origin: 'null', 'X-Tile-By': 'app:1' }, 'POST')).status, 403);
    assert.equal((await ask('/api/jobs', {}, 'POST')).status, 403);
    assert.equal((await ask('/api/jobs', { Origin: 'http://evil.example' }, 'OPTIONS')).headers['access-control-allow-origin'], undefined);
    assert.deepEqual(server.store.list(), []);
    assert.equal((await ask('/api/jobs', { Origin: `http://${own}`, 'X-Tile-By': 'app:1' }, 'POST')).status, 201);
    for (const path of ['/../secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/%2e%2e/secret.txt', '/nothing.js']) assert.equal((await ask(path)).status, 404, path);
    assert.equal((await ask('/api/jobs/..%2f..')).status, 400);
    // Only one of two that read the same version gets to write.
    const one = new Client(server.url, 'mcp:1'), two = new Client(server.url, 'mcp:2'), { text, rev } = await one.read('kitchen');
    await one.write('kitchen', text.replace('"X"', '"Y"'), rev);
    await assert.rejects(two.write('kitchen', text.replace('"X"', '"Z"'), rev), /changed by someone else/);
  } finally { await server.close(); }
  assert.ok(existsSync(join(jobs, 'kitchen', 'job.json')));
});

test('changes of two people to one job go together item by item', () => {
  const base = named('Kitchen', { surfaces: [wall('a'), wall('b'), wall('c')] }), at = (j: Job, id: string, name: string): Job => ({ ...j, surfaces: j.surfaces.map(s => s.id === id ? { ...s, name } : s) }), names = (j: Job | null) => j?.surfaces.map(s => s.name);
  const mine = { ...at(base, 'a', 'mine'), client: 'Ann' }, theirs = { ...at(base, 'b', 'theirs'), surfaces: [...at(base, 'b', 'theirs').surfaces, wall('d')], notes: 'N' };
  const both = mergeJobs(base, mine, theirs)!;
  assert.deepEqual([names(both), both.client, both.notes], [['mine', 'theirs', 'c', 'd'], 'Ann', 'N']);
  // The same item: mine. Taken away by one and untouched by the other: away. Taken away by me but changed by them: kept.
  assert.deepEqual(names(mergeJobs(base, at(base, 'a', 'mine'), at(base, 'a', 'theirs'))), ['mine', 'b', 'c']);
  const without = (id: string): Job => ({ ...base, surfaces: base.surfaces.filter(s => s.id !== id) });
  assert.deepEqual(names(mergeJobs(base, without('a'), at(base, 'b', 'x'))), ['x', 'c']);
  assert.deepEqual(names(mergeJobs(base, at(base, 'b', 'x'), without('a'))), ['x', 'c']);
  assert.deepEqual(names(mergeJobs(base, without('a'), at(base, 'a', 'x'))), ['x', 'b', 'c']);
  // Something laid on a surface that is gone cannot go together.
  const laid = { ...base, layers: [newField('tile', 'Tile', 'a')] };
  assert.equal(mergeJobs(base, laid, theirs)?.layers.length, 1);
  assert.equal(mergeJobs(base, laid, without('a')), null);
});
