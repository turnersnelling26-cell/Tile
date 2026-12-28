// Reads a maker's product pages into src/catalog/<maker>.json:  node tools/read-maker.ts <daltile|marazzi|msi|riad|wow> [--kept | --pages] [--tell]
// Pages are kept in runs/<maker>, so a reading that was broken off goes on, and a later one asks only for pages the site says it changed.
// --kept writes the file from the pages that are there, without asking the site for anything. No pictures are read: they are the maker's. --tell names what was left out.
// --pages does the same from pages that were read by another program into runs/<maker>/pages (<last part of the address>.html.gz, with all addresses in runs/<maker>/urls.txt), as Riad Tile's were. It can be run again whenever more of them are there.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { listedPages, politePages, Refused } from '../server/readers/polite.ts';
import { MAKERS, type Known } from '../server/readers/makers.ts';
import { catalogText } from '../server/readers/write.ts';
import { gunzipSync, gzipSync } from 'node:zlib';

const maker = MAKERS.find(m => m.id === process.argv[2]); if (!maker) throw new Error(`Which maker? ${MAKERS.map(m => m.id).join(', ')}`);
const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), FOLDER = path(`../runs/${maker.id}`), OUT = path(`../src/catalog/${maker.id}.json`), loose = process.argv.includes('--pages'), quiet = loose || process.argv.includes('--kept');
mkdirSync(FOLDER, { recursive: true });
const site = politePages({ folder: FOLDER, ...maker.slow ? { pause: maker.slow.pause, patient: true } : {} });
/** The day a page was put there is the day it was read; what the site changes after that is newer. */
const onDisk = (url: string) => { const at = `${FOLDER}/pages/${url.split('/').at(-1)}.html.gz`; if (!existsSync(at)) return null; const day = statSync(at).mtime.toISOString().slice(0, 10); return { text: gunzipSync(readFileSync(at)).toString('utf8'), read: day, changed: day }; };
const all = loose ? readFileSync(`${FOLDER}/urls.txt`, 'utf8').split(/\s+/).filter(Boolean).map(url => ({ url, changed: '' })) : await listedPages(async url => (quiet ? site.kept(url) : await site.page(url))?.text ?? null, maker.sitemap, maker.lists) ?? [], wanted = maker.pages(all), odd: string[] = [], known: Record<string, Known> = {};
if (!wanted.length) throw new Error('The sitemap lists no product pages. The site has changed its layout, or it was never read.');
let missing = 0;
for (const [n, { url, changed }] of wanted.entries()) {
  try { const got = loose ? onDisk(url) : quiet ? site.kept(url) : await site.page(url, changed); if (!got) { missing++; continue; } const page = maker.read(url, got.text); known[url] = { changed: loose ? got.read : changed, read: got.read, page }; if (!page) odd.push(url); }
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
