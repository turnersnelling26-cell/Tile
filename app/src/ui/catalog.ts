// The catalog in the browser: its files come as parts of their own, so the app opens without waiting for them.
import { useEffect, useState } from 'react';
import { readCatalog, type CatalogFile } from '../core/catalog.ts';
import { readBrands, writeBrands, type Kept } from '../core/brand.ts';
import { joinCatalog, withLists, withLooks, type Catalog } from '../core/products.ts';
import type { KeeperState } from '../../server/readers/keeper.ts';
import { loadLibrary, onLibraryChange } from './libraryStore.ts';
import { shared } from './shared.ts';
import { atHome, catalogState, hear, newerFile } from './home.ts';

const files = import.meta.glob('../catalog/*.json', { import: 'default' });
/** The price lists the user brought. */
export const lists = shared<Kept[]>('brands', 'tile-brands', () => [], readBrands, writeBrands, here => here);
let asked: Promise<Catalog> | null = null, here: Catalog | null = null;
/** Without the price lists the user brought: what a new list is compared with. */
let plain: Catalog | null = null;
export const plainCatalog = (): Promise<Catalog> => loadCatalog().then(() => plain!);
/** Tells one reading that was taken in from the next. */
let taken = '';
const markOf = (s: KeeperState) => s.makers.map(m => `${m.id} ${m.read} ${m.items} ${JSON.stringify(m.taken?.counts)}`).join();
const readOn = (f: CatalogFile) => f.sources.reduce((d, s) => s.read > d ? s.read : d, '');
/** The files that came with the app, or what the app has read of a maker since (server/readers/keeper.ts). */
async function read(): Promise<Catalog> {
  const names = Object.keys(files).sort(), all = await Promise.all(names.map(async k => readCatalog(await files[k]())));
  if (await atHome()) for (const m of await catalogState().then(s => { taken = markOf(s); return s.makers.filter(m => m.taken); }, () => [])) {
    const own = await newerFile(m.id), n = names.findIndex(k => k.endsWith(`/${m.id}.json`)); if (!own) continue;
    try { const f = readCatalog(own); if (n < 0) all.push(f); else if (readOn(f) >= readOn(all[n])) all[n] = f; } catch { /* what came with the app stays */ }
  }
  plain = joinCatalog(all);
  return here = withLooks(withLists(plain, await lists.read().catch(() => [])), (await loadLibrary()).materials);
}
export const loadCatalog = (): Promise<Catalog> => asked ??= read().catch(e => { asked = null; throw e; });
const using = new Set<(c: Catalog) => void>(); let listening = false;
const again = () => { asked = null; void loadCatalog().then(c => using.forEach(f => f(c)), () => {}); };
/** Changes the kept lists, and everything on this screen that shows products or prices. */
export const changeLists = (how: (now: Kept[]) => Kept[]): Promise<Kept[]> => lists.change(how).then(next => { again(); return next; });
/** Takes over a new reading while the app is open. */
function follow(): void {
  if (listening) return; listening = true;
  lists.hear(again); onLibraryChange(again);
  void atHome().then(home => { if (home) hear(t => { if (t.type === 'catalog') void catalogState().then(s => { if (markOf(s) !== taken) { taken = markOf(s); again(); } }, () => {}); }); });
}
/** The catalog, or null while it loads; an error in words when it cannot be read. */
export function useCatalog(): { catalog: Catalog | null; problem: string } {
  const [catalog, setCatalog] = useState(here), [problem, setProblem] = useState('');
  useEffect(() => { let on = true; using.add(setCatalog); follow(); loadCatalog().then(c => { if (on) setCatalog(c); }, e => { if (on) setProblem((e as Error).message); }); return () => { on = false; using.delete(setCatalog); }; }, []);
  return { catalog, problem };
}
