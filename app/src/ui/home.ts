// The jobs folder on this PC, through the app's own server (server/server.ts). When the app was opened another way, there is no such folder, and jobs are
// files the user picks, as in files.ts.
import type { Hung, Listed, Version } from '../../server/store.ts';
import type { Hello, Here, KeeperState, Seen, Told } from '../../server/server.ts';
import type { Step } from '../../server/steps.ts';

import type { BroughtBack, CopyListed, CopyState } from '../../server/copies.ts';
import type { PhoneState } from '../../server/phone.ts';
import type { ScanState } from '../../server/scans.ts';
import type { Stand } from '../core/answers.ts';
import type { Table } from '../core/brand.ts';
import type { Sheet } from '../core/plan.ts';
import type { Issue, Shelf } from '../core/issue.ts';
import { readJob } from '../core/job.ts';
import type { Opened } from './files.ts';

export type { Hung, Listed, Version };
/** A job of the folder, as this window last saw it there. */
export type Kept = { id: string; rev: string };
/** What this window calls itself, to know its own changes when they are told to everyone. */
const ME = `app:${crypto.randomUUID()}`;

export class HomeError extends Error {
  /** The HTTP status; 0 when the app's server does not answer. */ readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
/** The app of a company at a web address, and not the one of this PC. */
export const WEB = typeof location !== 'undefined' && !['127.0.0.1', 'localhost', ''].includes(location.hostname);
export const STOPPED = WEB ? 'Ceramic Studio does not answer. Look at your internet connection; this page goes on by itself when it is back.' : 'Ceramic Studio was stopped. Double-click Ceramic Studio to start it again.';
/** Told to this window when the app does not know any more who it is (ui/Door.tsx). */
export const SIGNED_OUT = 'tile-signed-out';
async function ask(path: string, options: RequestInit = {}): Promise<Response> {
  let answer: Response;
  try { answer = await fetch(`/api/${path}`, { ...options, headers: { 'X-Tile-By': ME, ...options.headers } }); }
  catch { throw new HomeError(0, STOPPED); }
  if (answer.status === 401 && path !== 'me/in') dispatchEvent(new Event(SIGNED_OUT));
  if (!answer.ok) throw new HomeError(answer.status, (await answer.json().catch(() => null))?.error ?? `The app answered ${answer.status}.`);
  return answer;
}
const json = async <T>(path: string, options?: RequestInit): Promise<T> => (await ask(path, options)).json();

/** For ui/me.ts. */
export const askAs = json;

let found: Promise<boolean> | null = null, version = '';
/** Whether this window has the jobs folder. Asked once. */
export const atHome = (): Promise<boolean> => found ??= fetch('/api/hello').then(a => a.json()).then((h: Hello) => { version = h.version; return h.app === 'tile'; }, () => false);

export const listJobs = () => json<Listed[]>('jobs');
export const standOfKept = (id: string) => json<Stand | null>(`jobs/${id}/stand`);
export const readKept = async (id: string): Promise<{ kept: Kept; text: string; /** Who changed it last. */ by: string; /** Their name, where it is known. */ who: string }> => { const a = await ask(`jobs/${id}`); return { text: await a.text(), by: a.headers.get('X-Tile-Last') ?? '', who: decodeURIComponent(a.headers.get('X-Tile-Who') ?? ''), kept: { id, rev: a.headers.get('X-Tile-Rev')! } }; };
export const openKept = async (id: string): Promise<Opened> => { const { kept, text } = await readKept(id); return { job: readJob(text), file: null, saved: true, kept }; };
export const keepNew = (text: string) => json<Kept>('jobs', { method: 'POST', body: text });
/** Fails with status 409 when somebody else changed the job after this window last read it. `over`: something of theirs is written over, so how it was is kept. */
export const keepAgain = ({ id, rev }: Kept, text: string, over = false) => json<Kept>(`jobs/${id}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev, ...over ? { 'X-Tile-Keep': '1' } : {} } });
export const removeKept = (id: string) => json(`jobs/${id}`, { method: 'DELETE' });
export const versionsOf = (id: string) => json<Version[]>(`jobs/${id}/versions`);
export const versionText = async (id: string, v: string) => (await ask(`jobs/${id}/versions/${v}`)).text();
export const sendPicture = (id: string, picture: Blob) => ask(`jobs/${id}/picture`, { method: 'PUT', body: picture });
/** What belongs to the user and not to one job (ui/shared.ts); null when there is none yet. */
export const readShared = async (name: string): Promise<{ text: string | null; rev: string }> => { const a = await ask(`shared/${name}`), rev = a.headers.get('X-Tile-Rev') ?? ''; return { text: rev ? await a.text() : null, rev }; };
/** Fails with status 409 when somebody else changed it after it was last read. It is finished even if the page is closed meanwhile, when it is small enough. */
export const writeShared = (name: string, text: string, rev: string) => ask(`shared/${name}`, { method: 'PUT', body: text, headers: { 'X-Tile-Rev': rev }, keepalive: text.length < 20000 });
/** How up to date the catalog is; fails where there is no server of the app. */
/** What stands in a price list, as tables of words. */
export const readListFile = async (file: File): Promise<Table[]> => { if (!await atHome()) throw new HomeError(0, 'Lists can be read when Ceramic Studio was started by double-clicking it.'); return json<Table[]>(`lists/read/${encodeURIComponent(file.name)}`, { method: 'POST', body: file }); };
/** One sheet of a floor plan, and its picture as base64. */
export const readPlanFile = (file: File, page: number) => json<{ sheet: Sheet; picture: string }>(`plans/read/${encodeURIComponent(file.name)}/${page}`, { method: 'POST', body: file });
export const catalogState = async (): Promise<KeeperState> => { if (!await atHome()) throw new HomeError(0, 'Only when Ceramic Studio was started with its own server.'); return json<KeeperState>('catalog'); };
export const lookNow = () => json<KeeperState>('catalog/look', { method: 'POST' });
export const takeIn = (maker: string, full: boolean) => json<KeeperState>(`catalog/${maker}/take`, { method: 'POST', body: full ? 'full' : '' });
export const setKeeping = (on: boolean) => json<KeeperState>('catalog/on', { method: 'PUT', body: String(on) });
/** A maker's products as the app has read them since, or null when there is nothing newer than what came with it. */
export const newerFile = async (maker: string): Promise<unknown> => { try { return await json<unknown>(`catalog/${maker}`); } catch { return null; } };
export type { BroughtBack, CopyListed, CopyState };
/** Copies of the jobs in a second place (server/copies.ts). */
export const copyState = () => json<CopyState>('copies');
export const copyTo = (to: string | null) => json<CopyState>('copies', { method: 'PUT', body: JSON.stringify({ to }) });
export const copyNow = () => json<CopyState>('copies/now', { method: 'POST' });
export const listCopies = () => json<CopyListed[]>('copies/list');
export const bringBack = (copy: string, jobs: string[] | null) => json<BroughtBack>('copies/back', { method: 'POST', body: JSON.stringify({ copy, jobs }) });
export type { PhoneState, ScanState };
/** Lets a phone in the same network send one film (server/phone.ts), or closes that again. */
export const phoneState = () => json<PhoneState>('phone');
export const letPhone = (open: boolean, units?: 'in' | 'mm', address?: string) => json<PhoneState>('phone', { method: 'PUT', body: JSON.stringify({ open, units, address }) });
/** Films and room scans in the jobs folder, newest first (server/scans.ts). */
/** A page of a job as a PDF. */
export const makePdf = async (html: string): Promise<Blob> => (await ask('pdf', { method: 'POST', body: html })).blob();
/** The books made after approvals (server/issues.ts). */
export const booksOf = (id: string) => json<Shelf>(`jobs/${id}/books`);
export const makeBook = (id: string) => json<Issue>(`jobs/${id}/books`, { method: 'POST' });
export const bookUrl = (id: string, number: number, name: string) => `/api/jobs/${id}/books/${number}/${name}`;
export const listScans = () => json<ScanState[]>('scans');
export const addScan = (file: File) => json<ScanState>(`scans/new/${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
export const scanAgain = (id: string) => json<ScanState>(`scans/${id}/again`, { method: 'POST' });
export const removeScan = (id: string) => json(`scans/${id}`, { method: 'DELETE' });
export const scanResult = (id: string) => json<unknown>(`scans/${id}/result`);
export const scanPictureUrl = (id: string, name: string) => `/api/scans/${id}/pictures/${name}`;
/** The jobs as the gallery shows them. */
export const listGallery = () => json<Hung[]>('gallery');
export const finishedUrl = (id: string, picture: string, at: string) => `/api/jobs/${id}/pictures/${picture}?${Date.parse(at)}`;
export const pictureUrl = (j: Listed) => j.picture && `/api/jobs/${j.id}/picture?${j.picture}`;

/** What the AI did to a job, step by step, and which job it worked on last (server/steps.ts). */
export const stepsOf = (id: string) => json<Step[]>(`jobs/${id}/steps`);
export const lastStep = () => json<{ id: string; at: string } | null>('steps');
export type { Seen, Step };

/** Those with `true` also hear every step of the AI. The others would look up their lists again at each. */
const hearing = new Map<(t: Told) => void, boolean>();
let events: EventSource | null = null;
/** Listens again after somebody signed in: a browser gives up for good when it is refused. */
export function hearAgain(): void { if (events?.readyState === EventSource.CLOSED) { events = null; if (hearing.size) connect(); } }
/** Tells what others change in the folder, for as long as somebody listens. `newer` is told when the app itself was replaced by a newer one. */
export function hear(heard: (t: Told | { type: 'newer' } | { type: 'back' }) => void): () => void { return listen(heard as (t: Told) => void, false); }
export const watch = (heard: (t: Told | Seen | { type: 'newer' } | { type: 'back' }) => void): () => void => listen(heard as (t: Told) => void, true);
function listen(heard: (t: Told) => void, steps: boolean): () => void {
  hearing.set(heard, steps);
  if (!events) connect();
  return () => { hearing.delete(heard); setTimeout(() => { if (!hearing.size) { events?.close(); events = null; } }, 1000); };
}
function connect(): void {
  const own = events = new EventSource(`/api/events?by=${encodeURIComponent(ME)}`);
  own.onerror = () => { if (own.readyState === EventSource.CLOSED && own === events) dispatchEvent(new Event(SIGNED_OUT)); };
  own.onmessage = e => {
    const t = JSON.parse(e.data) as Told | { type: 'hello'; version: string };
    // Every new connection starts with a greeting: something may have changed while there was none.
    if (t.type === 'hello') { const say = { type: t.version === version ? 'back' : 'newer' } as unknown as Told; hearing.forEach((_, h) => h(say)); return; }
    const step = ['step', 'why', 'doing'].includes(t.type);
    if (t.by !== ME) hearing.forEach((steps, h) => { if (steps || !step) h(t); });
  };
}
export const whoWords = (by: string, who = '') => by.startsWith('mcp') ? who ? `the assistant of ${who}` : 'the assistant' : who || 'another window';
export type { Here };
/** The other windows that have this job open. */
export const whoHere = (id: string) => json<Here[]>(`here/${id}`);
/** Papers and files the assistant or this app saved beside a job. */
export type Saved = { folder: string; name: string; size: number; at: string };
export const savedFiles = (id: string) => json<Saved[]>(`jobs/${id}/files`);
/** Says which job is open in this window; empty for none. */
export const openHere = (id: string) => ask('here', { method: 'PUT', body: id });
