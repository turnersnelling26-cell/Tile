// Talks to the running app from another program on this PC: the launcher and the MCP server.
import { AsyncLocalStorage } from 'node:async_hooks';
import { HOST, type Hello, type KeeperState } from './server.ts';
import type { PhoneState } from './phone.ts';
import type { ScanState } from './scans.ts';
import type { Table } from '../src/core/brand.ts';
import type { BroughtBack, CopyListed, CopyState } from './copies.ts';
import type { Stand } from '../src/core/answers.ts';
import type { Issue, Shelf } from '../src/core/issue.ts';
import type { FileIn, Listed, SharedName, Version } from './store.ts';

export class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** What answers on this port: the app, nothing (null), or something else, which throws. */
export async function hello(port: number): Promise<Hello | null> {
  let answer: Response;
  try { answer = await fetch(`http://${HOST}:${port}/api/hello`, { signal: AbortSignal.timeout(3000) }); }
  catch (e) { if ((e as { cause?: { code?: string } }).cause?.code === 'ECONNREFUSED') return null; throw new Error(`Another program is using port ${port} and does not answer as Tile would. Close it, or restart the PC.`); }
  const said = await answer.json().catch(() => null) as Hello | null;
  if (said?.app !== 'tile') throw new Error(`Another program is using port ${port}, perhaps an older Tile that was started in a terminal. Close that window, then try again.`);
  return said;
}

/** The tool that is running and the number of its call, so that the app can say what a change was (steps.ts). */
export const calling = new AsyncLocalStorage<string>();

export class Client {
  readonly url: string; readonly by: string;
  constructor(url: string, by: string) { this.url = url; this.by = by; }
  async #ask(path: string, options: RequestInit = {}): Promise<Response> {
    const answer = await fetch(new URL(`api/${path}`, this.url), { ...options, headers: { 'X-Tile-By': this.by, ...calling.getStore() ? { 'X-Tile-Step': calling.getStore()! } : {}, ...options.headers } });
    if (!answer.ok) throw new Refused(answer.status, ((await answer.json().catch(() => null)) as { error?: string } | null)?.error ?? `The app answered ${answer.status}.`);
    return answer;
  }
  async #json<T>(path: string, options?: RequestInit): Promise<T> { return await (await this.#ask(path, options)).json() as T; }
  hello = () => this.#json<Hello>('hello');
  list = () => this.#json<Listed[]>('jobs');
  /** Where a job stands with its client. */
  stand = (id: string) => this.#json<Stand | null>(`jobs/${encodeURIComponent(id)}/stand`);
  async read(id: string): Promise<{ text: string; rev: string }> { const a = await this.#ask(`jobs/${encodeURIComponent(id)}`); return { text: await a.text(), rev: a.headers.get('X-Tile-Rev')! }; }
  create = (text: string) => this.#json<{ id: string; rev: string }>('jobs', { method: 'POST', body: text });
  write = (id: string, text: string, rev: string) => this.#json<{ id: string; rev: string }>(`jobs/${encodeURIComponent(id)}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev } });
  versions = (id: string) => this.#json<Version[]>(`jobs/${encodeURIComponent(id)}/versions`);
  version = async (id: string, version: string) => (await this.#ask(`jobs/${encodeURIComponent(id)}/versions/${encodeURIComponent(version)}`)).text();
  setPicture = (id: string, data: Uint8Array<ArrayBuffer>) => this.#json(`jobs/${encodeURIComponent(id)}/picture`, { method: 'PUT', body: data });
  /** A page of a job as a PDF. */
  pdf = async (html: string) => Buffer.from(await (await this.#ask('pdf', { method: 'POST', body: html })).arrayBuffer());
  setFiles = (id: string, folder: string, files: FileIn[]) => this.#json<{ folder: string }>(`jobs/${encodeURIComponent(id)}/files/${folder}`, { method: 'PUT', body: JSON.stringify(files) });
  show = (id: string, approve = false) => this.#json<{ windows: number }>(`jobs/${encodeURIComponent(id)}/show`, { method: 'POST', body: approve ? 'approve' : '' });
  /** Told to those who watch the AI work: why, and what it is busy with. */
  why = (id: string, words: string) => this.#json<{ windows: number }>(`jobs/${encodeURIComponent(id)}/why`, { method: 'POST', body: words });
  doing = (tool: string, job: string) => this.#json('doing', { method: 'POST', body: `${tool} ${job}` });
  /** The books made after approvals. */
  books = (id: string) => this.#json<Shelf>(`jobs/${encodeURIComponent(id)}/books`);
  makeBook = (id: string) => this.#json<Issue>(`jobs/${encodeURIComponent(id)}/books`, { method: 'POST' });
  bookFile = async (id: string, number: number, name: string) => Buffer.from(await (await this.#ask(`jobs/${encodeURIComponent(id)}/books/${number}/${encodeURIComponent(name)}`)).arrayBuffer());
  /** The user's library of materials or ratings of designs; null when there is none yet. */
  async shared(name: SharedName): Promise<{ text: string | null; rev: string }> { const a = await this.#ask(`shared/${name}`), rev = a.headers.get('X-Tile-Rev') ?? ''; return { text: rev ? await a.text() : null, rev }; }
  setShared = (name: SharedName, text: string, rev: string) => this.#json<{ rev: string }>(`shared/${name}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev } });
  /** What stands in a price list, as tables of words. It is read by the app and not kept. */
  readList = (name: string, data: Blob) => this.#json<Table[]>(`lists/read/${encodeURIComponent(name)}`, { method: 'POST', body: data });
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
  stop = () => this.#json('stop', { method: 'POST' });
}
