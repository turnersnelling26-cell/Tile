// The user's material library, kept between jobs (shared.ts says where). It can be saved to a file and read back.
import type { Material } from '../core/job.ts';
import { merge, readMaterials, writeMaterials } from '../core/library.ts';
import { shared } from './shared.ts';

export type Library = { materials: Material[]; /** Why the library cannot be used. It is left as it is. */ problem: string };
const kept = shared<Material[]>('materials', 'tile-materials', () => [], readMaterials, writeMaterials, merge);

export const loadLibrary = (): Promise<Library> => kept.read().then(materials => ({ materials, problem: '' }), e => ({ materials: [], problem: `Your library could not be read, and was left as it is. ${(e as Error).message}` }));
export const changeLibrary = async (change: (materials: Material[]) => Material[]): Promise<Library> => { const materials = await kept.change(change); here.forEach(f => f()); return { materials, problem: '' }; };
const here = new Set<() => void>();
/** Runs `heard` when the library is changed, here or elsewhere: the catalog draws tiles the way they are kept in it. */
export const onLibraryChange = (heard: () => void): void => { here.add(heard); kept.hear(heard); };
/** Exactly what is kept, even when it cannot be read. */
export const libraryText = async (): Promise<string> => await kept.text() ?? writeMaterials([]);
export const forgetLibrary = (): Promise<Library> => kept.clear().then(loadLibrary);
/** Runs `heard` when the library is changed elsewhere. Returns how to stop. */
export const onOthersChange = kept.hear;
