// The catalog in the browser: its files come as parts of their own, so the app opens without waiting for them.
import { useEffect, useState } from 'react';
import { readCatalog } from '../core/catalog.ts';
import { joinCatalog, type Catalog } from '../core/products.ts';

const files = import.meta.glob('../catalog/*.json', { import: 'default' });
let asked: Promise<Catalog> | null = null, here: Catalog | null = null;
export const loadCatalog = (): Promise<Catalog> => asked ??= Promise.all(Object.keys(files).sort().map(k => files[k]())).then(all => here = joinCatalog(all.map(readCatalog))).catch(e => { asked = null; throw e; });
/** The catalog, or null while it loads; an error in words when it cannot be read. */
export function useCatalog(): { catalog: Catalog | null; problem: string } {
  const [catalog, setCatalog] = useState(here), [problem, setProblem] = useState('');
  useEffect(() => { let on = true; loadCatalog().then(c => { if (on) setCatalog(c); }, e => { if (on) setProblem((e as Error).message); }); return () => { on = false; }; }, []);
  return { catalog, problem };
}
