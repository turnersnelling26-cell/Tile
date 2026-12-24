// Work that is not in a file yet, kept by this browser so that a crash, a closed window or a power cut does not lose it. A draft is removed
// when the job is saved, or closed on purpose. IndexedDB is used because pictures make a job too big for the library's storage.
import type { JobFile } from './files.ts';
import type { Kept } from './home.ts';

export type Draft = { key: string; name: string; /** When it was last changed. */ at: string; text: string; file: JobFile | null; /** Where it belongs in the jobs folder. */ kept?: Kept | null };
const STORE = 'drafts';

function run<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open('tile-drafts', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: 'key' }); };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result, work = db.transaction(STORE, mode), asked = ask(work.objectStore(STORE));
      work.oncomplete = () => { db.close(); done(asked.result); };
      work.onabort = work.onerror = () => { db.close(); fail(work.error); };
    };
  });
}
export const keepDraft = (d: Draft) => run('readwrite', s => s.put(d));
export const dropDraft = (key: string) => run('readwrite', s => s.delete(key));

const LOCK = 'tile-draft-';
/** Marks a draft as being worked on in this window. The browser lets go by itself when the window closes or crashes. */
export function holdDraft(key: string): () => void {
  const stop = new AbortController();
  let release = () => {};
  navigator.locks?.request(LOCK + key, { signal: stop.signal }, () => new Promise<void>(done => { release = done; })).catch(() => {});
  return () => { stop.abort(); release(); };
}
/** What was left behind, newest first, without the jobs that are open in other windows. */
export async function leftDrafts(): Promise<Draft[]> {
  const all = await run<Draft[]>('readonly', s => s.getAll()), held = new Set((await navigator.locks?.query())?.held?.map(l => l.name));
  return all.filter(d => !held.has(LOCK + d.key)).sort((a, b) => b.at.localeCompare(a.at));
}
