// Talks to the running app from another program on this PC: the launcher and the MCP server.
import { AsyncLocalStorage } from 'node:async_hooks';
import { HOST, type Hello, type KeeperState } from './server.ts';
import type { PhoneState } from './phone.ts';
import type { ScanState } from './scans.ts';
import type { Table } from '../src/core/brand.ts';
import type { BroughtBack, CopyListed, CopyState } from './copies.ts';
import type { Stand } from '../src/core/answers.ts';
import type { Issue, Shelf } from '../src/core/issue.ts';
import type { FileIn, Hung, Listed, SharedName, Version } from './store.ts';

export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
/** The connection was refused: nobody listens there, so nothing of the question arrived. */
const refused = (e: unknown): boolean => (e as { cause?: { code?: string } } | null)?.cause?.code === 'ECONNREFUSED';
/** The connection broke off, before or after the question arrived. `fetch` says nothing more than “fetch failed”. */
const brokeOff = (e: unknown): boolean => e instanceof TypeError && (e as { cause?: { code?: string } }).cause !== undefined;

/** Ports the app was already met on: one that is slow to answer there is busy, and not another program. */
const met = new Set<number>();
/** How long an app that was met before may take to answer (ms). With several jobs at once on a busy PC it can be a while. */
const PATIENCE = 60 * 1000;
/** What answers on this port: the app, nothing (null), or something else, which throws. */
export async function hello(port: number, patience = met.has(port) ? PATIENCE : 3000): Promise<Hello | null> {
  let answer: Response | undefined; const until = Date.now() + patience;
  while (!answer) try { answer = await fetch(`http://${HOST}:${port}/api/hello`, { signal: AbortSignal.timeout(Math.max(100, until - Date.now())) }); }
  catch (e) {
    if (refused(e)) return null;
    if (brokeOff(e) && Date.now() < until) { await wait(100); continue; }
    throw new Error(met.has(port) ? `Ceramic Studio is busy and has not answered for ${Math.round(patience / 1000)} seconds. Try again in a moment.` : `Another program is using port ${port} and does not answer as Ceramic Studio would. Close it, or restart the PC.`);
  }
  const said = await answer.json().catch(() => null) as Hello | null;
  if (said?.app !== 'tile') throw new Error(`Another program is using port ${port}, perhaps an older Ceramic Studio that was started in a terminal. Close that window, then try again.`);
  met.add(port); return said;
}

/** The tool that is running and the number of its call, so that the app can say what a change was (steps.ts). */
export const calling = new AsyncLocalStorage<string>();

/** How often a question is asked again after the connection failed. */
const TRIES = 4;
/** It is not known whether the app got what was sent. */
class CutOff extends Error {}

