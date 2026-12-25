// Reads a maker's product pages into src/catalog/<maker>.json:  node tools/read-maker.ts <daltile|marazzi> [--kept] [--tell]
// Pages are kept in runs/<maker>, so a reading that was broken off goes on, and a later one asks only for pages the site says it changed.
// --kept writes the file from the pages that are there, without asking the site for anything. No pictures are read: they are the maker's. --tell names what was left out.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { politePages, readSitemap, Refused } from '../server/readers/polite.ts';
import { MAKERS, type Known } from '../server/readers/makers.ts';
import { catalogText } from '../server/readers/write.ts';
import { gzipSync } from 'node:zlib';

const maker = MAKERS.find(m => m.id === process.argv[2]); if (!maker) throw new Error(`Which maker? ${MAKERS.map(m => m.id).join(', ')}`);
const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), FOLDER = path(`../runs/${maker.id}`), OUT = path(`../src/catalog/${maker.id}.json`), quiet = process.argv.includes('--kept');
mkdirSync(FOLDER, { recursive: true });
const site = politePages({ folder: FOLDER });
const map = quiet ? site.kept(maker.sitemap) : await site.page(maker.sitemap), wanted = maker.pages(readSitemap(map?.text ?? '')), odd: string[] = [], known: Record<string, Known> = {};
if (!wanted.length) throw new Error('The sitemap lists no product pages. The site has changed its layout, or it was never read.');
let missing = 0;
for (const [n, { url, changed }] of wanted.entries()) {
  try { const got = quiet ? site.kept(url) : await site.page(url, changed); if (!got) { missing++; continue; } const page = maker.read(url, got.text); known[url] = { changed, read: got.read, page }; if (!page) odd.push(url); }
  catch (e) { if (e instanceof Refused) { site.save(); throw e; } odd.push(`${url} (${(e as Error).message})`); }
  if (!quiet && n % 100 === 99) console.log(`${n + 1} of ${wanted.length} pages`);
}
if (!quiet) site.save();
const left: string[] = [], file = maker.build(known, left), wrong = faults(readCatalog(file)), series = new Set(file.products.map(p => p.name.split(', ')[0]));
console.log(`${series.size} series, ${file.products.length} products, ${file.products.reduce((n, p) => n + p.items.length, 0)} items; ${missing} pages not read yet or gone; ${odd.length} not understood; ${left.length} items left out; ${wrong.length} faults`);
if (process.argv.includes('--tell')) for (const s of [...odd, ...left, ...wrong]) console.log(`  ${s}`);
if (wrong.length) { for (const w of wrong.slice(0, 20)) console.log(`  ${w}`); process.exit(1); }
writeFileSync(OUT, catalogText(file)); console.log(`written: ${OUT}`);
// What was read of each page goes with the app, so that the owner's app asks only for pages that change from here on.
mkdirSync(path('../server/readers/known'), { recursive: true }); writeFileSync(path(`../server/readers/known/${maker.id}.json.gz`), gzipSync(JSON.stringify(known), { level: 9 }));
