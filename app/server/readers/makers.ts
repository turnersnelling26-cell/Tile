// The makers whose own sites can be read by the app, each with what the keeper (keeper.ts) needs: where its pages are listed, how one is read, and how they become a catalog file.
import { readFileSync } from 'node:fs';
import type { CatalogFile } from '../../src/core/catalog.ts';
import { DALTILE, daltileCatalog, MARAZZI, productPages, readPage, type Brand, type Page } from './daltile.ts';
import { MSI_MAP, msiCatalog, readMsi, tilePages, type MsiPage } from './msi.ts';
import { readRiad, RIAD_MAP, riadCatalog, riadPages, type RiadPage } from './riad.ts';
import { readWow, WOW_MAP, wowCatalog, wowPages, type WowPage } from './wow.ts';

/** What was read of one page. */
export type Known = { /** The day the site said it changed. */ changed: string; read: string; /** Null when the page is not laid out as expected. */ page: Page | MsiPage | RiadPage | WowPage | null };
export type Maker = {
  id: string; name: string; /** Its list of pages; where that is a list of lists, `lists` says which of them hold products. */ sitemap: string; lists?: RegExp;
  /** For a site that asked for patience: ms between two requests, when more than the usual, and to wait and go on when it answers 429. */ slow?: { pause: number };
  /** What its site says about using it, read by a person or an LLM, in our words. robots.txt is kept by polite.ts; this is for the user to decide on. */ terms: { says: string; url: string; read: string };
  /** The product pages among all pages of the site. */ pages(all: { url: string; changed: string }[]): { url: string; changed: string }[];
  read(url: string, html: string): Page | MsiPage | RiadPage | WowPage | null;
  /** What is left out goes into `left`, each with why. */ build(known: Record<string, Known>, left?: string[]): CatalogFile;
};

const listed = new Map<string, Set<string>>();
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9./]+/g, '');
/** The item numbers of a maker that are in tile.json already. */
function inTile(maker: string): Set<string> {
  const had = listed.get(maker) ?? new Set((JSON.parse(readFileSync(new URL('../../src/catalog/tile.json', import.meta.url), 'utf8')) as CatalogFile).products.filter(p => p.maker === maker).flatMap(p => p.items.map(i => plain(i.sku ?? ''))));
  listed.set(maker, had); return had;
}
/** Daltile items that are in tile.json already, read from its sales sheets with the content of a box. */
export const hadDaltile = (code: string, size: string): boolean => inTile('Daltile').has(plain(code + size));
const alike = (brand: Brand, wallRead: string, terms: Maker['terms'], had?: typeof hadDaltile): Maker => ({
  id: brand.id, name: brand.maker, sitemap: brand.sitemap, pages: all => productPages(all, brand), read: readPage, terms,
  build(known, left) { const all = Object.values(known).filter(k => k.page), told = daltileCatalog(all.map(k => ({ page: k.page as Page, read: k.read })), { read: wallRead }, had, brand); left?.push(...told.left); return told.file; },
});
export const MAKERS: Maker[] = [
  alike(DALTILE, '2026-12-24', { says: 'Its legal notice allows personal, non-commercial use of what is on the site, and asks for written permission for commercial use. If you use this for paid work, ask your Daltile representative; until then you can switch this off and read in a price list from them instead.', url: 'https://www.daltile.com/about-us/company-information/legal-notice', read: '2026-12-25' }, hadDaltile),
  alike(MARAZZI, '2026-12-24', { says: 'Marazzi belongs to Dal-Tile and has the same legal notice: personal, non-commercial use, and written permission for commercial use. If you use this for paid work, ask your Marazzi or Daltile representative; until then you can switch this off and read in a price list from them instead.', url: 'https://www.marazziusa.com/our-history/legal-notice', read: '2026-12-25' }),
  { id: 'msi', name: 'MSI', sitemap: MSI_MAP, pages: tilePages, read: readMsi,
    terms: { says: 'Its notice lets visitors in the United States and Canada use what is on the site for noncommercial personal purposes, or to do business with MSI. If you do not buy MSI tile from a dealer, switch this off.', url: 'https://www.msisurfaces.com/copyright-disclaimer.aspx', read: '2026-12-25' },
    build: (known, left) => msiCatalog(Object.values(known).filter(k => k.page).map(k => ({ page: k.page as MsiPage, read: k.read })), left, sku => inTile('MSI').has(plain(sku))) },
  { id: 'riad', name: 'Riad Tile', sitemap: RIAD_MAP, lists: /sitemap_products/, slow: { pause: 12_000 }, pages: riadPages, read: readRiad,
    terms: { says: 'Its terms allow personal, non-commercial use of the site and no copying of its content. They say nothing about programs that read it. Only facts are kept here: numbers, sizes, uses. If you use this for paid work, ask Riad Tile; until then you can switch this off.', url: 'https://riadtile.com/policies/terms-of-service', read: '2026-12-27' },
    build: (known, left) => riadCatalog(Object.values(known).filter(k => k.page).map(k => ({ page: k.page as RiadPage, read: k.read })), left) },
  { id: 'wow', name: 'WOW', sitemap: WOW_MAP, pages: wowPages, read: readWow,
    terms: { says: 'Its legal notice (in Spanish) reserves the designs, texts and pictures of the site and forbids copying them for commercial ends without permission. It says nothing about programs that read it. Only facts are kept here: numbers, sizes, uses. If you use this for paid work, ask WOW; until then you can switch this off.', url: 'https://www.wowdesigneu.com/legal-disclaimer/', read: '2026-12-28' },
    build: (known, left) => wowCatalog(Object.values(known).filter(k => k.page).map(k => ({ page: k.page as WowPage, read: k.read })), left) },
];
