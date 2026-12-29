// The app's own web server. It gives the app to the browser, keeps the jobs (store.ts) and tells every open window when one changes.
//
// It is for this PC only: it listens on 127.0.0.1, answers only to that name (so a site cannot reach it by pointing its own name here), refuses
// what other sites' pages send, and gives no page of another site leave to read an answer. A phone can send one film through a door of its own (phone.ts).
//
// With `web` it is the app of a company at a web address. It still listens on 127.0.0.1 only: a program in front of it (Caddy, docs/HOSTING.md) has the certificate and
// passes on what comes to that address, with the name it was asked by. What comes that way is from outside: it needs a person who signed in, always, and the key of the
// machine opens nothing. People's assistants come in at /mcp with keys of their own (connect.ts) and are answered by a second process (webMcp.ts).
import { createServer, request as ask, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { Brain } from './brain.ts';
import { bundledFiles, CATALOG_FOLDER } from './catalog.ts';
import { Keeper, type KeeperState } from './readers/keeper.ts';
import { MAKERS } from './readers/makers.ts';
import { join } from 'node:path';
import { Connect, NotGiven, type Connected } from './connect.ts';
import { Copies } from './copies.ts';
import { Issues, speaksFor } from './issues.ts';
import { Press } from './press.ts';
import { placeOf, cookieName, forbidden, keyOf, People, type Caller, type Me } from './people.ts';
import { readPlan } from './readers/plan.ts';
import { readTables, Unreadable } from './readers/table.ts';
import { Phone, type Address } from './phone.ts';
import { Scans } from './scans.ts';
import { doingWords, Steps, type Step } from './steps.ts';
import { Store, StoreError, pictureType } from './store.ts';
import { readJob } from '../src/core/job.ts';

export const HOST = '127.0.0.1';
/** Pictures and photos are inside the job, so a job can be large. */
const LARGEST = 300 * 1024 * 1024, /** From somebody who has not signed in, and for a question of an assistant. */ SMALL = 16 * 1024, QUESTION = 20 * 1024 * 1024, /** Of all that is arriving at once at a web address, so that the memory lasts. */ TOGETHER = 500 * 1024 * 1024;
const NOT_YOURS = { error: 'Only a person can record or remove an approval, an answer to a change order or a payment, in the app.' };
/** Who changed a job when the client's answer to a paper was written into it. */
export const ANSWERED = 'app:answer';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
/** What the windows hear. `by` is whoever did it, as they named themselves. */
export type Told = { type: 'job' | 'removed' | 'show' | 'shared' | 'catalog' | 'scan' | 'copies' | 'phone' | 'books' | /** Show the gallery. */ 'gallery'; /** With `show`: the page to approve the job on, and not the job itself. */ approve?: boolean; /** Of the job or scan, or the name of what is shared. */ id: string; rev?: string; by: string } | { /** Who has a job open has changed. */ type: 'here'; id: string; by: string };
/** Another window that has the same job open. The name is empty without sign-in. */
export type Here = { who: string; /** The same person as who asks. */ own: boolean };
/** What only the view for watching the AI hears (ui/Watch.tsx). `doing` has empty words when a tool is finished. */
export type Seen = { type: 'step'; id: string; by: string; step: Step } | { type: 'why' | 'doing'; id: string; by: string; words: string };
export type Hello = { app: 'tile'; version: string; jobs: string; /** App windows that are open. */ windows: number };
export type Running = { url: string; port: number; store: Store; close: () => Promise<void> };

export type { KeeperState };

export async function startServer({ port, jobs, dist, version, idle, onStop, web, slow = 15000, keeper: given, renew = false, scanner, phone: near, beside }: {
  /** Where copies go until the user has chosen a place; none when left out. */ beside?: string;
  /** The address people use, such as https://tile.example.com, when this is the app of a company (above). */ web?: string;
  port: number; /** The folder of jobs. */ jobs: string; /** The built app. */ dist: string; version: string;
  /** How long (ms) somebody who has not signed in may take to send a question, at a web address. */ slow?: number;
  /** Stops by itself after this long (ms) without an open window or a question; never when left out. */ idle?: number; onStop?: () => void;
  /** Another keeper of the catalog, for tests. */ keeper?: (tell: () => void) => Keeper; /** Looks for changes at the makers by itself when they are due. */ renew?: boolean; /** Another program to read videos with, for tests. */ scanner?: string[]; /** Where phones are answered, and for how long, for tests. */ phone?: { addresses?: () => Address[]; minutes?: number };
}): Promise<Running> {
  const site = web === undefined ? null : new URL(web), store = new Store(jobs), root = resolve(dist), people = new People(jobs, { web: !!site }), connect = site && new Connect(jobs, site.origin, id => people.one(id)), brain = site && new Brain(jobs, site.origin, () => `http://${HOST}:${own}/`), /** Open windows: the person each belongs to, what it calls itself, and the job that is open in it. */ windows = new Map<ServerResponse, { who: string; name: string; by: string; job: string }>();
  let own = 0, asked = Date.now();
  const tell = (t: Told | Seen) => { for (const w of windows.keys()) w.write(`data: ${JSON.stringify(t)}\n\n`); };
  const news = () => tell({ type: 'catalog', id: '', by: 'keeper' }), keeper = given?.(news) ?? new Keeper({ folder: join(jobs, CATALOG_FOLDER), makers: MAKERS, bundled: bundledFiles, tell: news });
  if (renew) keeper.start();
  const scans = new Scans(jobs, id => tell({ type: 'scan', id, by: 'scanner' }), scanner, site ? 2 * 1024 ** 3 : undefined), phone = new Phone(scans, () => tell({ type: 'phone', id: '', by: 'phone' }), near);

  const steps = new Steps(store);
  /** Remembers a change by a tool of the AI as a step, after the answer has gone: nobody waits for the words. */
  const step = (req: IncomingMessage, by: string, id: string, before: string | null, after: string) => {
    const [, tool, call] = /^([a-z_]{1,40}):([\w-]{1,40})$/.exec(String(req.headers['x-tile-step'] ?? '')) ?? []; if (!call || !by.startsWith('mcp')) return;
    setImmediate(() => { try { const s = steps.add(id, tool, call, before === null ? null : readJob(before), readJob(after)); if (s) tell({ type: 'step', id, by, step: s }); } catch (e) { console.error(e); } });
  };

  const press = new Press(), issues = new Issues(store, id => tell({ type: 'books', id, by: 'books' }), press, () => `http://${HOST}:${own}/`, () => keyOf(jobs));
  const copies = new Copies(store, () => tell({ type: 'copies', id: '', by: 'copies' }), { beside });
  await copies.before(version); copies.start();

  /** What each question that is not answered yet has sent so far. */
  const held = new Map<IncomingMessage, number>(), holding = () => [...held.values()].reduce((a, b) => a + b, 0);
  /** Somebody who has not said who they are has little time to say it. Sent slowly on purpose, many such questions would use up the connections. */
  const hurry = new Map<IncomingMessage, NodeJS.Timeout>(), calm = (req: IncomingMessage) => { clearTimeout(hurry.get(req)); hurry.delete(req); };
  const body = (req: IncomingMessage, most = LARGEST) => new Promise<Buffer>((done, fail) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => { size += d.length; if (size > most) { fail(new StoreError(413, 'That is too large to keep.')); req.destroy(); } else if (held.set(req, size), site && size > SMALL && holding() > TOGETHER) { held.delete(req); fail(new StoreError(503, 'Several large files are arriving at once. Try again in a minute.')); req.destroy(); } else parts.push(d); });
    req.on('end', () => done(Buffer.concat(parts))); req.on('error', fail);
  });
  const send = (res: ServerResponse, status: number, data: string | Buffer, type = 'application/json', more: Record<string, string> = {}) =>
    void res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...more }).end(data);
  const json = (res: ServerResponse, data: unknown, status = 200) => send(res, status, JSON.stringify(data));

  /** Whether it came to the web address, and so from anywhere in the world. */
  const outside = (req: IncomingMessage) => site !== null && req.headers.host === site.host;
  /** The address it came from. The program in front writes it, and leaves nothing of what the sender wrote there. */
  const from = (req: IncomingMessage) => outside(req) ? placeOf(String(req.headers['x-forwarded-for'] ?? 'unknown').split(',').at(-1)!.trim().slice(0, 60)) : '';
  /** Why a request is not answered, or null. */
  const refused = (req: IncomingMessage): string | null => {
    const names = [`${HOST}:${own}`, `localhost:${own}`], { host, origin } = req.headers, cross = req.headers['sec-fetch-site'], out = outside(req);
    if (!out && (!host || !names.includes(host) || site && req.headers['x-forwarded-for'] !== undefined)) return site ? 'There is nothing at this address.' : 'This app only answers on this PC.';
    if (origin !== undefined && !(out ? origin === site!.origin : names.some(n => origin === `http://${n}`))) return 'Pages of other sites may not use this app.';
    // A link on another page may open the app itself, but not anything it keeps.
    if (cross === 'cross-site' && (req.url ?? '').startsWith('/api/')) return 'Pages of other sites may not use this app.';
    // A browser lets no other site send this header without asking first, and the answer to that is no.
    if (req.method !== 'GET' && req.method !== 'HEAD' && !(out && /^\/(mcp|oauth\/(token|register))$/.test(req.url ?? '')) && !/^(app|mcp|launcher)(:[\w-]{1,64})?$/.test(String(req.headers['x-tile-by'] ?? ''))) return 'Say who is changing it in the header X-Tile-By.';
    return null;
  };

  /** At a web address the browser itself sees to it that only that address can set it, and never sends it without encryption. */
  const cookie = (req: IncomingMessage) => !outside(req) ? cookieName(own) : site!.protocol === 'https:' ? '__Host-tile' : 'tile_web';
  const cookieOf = (req: IncomingMessage): string | null => { const name = `${cookie(req)}=`; return (req.headers.cookie ?? '').split(/; */).find(c => c.startsWith(name))?.slice(name.length) || null; };
  const callerOf = (req: IncomingMessage): Caller | null => { const key = req.headers['x-tile-key']; const inside = !outside(req), c = people.caller(cookieOf(req), typeof key === 'string' && key ? key : null, inside), whose = req.headers['x-tile-for'];
    if (c?.kind !== 'pc' || typeof whose !== 'string') return c;
    const person = people.one(whose); return person && { kind: 'pc', person }; };
  /** The browser holds it, no script can read it, and no other site's page can make the browser send it. */
  const hold = (req: IncomingMessage, token: string | null) => ({ 'Set-Cookie': `${cookie(req)}=${token ?? ''}; Path=/; HttpOnly; SameSite=Strict;${outside(req) && site!.protocol === 'https:' ? ' Secure;' : ''} Max-Age=${token ? 30 * 86400 : 0}` });
  /** Windows of somebody who is signed out hear nothing more; each then asks who it is. `null`: all of them. */
  const deafen = (person: string | null) => { connect?.end(person); for (const [w, { who }] of windows) if (person === null || who === person) { gone(w); w.end(); } };
  const gone = (w: ServerResponse) => { const was = windows.get(w); windows.delete(w); if (was?.job) tell({ type: 'here', id: was.job, by: was.by }); };
  const words = async (req: IncomingMessage, most = SMALL): Promise<Record<string, unknown>> => { try { const a: unknown = JSON.parse((await body(req, most)).toString('utf8')); if (a && typeof a === 'object') return a as Record<string, unknown>; } catch (e) { if (e instanceof StoreError) throw e; } throw new StoreError(422, 'That could not be read.'); };

  /** Signing in and out, and who may. `forbidden` has let through who may ask. */
  async function door(req: IncomingMessage, res: ServerResponse, path: string[]): Promise<void> {
    const at = `${req.method} ${path.join('/')}`, caller = callerOf(req), me = caller?.kind === 'person' ? caller.person : null, [, id] = path, more = site ? { web: true } : {};
    const enter = (token: string) => { const c = people.caller(token, null); return send(res, 200, JSON.stringify({ on: people.on, who: c?.kind === 'person' ? c.person : null, ...more } satisfies Me), 'application/json', hold(req, token)); };
    if (at === 'GET me') return json(res, { on: people.on, who: me, ...more } satisfies Me);
    // The assistants a person has connected, and the request of one that wants to be.
    if (path[1] === 'connected' || path[1] === 'asked') {
      if (!connect) return json(res, { error: 'Assistants connect themselves only to an app at a web address.' }, 404);
      if (!me || me.fresh) return json(res, { error: 'Sign in first.' }, 401);
      if (at === 'GET me/connected') return json(res, { address: connect.resource, list: connect.list(me.id) } satisfies { address: string; list: Connected[] });
      if (at === `DELETE me/connected/${path[2]}` && path.length === 3) { connect.end(me.id, path[2]); return json(res, {}); }
      if (at === `GET me/asked/${path[2]}` && path.length === 3) return json(res, connect.asked(path[2]));
      if (at === `POST me/asked/${path[2]}` && path.length === 3) return json(res, { to: connect.answer(path[2], me, (await words(req)).yes === true) });
    }
    if (at === 'POST me/in') { const a = await words(req); return enter(await people.signIn(a.name, a.password, from(req))); }
    if (at === 'POST me/out') { people.signOut(cookieOf(req)); if (me) for (const [w, { who }] of windows) if (who === me.id) { gone(w); w.end(); } return send(res, 200, '{}', 'application/json', hold(req, null)); }
    if (at === 'PUT me/password') { if (!me) return json(res, { error: 'Sign in first.' }, 401); const a = await words(req), token = await people.change(me.id, a.now, a.next); deafen(me.id); return enter(token); }
    if (at === 'GET people') return json(res, people.list());
    if (at === 'POST people/start') { const a = await words(req), token = await people.start(a.name, a.password, a.code, from(req)); deafen(null); return enter(token); }
    if (at === 'POST people/code') { if (!site) return json(res, { error: 'Only an app at a web address needs a code.' }, 404); return json(res, { code: people.code(), at: site.origin }); }
    if (at === 'PUT people/on') { if (site && outside(req)) throw new StoreError(403, 'At a web address sign-in is always on.'); if ((await body(req)).toString('utf8') !== 'false') throw new StoreError(422, 'Sign-in is turned on with a name and a password.'); people.stop(); deafen(null); return send(res, 200, '{}', 'application/json', hold(req, null)); }
    if (at === 'POST people') { if (!people.on) throw new StoreError(409, 'Turn sign-in on first.'); const a = await words(req); return json(res, await people.add(a.name, a.role, a.password), 201); }
    if (at === `PUT people/${id}` && path.length === 2) { if (me?.id === id) throw new StoreError(422, 'Somebody else has to change this for you. Your own password is under your name.'); const a = await words(req), p = await people.alter(id, a); deafen(id); return json(res, p); }
    if (at === `DELETE people/${id}` && path.length === 2) { if (me?.id === id) throw new StoreError(422, 'You cannot take yourself off the list.'); people.remove(id); deafen(id); return json(res, { id }); }
    json(res, { error: `There is no ${req.method} /api/${path.join('/')} here.` }, 404);
  }

  async function api(req: IncomingMessage, res: ServerResponse, path: string[]): Promise<void> {
    const caller = callerOf(req), stopped = forbidden(caller, req.method ?? 'GET', path, String(req.headers['x-tile-by'] ?? ''));
    /** The first owner of an app at a web address has nobody to be yet. The code is asked for in people.ts. */
    const first = site && !people.on && req.method === 'POST' && path.join('/') === 'people/start';
    if (stopped && !first) return json(res, { error: stopped.error }, stopped.status);
    if (path[0] === 'me' || path[0] === 'people') return door(req, res, path);
    /** Their name goes with what they change. */
    if (caller) calm(req);
    const whose = caller && caller.kind !== 'anybody' && caller.person || null, who = whose?.name ?? '';
    /** An assistant shows something in the windows of the person it works for, not on the screens of others. Returns how many heard it. */
    const showing = (t: Told): { windows: number } => { const to = caller?.kind === 'pc' && whose ? [...windows].filter(([, w]) => w.who === whose.id).map(([w]) => w) : [...windows.keys()]; for (const w of to) w.write(`data: ${JSON.stringify(t)}\n\n`); return { windows: to.length }; };
    const [what, id, , which] = path, how = req.method ?? 'GET', by = String(req.headers['x-tile-by'] ?? ''), is = (method: string, ...at: (string | true)[]) => how === method && at.length === path.length && at.every((a, i) => a === true ? path[i] !== '' : a === path[i]);
    if (is('GET', 'hello')) return json(res, { app: 'tile', version, jobs: caller ? store.folder : '', windows: caller ? windows.size : 0 } satisfies Hello);
    if (is('GET', 'events')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }).write(`retry: 2000\ndata: ${JSON.stringify({ type: 'hello', version })}\n\n`);
      windows.set(res, { ...caller?.kind === 'person' ? { who: caller.person.id, name: caller.person.name } : { who: '', name: '' }, by: new URL(req.url!, `http://${HOST}`).searchParams.get('by') ?? '', job: '' });
      req.on('close', () => { gone(res); asked = Date.now(); });
      return;
    }
    if (is('POST', 'stop')) { if (outside(req)) return json(res, { error: 'This one is stopped on the server itself.' }, 403); json(res, { stopping: true }); setTimeout(() => { void close().then(onStop); }, 50); return; }
    if (is('GET', 'jobs')) return json(res, issues.stood(store.list()));
    if (is('POST', 'jobs')) { const text = (await body(req)).toString('utf8'); if (by.startsWith('mcp') && speaksFor(null, text)) return json(res, NOT_YOURS, 403); const made = store.create(text, by, who); tell({ type: 'job', id: made.id, rev: made.rev, by }); step(req, by, made.id, null, made.text); return json(res, { id: made.id, rev: made.rev }, 201); }
    // What the AI is busy with, for those who watch. It is told and forgotten.
    if (is('POST', 'doing')) { const [tool, job = ''] = (await body(req)).toString('utf8').split(' '); tell({ type: 'doing', id: job, by, words: doingWords(tool) }); return json(res, {}); }
    // Which job a window has open, for the others who have it open too.
    if (is('PUT', 'here')) { const job = (await body(req)).toString('utf8'), w = [...windows.values()].find(w => w.by === by); if (w && w.job !== job) { const was = w.job; w.job = job; for (const id of [was, job]) if (id) tell({ type: 'here', id, by }); } return json(res, {}); }
    if (is('GET', 'here', true)) { const mine = caller?.kind === 'person' ? caller.person.id : ''; return json(res, [...windows.values()].filter(w => w.job === id && w.by !== by).map((w): Here => ({ who: w.name, own: w.who === mine }))); }
    if (is('GET', 'gallery')) return json(res, store.gallery());
    if (is('POST', 'gallery', 'show')) return json(res, showing({ type: 'gallery', id: '', by }));
    if (is('GET', 'steps')) return json(res, steps.last);
    if (is('GET', 'shared', true)) { const { rev, text } = store.shared(id); return send(res, 200, text ?? '', 'application/json', { 'X-Tile-Rev': rev }); }
    if (is('PUT', 'shared', true)) {
      const was = String(req.headers['x-tile-rev'] ?? ''), { rev } = store.setShared(id, (await body(req)).toString('utf8'), was);
      if (rev !== was) tell({ type: 'shared', id, rev, by });
      return json(res, { rev });
    }
    if (is('GET', 'catalog')) return json(res, keeper.state());
    if (is('GET', 'catalog', true)) { const at = join(keeper.folder, `${id}.json`), name = MAKERS.find(m => m.id === id) && existsSync(at) ? at : null; return name ? send(res, 200, readFileSync(name)) : json(res, { error: 'Nothing newer than what came with the app.' }, 404); }
    if (is('PUT', 'catalog', 'on')) { keeper.on = (await body(req)).toString('utf8') === 'true'; return json(res, keeper.state()); }
    // These take minutes, so the answer does not wait for them; windows hear how it goes.
    if (is('POST', 'catalog', 'look') || is('POST', 'catalog', true, 'take')) {
      if (path.length === 2) { void Promise.all([...keeper.state().makers.map(m => keeper.look(m.id)), keeper.lookSheets()]); return json(res, keeper.state(), 202); }
      if (!keeper.state().makers.some(m => m.id === id)) return json(res, { error: `There is no reader for “${id}”.` }, 404);
      void keeper.take(id, (await body(req)).toString('utf8') === 'full'); return json(res, keeper.state(), 202);
    }
    if (is('POST', 'lists', 'read', true)) { try { return json(res, await readTables(path[2], await body(req))); } catch (e) { throw e instanceof Unreadable ? new StoreError(422, e.message) : e; } }
    // One sheet of a floor plan: its picture, words and lines. Nothing of it is kept.
    if (is('POST', 'plans', 'read', true, true)) { try { const { sheet, png } = await readPlan(path[2], await body(req), Number(which) || 1); return json(res, { sheet, picture: png.toString('base64') }); } catch (e) { throw e instanceof Unreadable ? new StoreError(422, e.message) : e; } }
    // A printed page of a job as a PDF. Nothing of it is kept.
    if (is('POST', 'pdf')) return send(res, 200, await press.print((await body(req)).toString('utf8')), 'application/pdf');
    if (is('GET', 'scans')) return json(res, scans.list());
    // The film goes straight to the disk: it can be far larger than what is held in memory.
    if (is('POST', 'scans', 'new', true)) return json(res, await scans.add(path[2], req), 201);
    if (is('GET', 'scans', true)) return json(res, scans.get(id));
    if (is('DELETE', 'scans', true)) { scans.remove(id); return json(res, { id }); }
    if (is('POST', 'scans', true, 'again')) return json(res, scans.again(id), 202);
    if (is('GET', 'scans', true, 'result')) return send(res, 200, scans.result(id));
    if (is('GET', 'scans', true, 'pictures', true)) return send(res, 200, scans.picture(id, which), 'image/jpeg');
    if (is('GET', 'phone')) return json(res, phone.state());
    // Whether other devices are answered at all is for the person at the screen to say, not for a program that drives the app.
    if (is('PUT', 'phone')) { if (site) return json(res, { error: 'Open this address on the phone itself and sign in there.' }, 409); if (!by.startsWith('app')) return json(res, { error: 'Only the user can let a phone in: start page, Scan a room, Send it from your phone.' }, 403); const a = JSON.parse((await body(req)).toString('utf8')) as { open?: unknown; units?: unknown; address?: unknown }; return json(res, a.open === true ? await phone.open(a.units === 'mm' ? 'mm' : 'in', typeof a.address === 'string' ? a.address : undefined) : phone.close()); }
    if (is('GET', 'copies')) return json(res, copies.state());
    if (is('GET', 'copies', 'list')) return json(res, await copies.list());
    // Where the jobs are copied to is for the person at the screen to say, not for a program that drives the app.
    if (is('PUT', 'copies')) { if (site) return json(res, { error: 'Where copies go is set on the server itself (docs/HOSTING.md).' }, 409); if (!by.startsWith('app')) return json(res, { error: 'Only the user can choose where copies go, on the start page of the app.' }, 403); const { to } = JSON.parse((await body(req)).toString('utf8')) as { to: unknown }; copies.set(typeof to === 'string' ? to : null); if (typeof to === 'string') void copies.run().catch(() => {}); return json(res, copies.state()); }
    if (is('POST', 'copies', 'now')) { await copies.run(); return json(res, copies.state()); }
    if (is('POST', 'copies', 'back')) {
      const a = JSON.parse((await body(req)).toString('utf8')) as { copy: unknown; jobs: unknown }, made = await copies.bringBack(String(a.copy), Array.isArray(a.jobs) ? a.jobs.map(String) : null, by, who);
      for (const j of made.jobs) tell({ type: 'job', id: j.id, by }); for (const n of made.shared) tell({ type: 'shared', id: n, by });
      return json(res, made);
    }
    if (what === 'jobs' && id) {
      if (is('GET', 'jobs', true)) { const { rev, text } = store.read(id); return send(res, 200, text, 'application/json', { 'X-Tile-Rev': rev, 'X-Tile-Last': store.lastBy(id), 'X-Tile-Who': encodeURIComponent(store.lastWho(id)) }); }
      if (is('PUT', 'jobs', true)) {
        const was = String(req.headers['x-tile-rev'] ?? ''), text = (await body(req)).toString('utf8'), before = store.read(id).text;
        // What a client agreed to or paid is for a person to write down, not for a program that drives the app.
        if (by.startsWith('mcp') && store.read(id).rev === was && speaksFor(before, text)) return json(res, NOT_YOURS, 403);
        const { rev, text: kept, was: version } = store.write(id, text, was, by, who, req.headers['x-tile-keep'] === '1');
        if (version) steps.replaced(id, version);
        if (rev !== was) { tell({ type: 'job', id, rev, by }); step(req, by, id, before, kept); issues.after(id, before, kept); }
        return json(res, { id, rev });
      }
      if (is('DELETE', 'jobs', true)) { store.remove(id); tell({ type: 'removed', id, by }); return json(res, { id }); }
      if (is('GET', 'jobs', true, 'versions')) return json(res, store.versions(id));
      if (is('GET', 'jobs', true, 'versions', true)) return send(res, 200, store.version(id, which));
      if (is('GET', 'jobs', true, 'steps')) return json(res, steps.list(id));
      if (is('POST', 'jobs', true, 'why')) { const words = (await body(req)).toString('utf8').trim().slice(0, 200); steps.why(id, words); tell({ type: 'why', id, by, words }); return json(res, { windows: windows.size }); }
      if (is('GET', 'jobs', true, 'picture')) { const p = store.picture(id); return p ? send(res, 200, p, pictureType(p)!) : json(res, { error: 'This job has no picture yet.' }, 404); }
      if (is('GET', 'jobs', true, 'pictures', true)) { const p = store.finished(id, which); return send(res, 200, p, pictureType(p) ?? 'image/jpeg'); }
      if (is('PUT', 'jobs', true, 'picture')) { store.setPicture(id, await body(req)); return json(res, { id }); }
      if (is('PUT', 'jobs', true, 'files', true)) { const folder = store.setFiles(id, which, JSON.parse((await body(req)).toString('utf8'))); return json(res, { folder: site ? `${site.origin}/#files=${id}` : folder }); }
      if (is('GET', 'jobs', true, 'files')) return json(res, store.files(id));
      if (is('POST', 'jobs', true, 'show')) { store.read(id); const approve = (await body(req)).toString('utf8') === 'approve'; return json(res, showing({ type: 'show', id, by, ...approve ? { approve } : {} })); }
      if (is('GET', 'jobs', true, 'stand')) return json(res, issues.stand(id));
      if (is('GET', 'jobs', true, 'books')) return json(res, issues.list(id));
      // Makes the book of a job that is approved as it is, where there is none yet or making it went wrong.
      if (is('POST', 'jobs', true, 'books')) return json(res, issues.make(id), 202);
      // The paper the client answers at home. Anybody may make it, but what the client said is for a person to write down.
      if (is('POST', 'jobs', true, 'sent')) return json(res, issues.ask(id), 202);
      if (is('GET', 'jobs', true, 'sent', true, 'since')) return json(res, issues.sincePaper(id, path[3]));
      if (is('POST', 'jobs', true, 'sent', true, 'answer')) {
        if (!by.startsWith('app')) return json(res, NOT_YOURS, 403);
        let said: unknown; try { said = JSON.parse((await body(req)).toString('utf8')); } catch { throw new StoreError(422, 'That is not an answer.'); }
        const { before, kept } = issues.answer(id, path[3], said, ANSWERED, who);
        // Told under a name of its own, so that the window it was pressed in reads the job again too.
        tell({ type: 'job', id, rev: kept.rev, by: ANSWERED }); issues.after(id, before, kept.text);
        return json(res, { id, rev: kept.rev });
      }
    }
    if (what === 'jobs' && path[2] === 'files' && how === 'GET' && path.length === 5) { const f = store.file(id, path[3], path[4]); return send(res, 200, f, TYPES[extname(path[4])] ?? 'application/octet-stream', { 'Content-Disposition': `${path[4].endsWith('.pdf') ? 'inline' : 'attachment'}; filename="${path[4]}"`, 'X-Content-Type-Options': 'nosniff' }); }
    if (what === 'jobs' && path[2] === 'books' && how === 'GET' && path.length === 5) return send(res, 200, issues.file(id, path[3], path[4]), 'application/pdf', { 'Content-Disposition': `inline; filename="${path[4]}"` });
    if (what === 'jobs' && path[2] === 'sent' && how === 'GET' && path.length === 5) return send(res, 200, issues.paperFile(id, path[3], path[4]), 'application/pdf', { 'Content-Disposition': `inline; filename="${path[4]}"` });
    json(res, { error: `There is no ${how} /api/${path.join('/')} here.` }, 404);
  }

  function file(res: ServerResponse, name: string): void {
    const at = resolve(root, name === '' ? 'index.html' : name);
    if (at !== root && !at.startsWith(root + sep) || !existsSync(at) || !statSync(at).isFile()) { send(res, 404, 'Not found', 'text/plain'); return; }
    // The names of built files change with what is in them, so those can be kept for good. The page itself is always asked for again.
    send(res, 200, readFileSync(at), TYPES[extname(at)] ?? 'application/octet-stream', { 'Cache-Control': name.startsWith('assets/') ? 'max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', ...site ? { 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'" } : {} });
  }

  /** What Claude asks for, before and after somebody has connected it. */
  async function assistant(req: IncomingMessage, res: ServerResponse, at: string): Promise<void> {
    const c = connect!, how = req.method ?? 'GET', q = new URL(req.url!, site!).searchParams, oauth = async (what: () => Promise<unknown>, status = 200) => { try { json(res, await what(), status); } catch (e) { if (!(e instanceof NotGiven)) throw e; json(res, { error: e.code, error_description: e.message }, 400); } };
    if (how === 'GET' && (at === '.well-known/oauth-protected-resource' || at === '.well-known/oauth-protected-resource/mcp')) return json(res, c.aboutResource());
    if (how === 'GET' && at === '.well-known/oauth-authorization-server') return json(res, c.aboutServer());
    if (how === 'POST' && at === 'oauth/register') return oauth(async () => c.register(await words(req)), 201);
    if (how === 'POST' && at === 'oauth/token') return oauth(async () => c.give(new URLSearchParams((await body(req, SMALL)).toString('utf8'))));
    // The page to allow it on is the app itself, which first asks who is there.
    if (how === 'GET' && at === 'oauth/authorize') { try { return void res.writeHead(302, { Location: `/#connect=${c.ask(q, from(req))}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).end(); } catch (e) { if (!(e instanceof StoreError)) throw e; return send(res, e.status, e.message, 'text/plain; charset=utf-8'); } }
    if (at !== 'mcp') return json(res, { error: 'Not found.' }, 404);
    const mine = c.who(req.headers.authorization);
    if (!mine) return send(res, 401, JSON.stringify({ error: 'invalid_token', error_description: 'Sign in to Ceramic Studio.' }), 'application/json', { 'WWW-Authenticate': c.call });
    if (how !== 'POST') return send(res, 405, JSON.stringify({ error: 'Only POST is answered here.' }), 'application/json', { Allow: 'POST' });
    calm(req); const question = await body(req, QUESTION), port = await brain!.port(), headers: Record<string, string> = { 'x-tile-key': keyOf(jobs)!, 'x-tile-for': mine.person.id, 'x-tile-assistant': mine.id, 'content-length': String(question.length) };
    for (const [n, v] of Object.entries(req.headers)) if (typeof v === 'string' && (n === 'content-type' || n === 'accept' || n.startsWith('mcp-'))) headers[n] = v;
    await new Promise<void>((done, fail) => {
      const on = ask({ host: HOST, port, method: 'POST', path: '/', headers }, answer => { const h = Object.fromEntries(Object.entries(answer.headers).filter(([n]) => n === 'content-type' || n.startsWith('mcp-'))); res.writeHead(answer.statusCode ?? 502, { ...h, 'Cache-Control': 'no-store' }); answer.pipe(res); answer.on('end', done); answer.on('error', fail); });
      on.on('error', fail); res.on('close', () => { if (!res.writableEnded) on.destroy(); done(); }); on.end(question);
    });
  }

  const server = createServer((req, res) => {
    asked = Date.now(); res.on('close', () => { held.delete(req); calm(req); });
    if (outside(req)) hurry.set(req, setTimeout(() => { if (!req.complete) req.destroy(); }, slow));
    void (async () => {
      const why = refused(req);
      if (why) return json(res, { error: why }, 403);
      // Cut at the slashes first, so that one written as %2F inside a name stays part of the name and is refused with it.
      let parts: string[];
      try { parts = new URL(req.url ?? '/', `http://${HOST}`).pathname.slice(1).split('/').map(decodeURIComponent); } catch { return json(res, { error: 'Not an address.' }, 400); }
      if (parts[0] === 'api') return api(req, res, parts.slice(1));
      if (outside(req) && ['.well-known', 'oauth', 'mcp'].includes(parts[0])) return assistant(req, res, parts.join('/'));
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, { error: 'Not found.' }, 404);
      file(res, parts.join('/'));
    })().catch((e: Error) => {
      if (res.headersSent) { res.end(); return; }
      if (!(e instanceof StoreError)) console.error(e);
      json(res, { error: e instanceof StoreError ? e.message : `The app could not do that. ${e.message}` }, e instanceof StoreError ? e.status : 500);
    });
  });
  // Node closes a connection that was quiet for 5 s, and goes by the clock before it looks for what has come in. After a long piece of work, or on a busy PC, it so closed
  // connections with a question waiting in them, and the MCP tools ended with “fetch failed”. The other side closes its quiet connections by itself.
  server.keepAliveTimeout = 0;
  // A long video over a slow line takes more than the five minutes Node allows for a request.
  if (site) server.requestTimeout = 3 * 60 * 60 * 1000;
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, HOST, done); });
  own = (server.address() as { port: number }).port;

  const beat = setInterval(() => {
    for (const w of windows.keys()) w.write(': still here\n\n'); // a window that is gone is noticed when it is written to
    if (idle !== undefined && !windows.size && !issues.busy && !scans.list().some(s => s.state === 'waiting' || s.state === 'reading') && Date.now() - asked > idle) void close().then(onStop);
  }, Math.min(25000, idle ?? 25000));
  let closing: Promise<void> | null = null;
  const close = () => closing ??= copies.stop().then(() => new Promise<void>(done => {
    clearInterval(beat); keeper.stop(); void issues.close(); void press.close(); phone.close(); scans.close(); brain?.close();
    for (const w of windows.keys()) w.end();
    server.close(() => done());
    server.closeAllConnections();
  }));
  return { url: `http://${HOST}:${own}/`, port: own, store, close };
}
