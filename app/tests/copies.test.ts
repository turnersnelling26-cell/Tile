// Copies of the jobs folder in a second place, and the way back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJob, writeJob } from '../src/core/job.ts';
import { noUsual, readUsual, writeUsual } from '../src/core/price.ts';
import { newJob } from '../src/core/starter.ts';
import { Client } from '../server/client.ts';
import { Copies, staying } from '../server/copies.ts';
import { startServer } from '../server/server.ts';
import { Store, StoreError } from '../server/store.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'tile-copies-')), text = (name: string, id = 'bath') => writeJob(newJob(id, name, 'in')), refused = (words: RegExp) => (e: unknown) => e instanceof StoreError && words.test(e.message);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

test('a copy holds every job as a file that opens by itself, and follows changes by the hour', async () => {
  const jobs = folder(), to = folder(), store = new Store(jobs); let now = new Date(2026, 11, 24, 9, 0);
  const copies = new Copies(store, () => {}, { now: () => now, pc: 'Shop PC' }), at = (...p: string[]) => join(to, 'Tile copies', 'Shop-PC', ...p);
  assert.deepEqual([copies.state().to, copies.state().last], [null, null]); await assert.rejects(copies.run(), refused(/No folder/));
  assert.throws(() => copies.set('Backup'), refused(/whole path/)); assert.throws(() => copies.set(join(jobs, 'x')), refused(/inside the jobs folder/)); assert.throws(() => copies.set(join(to, 'missing')), refused(/There is no folder/));
  copies.set(`"${to}"`); await assert.rejects(copies.run(), refused(/no jobs to copy/));
  let { rev } = store.create(text('Lake bath'), 'app:1'); store.setPicture('bath', JPEG); store.setShared('usual', writeUsual({ ...noUsual(), taxPercent: 8 }), '');
  await copies.due(); assert.equal(copies.state().problem, ''); assert.deepEqual([copies.state().jobs, copies.state().behind], [1, false]);
  assert.equal(readJob(readFileSync(at('2026-12-24', 'bath', 'job.json'), 'utf8')).name, 'Lake bath'); assert.deepEqual(readFileSync(at('2026-12-24', 'bath', 'picture')), JPEG); assert.deepEqual(readdirSync(at()), ['2026-12-24']);
  // A change waits until the last copy is an hour old, and then takes its place for that day.
  ({ rev } = store.write('bath', text('Lake house bath'), rev, 'app:1')); now = new Date(2026, 11, 24, 9, 30); await copies.due(); assert.equal(copies.state().behind, true); assert.match(readFileSync(at('2026-12-24', 'bath', 'job.json'), 'utf8'), /"Lake bath"/);
  now = new Date(2026, 11, 24, 10, 1); await copies.due(); assert.match(readFileSync(at('2026-12-24', 'bath', 'job.json'), 'utf8'), /Lake house bath/);
  // Nothing changed, so nothing is copied; the choice and the last copy are still known after a restart.
  now = new Date(2026, 11, 26, 9, 0); await copies.due(); assert.deepEqual(readdirSync(at()), ['2026-12-24']); const again = new Copies(store, () => {}, { now: () => now, pc: 'Shop PC' }); assert.equal(again.state().to, to); assert.equal(again.state().behind, false);
  store.write('bath', text('Third'), rev, 'app:1'); await again.due(); assert.deepEqual(readdirSync(at()).sort(), ['2026-12-24', '2026-12-26']);
  assert.deepEqual((await again.list()).map(c => [c.copy, c.here, c.jobs[0].name, c.shared]), [['Shop-PC/2026-12-26', true, 'Third', ['usual']], ['Shop-PC/2026-12-24', true, 'Lake house bath', ['usual']]]);
});

test('jobs come back beside what is there, and everything comes back on a new PC', async () => {
  const to = folder(), store = new Store(folder()), opts = { now: () => new Date(2026, 11, 24, 9, 0), pc: 'old' }, copies = new Copies(store, () => {}, opts);
  const { rev } = store.create(text('Bath'), 'app:1'); store.create(text('Kitchen', 'kitchen'), 'app:1'); store.setPicture('kitchen', JPEG); store.setShared('usual', writeUsual({ ...noUsual(), taxPercent: 8 }), ''); copies.set(to); await copies.run();
  assert.deepEqual((await copies.bringBack('old/2026-12-24', ['bath'], 'app:1')), { jobs: [], shared: [], left: ['Bath: it is here already, exactly like this.'] });
  store.write('bath', text('Bath, spoiled'), rev, 'app:1'); store.remove('kitchen');
  const back = await copies.bringBack('old/2026-12-24', null, 'app:1'); assert.deepEqual(back.jobs.map(j => j.name).sort(), ['Bath (copy of 2026-12-24)', 'Kitchen']); assert.deepEqual(back.left, []);
  assert.equal(readJob(store.read('bath').text).name, 'Bath, spoiled', 'what is here is never written over'); assert.deepEqual(store.picture('kitchen'), JPEG);

  const fresh = new Store(folder()), there = new Copies(fresh, () => {}, { ...opts, pc: 'new' }); there.set(to); const [c] = await there.list(); assert.deepEqual([c.pc, c.here], ['old', false]);
  assert.deepEqual((await there.bringBack(c.copy, null, 'app:1')).shared, ['usual']); assert.equal(fresh.ids().length, 2); assert.equal(readUsual(fresh.shared('usual').text!).taxPercent, 8);
  // Each PC has a folder of its own in the same place, so neither writes over the other.
  await there.run(); assert.deepEqual((await there.list()).map(x => x.pc).sort(), ['new', 'old']);
  // Rates that are here already stay.
  fresh.setShared('usual', writeUsual({ ...noUsual(), taxPercent: 5 }), fresh.shared('usual').rev); assert.match((await there.bringBack(c.copy, null, 'app:1')).left.join(), /Your rates and conditions: there is one here already/); assert.equal(readUsual(fresh.shared('usual').text!).taxPercent, 5);
  // A file that was damaged in the copy is not taken for a job, and nobody gets out of the folder by a name.
  writeFileSync(join(to, 'Tile copies', 'old', '2026-12-24', 'kitchen', 'job.json'), text('Other', 'kitchen')); assert.match((await there.bringBack(c.copy, ['kitchen'], 'app:1')).left[0], /changed or damaged/);
  for (const bad of ['../2026-12-24', 'old/..', 'old/2026-12-24/..', 'old\\x/2026-12-24', '']) await assert.rejects(there.bringBack(bad, null, 'app:1'), refused(/There is no copy/)); await assert.rejects(there.bringBack(c.copy, ['../bath'], 'app:1'), refused(/There is no job/));
});

