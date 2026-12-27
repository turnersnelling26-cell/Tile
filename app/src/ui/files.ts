// Opening and saving job files. In Edge and Chrome the app writes straight back to the file the user picked. Other
// browsers cannot do that, so there a save is a download.
import { readJob, writeJob, type Job } from '../core/job.ts';
import type { Shape } from '../core/spaces.ts';
import type { Kept } from './home.ts';

/** The file a job came from, and exactly what it held when we last read or wrote it. */
export type JobFile = { handle: FileSystemFileHandle; text: string };
/** What a new job opens with: the form for a kind of space, or the pen to draw an outline. */
export type Beginning = 'shower' | Shape['kind'] | 'patio' | 'draw';
export type Opened = { job: Job; file: JobFile | null; saved: boolean; /** Where its unsaved changes are kept. */ draft?: string; begin?: Beginning; /** Starts on the page its designs are shown to the customer on. */ designs?: boolean;
  /** Kept in the jobs folder by itself, see home.ts: as it is there now, or null while it is not there yet. Left out when the job is a file the user picks. */ kept?: Kept | null;
  /** For work that was not saved: the job as it is in the folder. */ was?: Job };

type Picker = (options: object) => Promise<FileSystemFileHandle[] | FileSystemFileHandle>;
const picker = (name: 'showOpenFilePicker' | 'showSaveFilePicker') => (window as unknown as Record<string, Picker | undefined>)[name];
const types = [{ description: 'Tile job', accept: { 'application/json': ['.json'] } }];

/** Runs a file picker; null when the user closes it without choosing. */
async function pick<T>(ask: () => Promise<T>): Promise<T | null> {
  try { return await ask(); } catch (e) { if ((e as Error).name === 'AbortError') return null; throw e; }
}

export function download(text: string | Uint8Array<ArrayBuffer>, name: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Asks where to save a text and writes it. Null when the user cancels; 'downloaded' without file access. */
export async function saveText(text: string, suggestedName: string): Promise<'saved' | 'downloaded' | null> {
  const show = picker('showSaveFilePicker');
  if (!show) { download(text, suggestedName); return 'downloaded'; }
  const handle = await pick(() => show({ types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }], suggestedName })) as FileSystemFileHandle | null;
  if (!handle) return null;
  const out = await handle.createWritable();
  await out.write(text); await out.close();
  return 'saved';
}

/** Asks for a file and reads it. Null when the user cancels; no handle where the browser cannot write back. */
export async function openText(): Promise<{ text: string; handle: FileSystemFileHandle | null } | null> {
  const show = picker('showOpenFilePicker');
  if (!show) {
    const file = await new Promise<File | null>(done => {
      const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
      input.onchange = () => done(input.files?.[0] ?? null);
      input.oncancel = () => done(null);
      input.click();
    });
    return file && { text: await file.text(), handle: null };
  }
  const picked = await pick(() => show({ types }));
  if (!picked) return null;
  const handle = (picked as FileSystemFileHandle[])[0];
  return { text: await (await handle.getFile()).text(), handle };
}
export async function openJob(): Promise<Opened | null> {
  const got = await openText();
  return got && { job: readJob(got.text), file: got.handle && { handle: got.handle, text: got.text }, saved: true };
}
/** Opens a job again from the link kept to its file. Null when the user does not let the browser read it. */
export async function reopenJob(handle: FileSystemFileHandle): Promise<Opened | null> {
  const may = handle as unknown as { requestPermission?: (o: object) => Promise<string> };
  if (may.requestPermission && await may.requestPermission({ mode: 'read' }) !== 'granted') return null;
  const text = await (await handle.getFile()).text();
  return { job: readJob(text), file: { handle, text }, saved: true };
}

/** Saves to the job's own file, or asks where the first time. Null when the user cancels; 'downloaded' without file access. */
export async function saveJob(job: Job, file: JobFile | null): Promise<JobFile | 'downloaded' | null> {
  const text = writeJob(job), show = picker('showSaveFilePicker'), suggestedName = `${job.id}.json`;
  if (!show) {
    download(text, suggestedName);
    return 'downloaded';
  }
  const handle = file?.handle ?? await pick(() => show({ types, suggestedName })) as FileSystemFileHandle | null;
  if (!handle) return null;
  // A file that comes from an earlier visit, with a draft, needs the user's leave again.
  const may = handle as unknown as { requestPermission?: (o: object) => Promise<string> };
  if (file && may.requestPermission && await may.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('The browser was not allowed to change the file. Try again, or use Save as.');
  if (file && await (await handle.getFile()).text() !== file.text) {
    throw new Error('The file was changed somewhere else since you opened it. Use Save as to keep both.');
  }
  // The browser writes to a temporary file and swaps it in on close, so a crash cannot leave half a job.
  const out = await handle.createWritable();
  await out.write(text);
  await out.close();
  return { handle, text };
}