export class Client {
  readonly url: string; readonly by: string; readonly #start: (() => Promise<unknown>) | null; readonly #key: () => string | null; readonly #person: string | null;
  /** `start` starts the app again when nobody answers any more. `key`: of this PC (people.ts), for when sign-in is on. */
  constructor(url: string, by: string, start: (() => Promise<unknown>) | null = null, key: () => string | null = () => null, /** Whose assistant it is, at a web address. */ person: string | null = null) { this.url = url; this.by = by; this.#start = start; this.#key = key; this.#person = person; }
  /** `again`: may be asked twice, because it changes nothing or leaves the same behind. Anything else is only sent again when it certainly did not arrive. */
  async #ask(path: string, options: RequestInit = {}, again = !options.method): Promise<Response> {
    const key = this.#key(), send = () => fetch(new URL(`api/${path}`, this.url), { ...options, headers: { 'X-Tile-By': this.by, ...key ? { 'X-Tile-Key': key } : {}, ...this.#person ? { 'X-Tile-For': this.#person } : {}, ...calling.getStore() ? { 'X-Tile-Step': calling.getStore()! } : {}, ...options.headers } });
    let answer: Response | undefined;
    for (let i = 1; !answer; i++) try { answer = await send(); }
    catch (e) {
      if (!refused(e) && !brokeOff(e)) throw e;
      if (!refused(e) && !again) throw new CutOff('The connection to the app broke off before it answered, so it is not known whether this was done. Look at the job before you do it again.', { cause: e });
      if (i >= TRIES) throw new Error(`The app does not answer${refused(e) ? ': it is not running' : ''}. Try again in a moment.`, { cause: e });
      await wait(200 * i); if (refused(e)) await this.#start?.();
    }
    if (!answer.ok) throw new Refused(answer.status, ((await answer.json().catch(() => null)) as { error?: string } | null)?.error ?? `The app answered ${answer.status}.`);
    return answer;
  }
  async #json<T>(path: string, options?: RequestInit, again?: boolean): Promise<T> { return await (await this.#ask(path, options, again)).json() as T; }
  hello = () => this.#json<Hello>('hello');
  list = () => this.#json<Listed[]>('jobs');
  /** Where a job stands with its client. */
  stand = (id: string) => this.#json<Stand | null>(`jobs/${encodeURIComponent(id)}/stand`);
  async read(id: string): Promise<{ text: string; rev: string }> { const a = await this.#ask(`jobs/${encodeURIComponent(id)}`); return { text: await a.text(), rev: a.headers.get('X-Tile-Rev')! }; }
  create = (text: string) => this.#json<{ id: string; rev: string }>('jobs', { method: 'POST', body: text });
  /** Only taken when the job is still as it was at `rev`. So when the connection broke off, the job itself says whether it arrived. */
  async write(id: string, text: string, rev: string): Promise<{ id: string; rev: string }> {
    for (let i = 1; ; i++) try { return await this.#json(`jobs/${encodeURIComponent(id)}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev } }); }
    catch (e) {
      if (!(e instanceof CutOff)) throw e;
      const now = await this.read(id); if (now.text === text) return { id, rev: now.rev };
      if (now.rev !== rev || i >= TRIES) throw e;
    }
  }
  versions = (id: string) => this.#json<Version[]>(`jobs/${encodeURIComponent(id)}/versions`);
  version = async (id: string, version: string) => (await this.#ask(`jobs/${encodeURIComponent(id)}/versions/${encodeURIComponent(version)}`)).text();
  setPicture = (id: string, data: Uint8Array<ArrayBuffer>) => this.#json(`jobs/${encodeURIComponent(id)}/picture`, { method: 'PUT', body: data }, true);
  /** A page of a job as a PDF. */
  pdf = async (html: string) => Buffer.from(await (await this.#ask('pdf', { method: 'POST', body: html }, true)).arrayBuffer());
  setFiles = (id: string, folder: string, files: FileIn[]) => this.#json<{ folder: string }>(`jobs/${encodeURIComponent(id)}/files/${folder}`, { method: 'PUT', body: JSON.stringify(files) }, true);
  show = (id: string, approve = false) => this.#json<{ windows: number }>(`jobs/${encodeURIComponent(id)}/show`, { method: 'POST', body: approve ? 'approve' : '' });
  gallery = () => this.#json<Hung[]>('gallery');
  /** Shows the gallery in the windows that are open, and says how many there are. */
  showGallery = () => this.#json<{ windows: number }>('gallery/show', { method: 'POST' }, true);
  /** Told to those who watch the AI work: why, and what it is busy with. */
  why = (id: string, words: string) => this.#json<{ windows: number }>(`jobs/${encodeURIComponent(id)}/why`, { method: 'POST', body: words });
  doing = (tool: string, job: string) => this.#json('doing', { method: 'POST', body: `${tool} ${job}` });
  /** The papers for the client to say yes on (issues.ts, `papersOf`). */
  sent = (id: string, path: string, options?: RequestInit): Promise<Response> => this.#ask(`jobs/${encodeURIComponent(id)}/sent${path}`, options);
  /** The books made after approvals. */
  books = (id: string) => this.#json<Shelf>(`jobs/${encodeURIComponent(id)}/books`);
  makeBook = (id: string) => this.#json<Issue>(`jobs/${encodeURIComponent(id)}/books`, { method: 'POST' });
  bookFile = async (id: string, number: number, name: string) => Buffer.from(await (await this.#ask(`jobs/${encodeURIComponent(id)}/books/${number}/${encodeURIComponent(name)}`)).arrayBuffer());
  /** The user's library of materials or ratings of designs; null when there is none yet. */
  async shared(name: SharedName): Promise<{ text: string | null; rev: string }> { const a = await this.#ask(`shared/${name}`), rev = a.headers.get('X-Tile-Rev') ?? ''; return { text: rev ? await a.text() : null, rev }; }
  setShared = (name: SharedName, text: string, rev: string) => this.#json<{ rev: string }>(`shared/${name}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev } });
  /** What stands in a price list, as tables of words. It is read by the app and not kept. */
  readList = (name: string, data: Blob) => this.#json<Table[]>(`lists/read/${encodeURIComponent(name)}`, { method: 'POST', body: data }, true);
  /** How up to date the catalog is, and what the makers have changed since. */
  catalog = () => this.#json<KeeperState>('catalog');
  catalogOn = (on: boolean) => this.#json<KeeperState>('catalog/on', { method: 'PUT', body: String(on) });
  catalogLook = () => this.#json<KeeperState>('catalog/look', { method: 'POST' });
  catalogTake = (maker: string, full: boolean) => this.#json<KeeperState>(`catalog/${encodeURIComponent(maker)}/take`, { method: 'POST', body: full ? 'full' : '' });
  /** Films and room scans that were read, or are being read. */
  scans = () => this.#json<ScanState[]>('scans');
  /** Whether a phone is let in to send a film. Only the user can open that. */
  phone = () => this.#json<PhoneState>('phone');
  scan = (id: string) => this.#json<ScanState>(`scans/${encodeURIComponent(id)}`);
  scanNew = (name: string, data: Blob) => this.#json<ScanState>(`scans/new/${encodeURIComponent(name)}`, { method: 'POST', body: data });
  scanAgain = (id: string) => this.#json<ScanState>(`scans/${encodeURIComponent(id)}/again`, { method: 'POST' });
  scanResult = (id: string) => this.#json<unknown>(`scans/${encodeURIComponent(id)}/result`);
  scanPicture = async (id: string, name: string) => Buffer.from(await (await this.#ask(`scans/${encodeURIComponent(id)}/pictures/${encodeURIComponent(name)}`)).arrayBuffer());
  /** Copies of the jobs in a second place, which only the user can choose. */
  copies = () => this.#json<CopyState>('copies');
  copiesList = () => this.#json<CopyListed[]>('copies/list');
  copiesNow = () => this.#json<CopyState>('copies/now', { method: 'POST' });
  copiesBack = (copy: string, jobs: string[] | null) => this.#json<BroughtBack>('copies/back', { method: 'POST', body: JSON.stringify({ copy, jobs }) });
  /** Everybody at this PC may open the app again: for an owner who forgot their password. */
  signInOff = () => this.#json('people/on', { method: 'PUT', body: 'false' }, true);
  /** A code for the first owner of an app at a web address. */
  ownerCode = () => this.#json<{ code: string; at: string }>('people/code', { method: 'POST' });
  stop = () => this.#json('stop', { method: 'POST' });
}
