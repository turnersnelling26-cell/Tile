// The makers whose own sites can be read by the app, each with what the keeper (keeper.ts) needs: where its pages are listed, how one is read, and how they become a catalog file.
import { readFileSync } from 'node:fs';
import type { CatalogFile } from '../../src/core/catalog.ts';
import { daltileCatalog, productPages, readPage, SITEMAP, type Page } from './daltile.ts';

/** What was read of one page. */
export type Known = { /** The day the site said it changed. */ changed: string; read: string; /** Null when the page is not laid out as expected. */ page: Page | null };
export type Maker = {
  id: string; name: string; sitemap: string;
  /** What its site says about using it, read by a person or an LLM, in our words. robots.txt is kept by polite.ts; this is for the user to decide on. */ terms: { says: string; url: string; read: string };
  /** The product pages among all pages of the site. */ pages(all: { url: string; changed: string }[]): { url: string; changed: string }[];
  read(url: string, html: string): Page | null;
  build(known: Record<string, Known>): CatalogFile;
};

let listed: Set<string> | null = null;
/** Daltile items that are in tile.json already, read from its sales sheets with the content of a box. */
export function hadDaltile(code: string, size: string): boolean {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9./]+/g, '');
  listed ??= new Set((JSON.parse(readFileSync(new URL('../../src/catalog/tile.json', import.meta.url), 'utf8')) as CatalogFile).products.filter(p => p.maker === 'Daltile').flatMap(p => p.items.map(i => plain(i.sku ?? ''))));
  return listed.has(plain(code + size));
}
export const MAKERS: Maker[] = [{
  id: 'daltile', name: 'Daltile', sitemap: SITEMAP, pages: productPages, read: readPage,
  terms: { says: 'Its legal notice allows personal, non-commercial use of what is on the site, and asks for written permission for commercial use. If you use this for paid work, ask your Daltile representative; until then you can switch this off and read in a price list from them instead.', url: 'https://www.daltile.com/about-us/company-information/legal-notice', read: '2026-12-25' },
  build: known => { const all = Object.values(known).filter(k => k.page); return daltileCatalog(all.map(k => ({ page: k.page!, read: k.read })), { read: '2026-12-24' }, hadDaltile).file; },
}];
