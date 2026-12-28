// Reads the product pages of happy-floors.com:  node tools/read-happy.ts
// One request at a time with 5 s between, robots.txt kept (server/readers/polite.ts). Pages stay in runs/happy (not in git), and only one that the site's list calls newer is asked for again. Facts go to server/readers/known/happy.json: numbers, colors, sizes, finishes
// and the lines under "Other Details"; no prices, no descriptions and no pictures, only the address of one picture for each color (tools/read-colors.ts). Then:  node tools/build-lists.ts happy
// --kept asks for nothing and takes the pages that were kept.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { politePages, readSitemap } from '../server/readers/polite.ts';
import { happyFacts, type HappyPage } from '../server/readers/happy.ts';

const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), site = politePages({ folder: path('../runs/happy'), pause: 5000 }), day = new Date().toISOString().slice(0, 10), ROOT = 'https://happy-floors.com';
const text = async (u: string) => { const b = await site.bytes(u); if (!b) throw new Error(`${u} is not there`); return Buffer.from(b).toString('utf8'); };
const only = process.argv.includes('--kept'), all: { url: string; changed: string }[] = [];
if (only) for (const url of Object.keys(JSON.parse(readFileSync(path('../runs/happy/index.json'), 'utf8')))) all.push({ url, changed: '' });
else for (const l of readSitemap((await text(`${ROOT}/sitemap.xml`)).replace(/<(\/?)sitemap>/g, '<$1url>')).filter(x => /sitemap_products/.test(x.url))) all.push(...readSitemap(await text(l.url)));
const pages: HappyPage[] = [];
for (const { url, changed } of all.filter(x => /\/products\/[^/?.]+$/.test(x.url)).sort((a, b) => a.url < b.url ? -1 : 1)) {
  const get = async (u: string) => (only ? site.kept(u) : await site.page(u, changed))?.text, html = await get(url), list = html && await get(`${url}.js`); if (!html || !list) { console.log(`not there: ${url}`); continue; }
  pages.push(happyFacts(url, html, list));
}
writeFileSync(path('../server/readers/known/happy.json'), `{\n "read": "${day}",\n "pages": [\n${pages.map(p => `  ${JSON.stringify(p)}`).join(',\n')}\n ]\n}\n`);
console.log(`${pages.length} pages, ${pages.reduce((n, p) => n + p.variants.length, 0)} lines; ${site.asked()} requests`); site.save();
