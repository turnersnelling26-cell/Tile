// What a program that drives the app sees while the app is busy, cut off or stopped. The app runs in a thread of its own here, so that it alone can be kept busy.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { readJob, writeJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { Client, hello, Refused } from '../server/client.ts';
import { startServer } from '../server/server.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'tile-busy-')), kitchen = (name: string) => writeJob(newJob('kitchen', name, 'in'));

if (!isMainThread) {
  const { port } = await startServer({ port: 0, jobs: folder(), dist: folder(), version: 'test' });
  parentPort!.on('message', (ms: number) => { const until = Date.now() + ms; while (Date.now() < until); });
  parentPort!.postMessage(port);
} else {
  const wait = (ms: number) => new Promise(done => setTimeout(done, ms)), open: { close: () => unknown }[] = [];
  after(() => Promise.all(open.map(o => o.close())));
  /** A server that answers as `answer` says and counts what reached it. */
  const pretend = async (answer: (req: IncomingMessage, res: ServerResponse, n: number) => void) => {
    const got: string[] = [], s = createServer((req, res) => { req.resume(); req.on('end', () => { got.push(`${req.method} ${req.url}`); answer(req, res, got.length); }); });
    await new Promise<void>(done => s.listen(0, '127.0.0.1', done)); open.push({ close: () => { s.close(); s.closeAllConnections(); } });
    return { got, client: new Client(`http://127.0.0.1:${(s.address() as { port: number }).port}/`, 'mcp:test') };
  };
  const cut = (res: ServerResponse) => { res.socket!.resetAndDestroy(); };

  test('a question that waits while the app is busy for longer than 5 s is answered', async () => {
    const app = new Worker(fileURLToPath(import.meta.url)); open.push({ close: () => app.terminate() });
    const port = await new Promise<number>((done, fail) => { app.once('message', done); app.once('error', fail); }), client = new Client(`http://127.0.0.1:${port}/`, 'mcp:test');
    const { id, rev } = await client.create(kitchen('One')); await hello(port);
    // Three connections that were used and are quiet now, for the three questions below.
    await Promise.all([client.list(), client.list(), client.list()]); await wait(50);
    app.postMessage(6500); await wait(300);
    const start = Date.now(), [jobs, made, said] = await Promise.all([client.list(), client.create(kitchen('Two')), hello(port)]);
    assert.ok(Date.now() - start > 5000, 'it was busy all that time');
    assert.ok(jobs.some(j => j.id === id)); assert.equal(said?.app, 'tile');
    assert.equal((await client.list()).length, 2, 'the second job was made once'); assert.equal(readJob((await client.read(made.id)).text).name, 'Two');
    assert.notEqual((await client.write(id, kitchen('Three'), rev)).rev, rev);
  });

  test('what only reads is asked again when the connection breaks off, a new job is not sent twice', async () => {
    const { got, client } = await pretend((_, res, n) => { if (n % 2) cut(res); else res.end('[]'); });
    assert.deepEqual(await client.list(), []); assert.deepEqual(got.splice(0), ['GET /api/jobs', 'GET /api/jobs']);
    await assert.rejects(client.create(kitchen('One')), /not known whether this was done/); assert.deepEqual(got, ['POST /api/jobs']);
  });

  test('a change is sent again only when the job shows that it did not arrive', async () => {
    const was = kitchen('One'), next = kitchen('Two');
    for (const [now, puts] of [[{ text: was, rev: 'a' }, 2], [{ text: next, rev: 'b' }, 1], [{ text: kitchen('Another'), rev: 'c' }, 1]] as const) {
      let n = 0; const { got, client } = await pretend((req, res) => { if (req.method === 'GET') res.writeHead(200, { 'X-Tile-Rev': now.rev }).end(now.text); else if (!n++) cut(res); else res.end(JSON.stringify({ id: 'kitchen', rev: 'b' })); });
      const done = client.write('kitchen', next, 'a');
      if (now.rev === 'c') await assert.rejects(done, /not known whether this was done/); else assert.deepEqual(await done, { id: 'kitchen', rev: 'b' });
      assert.equal(got.filter(g => g.startsWith('PUT')).length, puts);
    }
  });

  test('when nobody answers, the app is started and gets what was sent, even a new job; an answer of no is not asked again', async () => {
    const spare = createServer(); await new Promise<void>(done => spare.listen(0, '127.0.0.1', done)); const { port } = spare.address() as { port: number }; await new Promise(done => spare.close(done));
    let starts = 0; const client = new Client(`http://127.0.0.1:${port}/`, 'mcp:test', async () => { if (!starts++) open.push(await startServer({ port, jobs: folder(), dist: folder(), version: 'test' })); });
    const { id, rev } = await client.create(kitchen('One')); assert.equal(starts, 1); assert.equal((await client.list()).length, 1);
    await client.write(id, kitchen('Two'), rev); await assert.rejects(client.write(id, kitchen('Three'), rev), (e: unknown) => e instanceof Refused && e.status === 409);
    await new Promise<void>(done => spare.listen(0, '127.0.0.1', done)); const none = (spare.address() as { port: number }).port; await new Promise(done => spare.close(done));
    await assert.rejects(new Client(`http://127.0.0.1:${none}/`, 'mcp:test').create(kitchen('One')), /does not answer: it is not running/);
  });
}
