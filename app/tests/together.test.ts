// Several people in the same jobs: names go with changes, nothing one wrote is lost when both change the same thing, and copies bring back all that counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { bothChanged, mergeJobs } from '../src/core/merge.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { Copies } from '../server/copies.ts';
import { startServer } from '../server/server.ts';
import { Store } from '../server/store.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'tile-together-')), wall = (id: string, width = 1000) => newSurface(id, id, 'wall', width, 500), named = (name: string, more: Partial<Job> = {}) => writeJob({ ...newJob('bath', name, 'in'), ...more });

test('each earlier version names who changed it, also when two take turns, and after a restart', () => {
  const dir = folder(), store = new Store(dir); let { rev } = store.create(named('0'), 'app:1', 'Ana');
  const as = (by: string, name: string, who = '', keep = false) => { ({ rev } = store.write('bath', named(name), rev, by, who, keep)); return store.versions('bath').length; };
  // Taking turns every few seconds does not make a version each time: they would push out the older ones.
  assert.deepEqual([as('app:1', '1', 'Ana'), as('app:2', '2', 'Sam'), as('app:1', '3', 'Ana'), as('app:2', '4', 'Sam'), as('app:1', '5', 'Ana')], [0, 1, 1, 1, 1]); assert.deepEqual(store.versions('bath')[0].who, ['Sam', 'Ana']); assert.equal(store.list()[0].who, 'Ana');
  assert.equal(as('app:1', '6', 'Ana', true), 2, 'kept when something is written over'); assert.equal(readJob(store.version('bath', store.versions('bath')[0].version)).name, '5');
  assert.equal(as('mcp:1', '7'), 3); assert.equal(store.list()[0].who, ''); assert.equal(as('app:2', '8', 'Sam'), 4);
  const again = new Store(dir); assert.deepEqual(again.versions('bath').map(v => [v.by, v.who]), [['app', ['Sam']], ['mcp', []], ['app', ['Ana']], ['app', ['Sam', 'Ana']]]); assert.equal(again.lastWho('bath'), 'Sam');
});

test('without sign-in nothing is written beside a job', () => { const dir = folder(), store = new Store(dir), { rev } = store.create(named('a'), 'app:1'); store.write('bath', named('b'), rev, 'app:2'); assert.ok(!existsSync(join(dir, 'bath', 'who.json'))); assert.deepEqual(store.versions('bath')[0].who, []); });

test('what both changed is named, and what only one changed is not', () => {
  const base = readJob(named('Bath', { surfaces: [wall('a'), wall('b')] })), mine = { ...base, surfaces: [wall('a', 900), wall('b')], notes: 'x' }, theirs = { ...base, surfaces: [wall('a', 800), wall('b', 700), wall('c')], client: 'Ortiz' };
  assert.deepEqual(bothChanged(base, mine, theirs), ['a']); assert.deepEqual(bothChanged(base, { ...base, name: 'A' }, { ...base, name: 'B' }), ['the name of the job']); assert.deepEqual(bothChanged(base, mine, mine), []); assert.deepEqual(bothChanged(base, { ...base, surfaces: [wall('b')] }, theirs), ['a'], 'taken away here, changed there');
  // Undo of one's own step on top of theirs: theirs stays.
  const now = mergeJobs(base, { ...base, notes: 'x' }, theirs)!, undone = mergeJobs({ ...base, notes: 'x' }, base, now)!; assert.equal(undone.notes, ''); assert.equal(undone.client, 'Ortiz'); assert.equal(undone.surfaces.length, 3);
});

test('everything that counts comes back into an empty folder: jobs, pictures, books, answers and names, byte for byte', async () => {
  const from = folder(), beside = join(folder(), 'jobs-copies'), store = new Store(from), at = new Date(2026, 11, 28, 9), copies = new Copies(store, () => {}, { now: () => at, pc: 'pc', beside });
  store.create(named('Bath'), 'app:1', 'Ana'); store.setPicture('bath', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1])); const papers = { 'books/1/issue.json': '{}', 'books/1/bath-book-1.pdf': '%PDF 1', 'sent/2/paper.json': '{"answer":"yes"}', 'sent/2/job.json': '{}' };
  for (const [f, text] of Object.entries(papers)) { mkdirSync(join(from, 'bath', f, '..'), { recursive: true }); writeFileSync(join(from, 'bath', f), text); }
  assert.deepEqual([copies.state().beside, copies.state().sameDisk], [true, true]); await copies.due(); assert.equal(copies.state().problem, '');
  const empty = folder(), next = new Copies(new Store(empty), () => {}, { pc: 'new', beside }), back = await next.bringBack('pc/2026-12-28', null, 'app:1'); assert.deepEqual(back.left, []);
  for (const f of ['job.json', 'picture', 'who.json', ...Object.keys(papers)]) assert.deepEqual(readFileSync(join(empty, 'bath', f)), readFileSync(join(from, 'bath', f)), f);
  // One that was changed in the copy is not taken, and beside a job that is there no papers are put.
  writeFileSync(join(beside, 'Tile copies', 'pc', '2026-12-28', 'bath', 'books', '1', 'issue.json'), '{"x":1}'); const third = folder(), worse = await new Copies(new Store(third), () => {}, { pc: 'x', beside }).bringBack('pc/2026-12-28', null, 'app:1'); assert.match(worse.left.join(), /issue\.json in the copy was changed/); assert.ok(!existsSync(join(third, 'bath', 'books', '1', 'issue.json')));
  // Whoever stops the copies is not overruled.
  copies.set(null); assert.equal(new Copies(store, () => {}, { beside }).state().to, null);
});

test('a newer Tile copies the jobs before anything else, and leaves their files as they are until somebody changes one', async () => {
  const jobs = folder(), dist = folder(), beside = join(folder(), 'c'), store = new Store(jobs); writeFileSync(join(dist, 'index.html'), ''); store.create(named('Bath'), 'app:1');
  const file = join(jobs, 'bath', 'job.json'), old = JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))); writeFileSync(file, old); // written otherwise than this version would
  const run = async (version: string) => { const s = await startServer({ port: 0, jobs, dist, version, beside }); try { const c = new Client(s.url, 'app:1'); await c.list(); await c.gallery(); await c.read('bath'); return (await c.copies()).last; } finally { await s.close(); } };
  const first = await run('one'); assert.ok(first, 'there is a copy as soon as it answers'); assert.equal(readFileSync(file, 'utf8'), old); const [pc] = readdirSync(join(beside, 'Tile copies')), [day] = readdirSync(join(beside, 'Tile copies', pc)); assert.equal(readFileSync(join(beside, 'Tile copies', pc, day, 'bath', 'job.json'), 'utf8'), old);
  assert.equal(await run('two'), first, 'nothing changed, so nothing is copied again'); assert.equal(readFileSync(file, 'utf8'), old);
  // The first change through the newer one keeps the file as the older one wrote it, so there is a way back.
  const s = new Store(jobs); s.write('bath', named('Lake'), s.read('bath').rev, 'app:1'); assert.equal(s.version('bath', s.versions('bath')[0].version), old);
});
