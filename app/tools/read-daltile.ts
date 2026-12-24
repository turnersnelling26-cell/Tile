// Reads Daltile's product pages into src/catalog/daltile.json:  node tools/read-daltile.ts [--kept | --colors] [--tell]
// Pages are kept in runs/daltile, so a reading that was broken off goes on, and a later one asks only for pages the site says it changed.
// --kept writes the file from the pages that are there, without asking the site for anything. --colors reads only the colors. --tell names what was left out.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { daltileCatalog, middleColor, productPages, readPage, SITEMAP, WALL_PAGE, type Kept, type Page } from '../server/readers/daltile.ts';
import { politePages, readSitemap, Refused } from '../server/readers/polite.ts';
import { hadDaltile, MAKERS, type Known } from '../server/readers/makers.ts';
import { catalogText } from '../server/readers/write.ts';
import { gzipSync } from 'node:zlib';

const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), FOLDER = path('../runs/daltile'), OUT = path('../src/catalog/daltile.json'), COLORS = `${FOLDER}/colors.json`;
const kept = process.argv.includes('--kept'), onlyColors = process.argv.includes('--colors'), quiet = kept || onlyColors;
mkdirSync(FOLDER, { recursive: true });
const site = politePages({ folder: FOLDER }), colors: Record<string, string | null> = existsSync(COLORS) ? JSON.parse(readFileSync(COLORS, 'utf8')) : {};
const map = quiet ? site.kept(SITEMAP) : await site.page(SITEMAP), wanted = productPages(readSitemap(map?.text ?? '')), odd: string[] = [], pages: { page: Page; read: string }[] = [], known: Record<string, Known> = {};
if (!wanted.length) throw new Error('The sitemap lists no product pages. The site has changed its layout, or it was never read.');
let missing = 0;
for (const [n, { url, changed }] of wanted.entries()) {
  try { const got = quiet ? site.kept(url) : await site.page(url, changed); if (!got) { missing++; continue; } const page = readPage(url, got.text); known[url] = { changed, read: got.read, page, color: null }; if (page) pages.push({ page, read: got.read }); else odd.push(url); }
  catch (e) { if (e instanceof Refused) { site.save(); throw e; } odd.push(`${url} (${(e as Error).message})`); }
  if (!quiet && n % 100 === 99) console.log(`${n + 1} of ${wanted.length} pages`);
}
const wall = quiet ? site.kept(WALL_PAGE) : await site.page(WALL_PAGE); if (!quiet) site.save();
/** One picture for each color of a series. */
const pictures = new Map<string, string>(), colorOf = (p: Page) => `${p.series}/${p.rows[0].code}`; for (const { page } of pages) if (page.rows.length && page.picture && !pictures.has(colorOf(page))) pictures.set(colorOf(page), page.picture);
if (!kept) {
  let n = 0; const images = politePages({ folder: '', pause: 1000 }), save = () => writeFileSync(COLORS, JSON.stringify(colors));
  for (const [key, url] of pictures) if (!(key in colors)) { try { const png = await images.bytes(url); colors[key] = png && middleColor(png); } catch (e) { if (e instanceof Refused) { save(); throw e; } } if (++n % 25 === 0) { save(); console.log(`${n} colors`); } }
  save();
}
if (!onlyColors) {
  const all: Kept[] = pages.map(x => ({ ...x, color: x.page.rows.length ? colors[colorOf(x.page)] ?? null : null })), { file, series, left } = daltileCatalog(all, { read: wall?.read ?? map!.read }, hadDaltile), wrong = faults(readCatalog(file));
  console.log(`${series.length} series, ${file.products.length} products, ${file.products.reduce((n, p) => n + p.items.length, 0)} items; ${missing} pages not read yet or gone; ${odd.length} not understood; ${left.length} items left out; ${wrong.length} faults`);
  if (process.argv.includes('--tell')) for (const s of [...odd, ...left, ...wrong]) console.log(`  ${s}`);
  if (wrong.length) { for (const w of wrong.slice(0, 20)) console.log(`  ${w}`); process.exit(1); }
  writeFileSync(OUT, catalogText(file)); console.log(`written: ${OUT}`);
  // What was read of each page goes with the app, so that the owner's app asks only for pages that change from here on.
  for (const k of Object.values(known)) if (k.page?.rows.length) k.color = colors[colorOf(k.page)] ?? null;
  mkdirSync(path('../server/readers/known'), { recursive: true }); writeFileSync(path('../server/readers/known/daltile.json.gz'), gzipSync(JSON.stringify(known), { level: 9 }));
  if (catalogText(MAKERS[0].build(known)) !== catalogText(file)) throw new Error('The app would build another file from the same pages.');
}