test('a disk that is not there, or a copy that breaks off, leaves the last good copy', async () => {
  const to = folder(), store = new Store(folder()), copies = new Copies(store, () => {}, { now: () => new Date(2026, 11, 24, 9, 0), pc: 'p' }), { rev } = store.create(text('Bath'), 'app:1'); copies.set(to); await copies.run();
  store.write('bath', text('Bath 2'), rev, 'app:1'); renameSync(to, `${to}-out`); await assert.rejects(copies.run(), refused(/cannot be reached. Plug the disk in/)); assert.match(copies.state().problem, /cannot be reached/); assert.equal(existsSync(to), false, 'no folder is made where the disk was'); await assert.rejects(copies.list(), refused(/cannot be reached/));
  renameSync(`${to}-out`, to); mkdirSync(join(to, 'Tile copies', 'p', '2026-12-24.new', 'half'), { recursive: true }); assert.equal((await copies.list()).length, 1, 'a half one does not count');
  await copies.run(); assert.equal(copies.state().problem, ''); assert.deepEqual(readdirSync(join(to, 'Tile copies', 'p')), ['2026-12-24']); assert.equal((await copies.list())[0].jobs[0].name, 'Bath 2');
});

test('a file that a virus scanner has open for a moment does not spoil the copy', async () => {
  const to = folder(), store = new Store(folder()), copies = new Copies(store, () => {}, { now: () => new Date(2026, 11, 24, 9, 0), pc: 'p' }), { rev } = store.create(text('Bath'), 'app:1'), own = join(to, 'Tile copies', 'p'); copies.set(to); await copies.run();
  store.write('bath', text('Bath 2'), rev, 'app:1'); const held = openSync(join(own, '2026-12-24', 'bath', 'job.json'), 'r');
  const made = copies.run(); setTimeout(() => closeSync(held), 700); await made;
  assert.equal(copies.state().problem, ''); assert.deepEqual(readdirSync(own), ['2026-12-24']); assert.equal((await copies.list())[0].jobs[0].name, 'Bath 2');
});

test('two weeks of days are kept, then one of each month, and only the app’s own folders are cleared', async () => {
  const days = Array.from({ length: 60 }, (_, i) => { const d = new Date(2026, 9, 26 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }), kept = [...staying(days)].sort();
  assert.deepEqual(days.at(-1), '2026-12-24'); assert.equal(kept.length, 17); assert.deepEqual(kept.slice(0, 4), ['2026-10-31', '2026-11-30', '2026-12-10', '2026-12-11']);
  const to = folder(), store = new Store(folder()); let now = new Date(2026, 10, 1), rev = store.create(text('0'), 'app:1').rev; const copies = new Copies(store, () => {}, { now: () => now, pc: 'p' }); copies.set(to); const own = join(to, 'Tile copies', 'p');
  mkdirSync(join(own, '2020-01-01'), { recursive: true }); writeFileSync(join(own, '2020-01-01', 'mine.txt'), 'x');
  for (let i = 0; i < 20; i++) { now = new Date(2026, 10, 1 + i); rev = store.write('bath', text(String(i + 1)), rev, 'app:1').rev; await copies.run(); }
  assert.deepEqual(readdirSync(own).sort().slice(0, 3), ['2020-01-01', '2026-11-06', '2026-11-07']); assert.equal(readdirSync(own).length, 16);
});

test('through the server: only the screen chooses the place, and stopping takes the last changes along', async () => {
  const jobs = folder(), to = folder(), s = await startServer({ port: 0, jobs, dist: folder(), version: '1' }), mcp = new Client(s.url, 'mcp:1');
  const put = (by: string, body: unknown) => fetch(`${s.url}api/copies`, { method: 'PUT', headers: { 'X-Tile-By': by }, body: JSON.stringify(body) });
  try {
    assert.equal((await put('mcp:1', { to })).status, 403); assert.equal((await put('app:1', { to: 'relative' })).status, 422); await assert.rejects(mcp.copiesNow(), /No folder for copies/);
    const { id, rev } = await mcp.create(text('Bath')); assert.equal((await put('app:1', { to })).status, 200); await mcp.copiesNow();
    const [c] = await mcp.copiesList(); assert.equal(c.jobs[0].name, 'Bath'); await mcp.write(id, text('Bath 2'), rev); assert.deepEqual((await mcp.copiesBack(c.copy, null)).jobs.map(j => j.name), [`Bath (copy of ${c.day})`]);
  } finally { await s.close(); }
  assert.equal((await new Copies(new Store(jobs)).list())[0].jobs.length, 2);
});
