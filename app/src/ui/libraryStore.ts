// The user's material library, kept by this browser on this PC. There is no server, so the browser's own storage is the
// only place that needs no file to be picked. It can be saved to a file and read back.
import type { Material } from '../core/job.ts';
import { readMaterials, writeMaterials } from '../core/library.ts';

const KEY = 'tile-materials';
export type Library = { materials: Material[]; /** Why the stored library cannot be used. It is left as it is. */ problem: string };

export function loadLibrary(): Library {
  try { const text = localStorage.getItem(KEY); return { materials: text === null ? [] : readMaterials(text), problem: '' }; }
  catch (e) { return { materials: [], problem: `Your library could not be read, and was left as it is. ${(e as Error).message}` }; }
}
/** Reads the library again before changing it, so another open window's changes are kept. Throws when it cannot be saved. */
export function changeLibrary(change: (materials: Material[]) => Material[]): Library {
  const now = loadLibrary();
  if (now.problem) throw new Error(now.problem);
  const materials = change(now.materials);
  localStorage.setItem(KEY, writeMaterials(materials));
  return { materials, problem: '' };
}
/** Exactly what is stored, even when it cannot be read. */
export const libraryText = (): string => localStorage.getItem(KEY) ?? writeMaterials([]);
export const forgetLibrary = (): Library => { localStorage.removeItem(KEY); return loadLibrary(); };
/** Runs `heard` when another window changes the library. Returns how to stop. */
export function onOtherWindow(heard: () => void): () => void {
  const listen = (e: StorageEvent) => { if (e.key === KEY || e.key === null) heard(); };
  addEventListener('storage', listen);
  return () => removeEventListener('storage', listen);
}
