// The app's own web server. It gives the app to the browser, keeps the jobs (store.ts) and tells every open window when one changes.
//
// It is for this PC only: it listens on 127.0.0.1, answers only to that name (so a site cannot reach it by pointing its own name here), refuses
// what other sites' pages send, and gives no page of another site leave to read an answer.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { Store, StoreError, pictureType } from './store.ts';

export const HOST = '127.0.0.1';
/** Pictures and photos are inside the job, so a job can be large. */
const LARGEST = 300 * 1024 * 1024;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
/** What the windows hear. `by` is whoever did it, as they named themselves. */
export type Told = { type: 'job' | 'removed' | 'show' | 'shared'; /** Of the job, or the name of what is shared. */ id: string; rev?: string; by: string };
export type Hello = { app: 'tile'; version: string; jobs: string; /** App windows that are open. */ windows: number };
export type Running = { url: string; port: number; store: Store; close: () => Promise<void> };

export async function startServer({ port, jobs, dist, version, idle, onStop }: {
  port: number; /** The folder of jobs. */ jobs: string; /** The built app. */ dist: string; version: string;
  /** Stops by itself after this long (ms) without an open window or a question; never when left out. */ idle?: number; onStop?: () => void;
}): Promise<Running> {
  const store = new Store(jobs), root = resolve(dist), windows = new Set<ServerResponse>();
  let own = 0, asked = Date.now();
  const tell = (t: Told) => { for (const w of windows) w.write(`data: ${JSON.stringify(t)}\n\n`); };

  const body = (req: IncomingMessage) => new Promise<Buffer>((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => { size += d.length; if (size > LARGEST) { fail(new StoreError(413, 'That is too large to keep.')); req.destroy(); } else parts.push(d); });
    req.on('end', () => done(Buffer.concat(parts))); req.on('error', fail);
  });
  const send = (res: ServerResponse, status: number, data: string | Buffer, type = 'application/json', more: Record<string, string> = {}) =>
    void res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...more }).end(data);
  const json = (res: ServerResponse, data: unknown, status = 200) => send(res, status, JSON.stringify(data));

  /** Why a request is not answered, or null. */
  const refused = (req: IncomingMessage): string | null => {
    const names = [`${HOST}:${own}`, `localhost:${own}`], { host, origin } = req.headers, site = req.headers['sec-fetch-site'];
    if (!host || !names.includes(host)) return 'This app only answers on this PC.';
    if (origin !== undefined && !names.some(n => origin === `http://${n}`)) return 'Pages of other sites may not use this app.';
    // A link on another page may open the app itself, but not anything it keeps.
    if (site === 'cross-site' && (req.url ?? '').startsWith('/api/')) return 'Pages of other sites may not use this app.';
    // A browser lets no other site send this header without asking first, and the answer to that is no.
    if (req.method !== 'GET' && req.method !== 'HEAD' && !/^(app|mcp|launcher)(:[\w-]{1,64})?$/.test(String(req.headers['x-tile-by'] ?? ''))) return 'Say who is changing it in the header X-Tile-By.';
    return null;
  };

  async function api(req: IncomingMessage, res: ServerResponse, path: string[]): Promise<void> {
    const [what, id, , which] = path, how = req.method ?? 'GET', by = String(req.headers['x-tile-by'] ?? ''), is = (method: string, ...at: (string | true)[]) => how === method && at.length === path.length && at.every((a, i) => a === true ? path[i] !== '' : a === path[i]);
    if (is('GET', 'hello')) return json(res, { app: 'tile', version, jobs: store.folder, windows: windows.size } satisfies Hello);
    if (is('GET', 'events')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }).write(`retry: 2000\ndata: ${JSON.stringify({ type: 'hello', version })}\n\n`);
      windows.add(res);
      req.on('close', () => { windows.delete(res); asked = Date.now(); });
      return;
    }
    if (is('POST', 'stop')) { json(res, { stopping: true }); setTimeout(() => { void close().then(onStop); }, 50); return; }
    if (is('GET', 'jobs')) return json(res, store.list());
    if (is('POST', 'jobs')) { const made = store.create((await body(req)).toString('utf8'), by); tell({ type: 'job', id: made.id, rev: made.rev, by }); return json(res, { id: made.id, rev: made.rev }, 201); }
    if (is('GET', 'shared', true)) { const { rev, text } = store.shared(id); return send(res, 200, text ?? '', 'application/json', { 'X-Tile-Rev': rev }); }
    if (is('PUT', 'shared', true)) {
      const was = String(req.headers['x-tile-rev'] ?? ''), { rev } = store.setShared(id, (await body(req)).toString('utf8'), was);
      if (rev !== was) tell({ type: 'shared', id, rev, by });
      return json(res, { rev });
    }
    if (what === 'jobs' && id) {
      if (is('GET', 'jobs', true)) { const { rev, text } = store.read(id); return send(res, 200, text, 'application/json', { 'X-Tile-Rev': rev, 'X-Tile-Last': store.lastBy(id) }); }
      if (is('PUT', 'jobs', true)) {
        const was = String(req.headers['x-tile-rev'] ?? ''), { rev } = store.write(id, (await body(req)).toString('utf8'), was, by);
        if (rev !== was) tell({ type: 'job', id, rev, by });
        return json(res, { id, rev });
      }
      if (is('DELETE', 'jobs', true)) { store.remove(id); tell({ type: 'removed', id, by }); return json(res, { id }); }
      if (is('GET', 'jobs', true, 'versions')) return json(res, store.versions(id));
      if (is('GET', 'jobs', true, 'versions', true)) return send(res, 200, store.version(id, which));
      if (is('GET', 'jobs', true, 'picture')) { const p = store.picture(id); return p ? send(res, 200, p, pictureType(p)!) : json(res, { error: 'This job has no picture yet.' }, 404); }
      if (is('PUT', 'jobs', true, 'picture')) { store.setPicture(id, await body(req)); return json(res, { id }); }
      if (is('PUT', 'jobs', true, 'files', true)) return json(res, { folder: store.setFiles(id, which, JSON.parse((await body(req)).toString('utf8'))) });
      if (is('POST', 'jobs', true, 'show')) { store.read(id); tell({ type: 'show', id, by }); return json(res, { windows: windows.size }); }
    }
    json(res, { error: `There is no ${how} /api/${path.join('/')} here.` }, 404);
  }

  function file(res: ServerResponse, name: string): void {
    const at = resolve(root, name === '' ? 'index.html' : name);
    if (at !== root && !at.startsWith(root + sep) || !existsSync(at) || !statSync(at).isFile()) { send(res, 404, 'Not found', 'text/plain'); return; }
    // The names of built files change with what is in them, so those can be kept for good. The page itself is always asked for again.
    send(res, 200, readFileSync(at), TYPES[extname(at)] ?? 'application/octet-stream', { 'Cache-Control': name.startsWith('assets/') ? 'max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
  }

  const server = createServer((req, res) => {
    asked = Date.now();
    void (async () => {
      const why = refused(req);
      if (why) return json(res, { error: why }, 403);
      // Cut at the slashes first, so that one written as %2F inside a name stays part of the name and is refused with it.
      let parts: string[];
      try { parts = new URL(req.url ?? '/', `http://${HOST}`).pathname.slice(1).split('/').map(decodeURIComponent); } catch { return json(res, { error: 'Not an address.' }, 400); }
      if (parts[0] === 'api') return api(req, res, parts.slice(1));
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, { error: 'Not found.' }, 404);
      file(res, parts.join('/'));
    })().catch((e: Error) => {
      if (res.headersSent) { res.end(); return; }
      if (!(e instanceof StoreError)) console.error(e);
      json(res, { error: e instanceof StoreError ? e.message : `The app could not do that. ${e.message}` }, e instanceof StoreError ? e.status : 500);
    });
  });
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, HOST, done); });
  own = (server.address() as { port: number }).port;

  const beat = setInterval(() => {
    for (const w of windows) w.write(': still here\n\n'); // a window that is gone is noticed when it is written to
    if (idle !== undefined && !windows.size && Date.now() - asked > idle) void close().then(onStop);
  }, Math.min(25000, idle ?? 25000));
  let closing: Promise<void> | null = null;
  const close = () => closing ??= new Promise<void>(done => {
    clearInterval(beat);
    for (const w of windows) w.end();
    server.close(() => done());
    server.closeAllConnections();
  });
  return { url: `http://${HOST}:${own}/`, port: own, store, close };
}
