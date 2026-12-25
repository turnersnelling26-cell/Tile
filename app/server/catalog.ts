// The catalog files as the server's side reads them. The app itself loads the same files with its own bundle (ui/catalog.ts). What the keeper has read since
// (readers/keeper.ts) takes the place of the file that came with the app, here and there.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalog } from '../src/core/catalog.ts';
import { readBrands, type Kept } from '../src/core/brand.ts';
import { readMaterials } from '../src/core/library.ts';
import { joinCatalog, withLists, withLooks, type Catalog } from '../src/core/products.ts';
import { currentFile, type Files } from './readers/keeper.ts';

const FOLDER = fileURLToPath(new URL('../src/catalog/', import.meta.url));
/** Where the owner's app keeps what it read, inside the jobs folder. No job can have this name. */
export const CATALOG_FOLDER = '_catalog';
let files: Files | null = null, own: string | null = null, lists = '', library = '', read: { mark: string; catalog: Catalog } | null = null;
export const bundledFiles = (): Files => files ??= readdirSync(FOLDER).filter(f => f.endsWith('.json')).sort().map(name => ({ name, file: readCatalog(JSON.parse(readFileSync(join(FOLDER, name), 'utf8'))) }));
/** Says which jobs folder this program works on. */
export const useJobs = (jobs: string): void => { own = join(jobs, CATALOG_FOLDER); lists = join(jobs, 'brands.json'); library = join(jobs, 'materials.json'); };
/** The user's library, for the looks they put right. */
const mine = () => { try { return library && existsSync(library) ? readMaterials(readFileSync(library, 'utf8')) : []; } catch { return []; } };
const stamp = (file: string) => file && existsSync(file) ? `${statSync(file).mtimeMs} ${statSync(file).size} ` : '- ';
/** The price lists the user brought. One that cannot be read is left alone, and the catalog works without it. */
function kept(): Kept[] { if (!lists || !existsSync(lists)) return []; try { return readBrands(readFileSync(lists, 'utf8')); } catch { return []; } }
export function catalog(): Catalog {
  const seen = stamp(lists) + stamp(library), names = bundledFiles().map(f => f.name), mark = !own ? '' : seen + names.map(n => { const at = join(own!, n); return existsSync(at) ? `${n} ${statSync(at).mtimeMs}` : ''; }).join('|');
  if (read?.mark !== mark) read = { mark, catalog: withLooks(withLists(withoutLists(), kept()), mine()) };
  return read.catalog;
}
/** Without what the user brought: what a list is compared with. */
export const withoutLists = (): Catalog => joinCatalog(bundledFiles().map(({ name, file }) => currentFile(own, name, file)!));
