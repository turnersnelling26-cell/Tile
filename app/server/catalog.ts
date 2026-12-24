// The catalog files as the server's side reads them. The app itself loads the same files with its own bundle (ui/catalog.ts).
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCatalog } from '../src/core/catalog.ts';
import { joinCatalog, type Catalog } from '../src/core/products.ts';

const FOLDER = fileURLToPath(new URL('../src/catalog/', import.meta.url));
let read: Catalog | null = null;
export const catalog = (): Catalog => read ??= joinCatalog(readdirSync(FOLDER).filter(f => f.endsWith('.json')).sort().map(f => readCatalog(JSON.parse(readFileSync(FOLDER + f, 'utf8')))));
