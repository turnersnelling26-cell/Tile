// Reads one average color for each tile color from the pictures on its maker's site:  node tools/read-colors.ts <daltile|marazzi|msi> [--write]
// Needs the pages of tools/read-maker.ts in runs/<maker>; what was read is kept in runs/<maker>/averages.json, so a reading that was broken off goes on. Pictures are never kept (server/readers/colors.ts).
// --write asks for nothing and puts what was read for all makers into src/core/tileColors.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCatalog } from '../src/core/catalog.ts';
import { colorKey, lookFromWords } from '../src/core/looks.ts';
import { averageOf, listed, picturesOf, pixelsOf } from '../server/readers/colors.ts';
import { politePages, Refused } from '../server/readers/polite.ts';

type Read = Record<string, { color: string; spread: number; picture: string; read: string } | null>;
const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), MAKERS = ['daltile', 'marazzi', 'msi'], file = (m: string) => path(`../runs/${m}/averages.json`), got = (m: string): Read => existsSync(file(m)) ? JSON.parse(readFileSync(file(m), 'utf8')) : {};
if (process.argv.includes('--write')) {
  const all = Object.entries(Object.assign({}, ...MAKERS.map(got)) as Read).flatMap(([k, v]) => v ? [[k, v] as const] : []).sort(([a], [b]) => a < b ? -1 : 1), series = Map.groupBy(all, ([k]) => k.slice(0, k.lastIndexOf('/')));
  const q = (s: string) => JSON.stringify(s), days = all.map(([, v]) => v.read).sort();
  writeFileSync(path('../src/core/tileColors.ts'), `// Written by tools/read-colors.ts, not by hand: the average color of each tile color in the pictures on its maker's site, read ${days[0]} to ${days.at(-1)}. One number each and
// nothing else of the pictures (docs/CATALOG.md). "color,spread": the spread is how far its pixels lie from light to dark (L*). By maker and series, then the name of the color.
export const TILE_COLORS: Record<string, Record<string, string>> = {\n${[...series].map(([s, l]) => `  ${q(s)}: { ${l.map(([k, v]) => `${q(k.slice(s.length + 1))}: ${q(`${v.color},${v.spread}`)}`).join(', ')} },`).join('\n')}\n};\n`);
  console.log(`${all.length} colors written`); process.exit();
}
const maker = process.argv[2]; if (!MAKERS.includes(maker)) throw new Error(`Which maker? ${MAKERS.join(', ')}`);
const pages = politePages({ folder: path(`../runs/${maker}`) }), site = politePages({ folder: '' }), names = new Set<string>(), read = got(maker), msi = maker === 'msi';
for (const url of Object.keys(JSON.parse(readFileSync(path(`../runs/${maker}/index.json`), 'utf8')))) {
  const text = pages.kept(url)?.text ?? ''; if (!text || text.startsWith('<?xml')) continue;
  for (const [, n] of text.matchAll(msi ? /(https:\/\/cdn\.msisurfaces\.com\/images\/(?:mosaics|porcelainceramic|colornames|skus|colornames\/skus|hardscaping\/detail)\/[^\s"'<>()\\/]+\.(?:jpg|png))/gi : /https:\/\/s7d9\.scene7\.com\/is\/image\/daltile\/([A-Za-z0-9_.\-]+)/g)) names.add(n);
}
const wanted = new Map<string, { codes: Set<string>; series: string; color: string }>(), all = listed([...names]);
for (const p of readCatalog(JSON.parse(readFileSync(path(`../src/catalog/${maker}.json`), 'utf8'))).products) for (const i of p.items) if (lookFromWords(p, i)) {
  const w = wanted.get(colorKey(p, i)) ?? wanted.set(colorKey(p, i), { codes: new Set(), series: p.name.split(',')[0], color: i.name.split(',')[0].replace(/^matte /i, '') }).get(colorKey(p, i))!;
  const code = /Color Code:? ([A-Z0-9]+)/.exec(i.seen)?.[1]; if (code) w.codes.add(code);
}
const today = new Date().toISOString().slice(0, 10), save = () => writeFileSync(file(maker), JSON.stringify(read, null, 1)); let n = 0, none = 0;
console.log(`${wanted.size} colors, ${all.length} pictures named, ${[...wanted].filter(([, w]) => picturesOf(all, [...w.codes], w.series, w.color).length).length} colors with one`);
for (const [key, w] of wanted) {
  if (read[key] !== undefined) continue;
  let hit: Read[string] = null;
  for (const picture of picturesOf(all, [...w.codes], w.series, w.color).slice(0, 2)) {
    try { const bytes = await site.bytes(msi ? picture : `https://s7d9.scene7.com/is/image/daltile/${picture}?wid=240`), a = bytes && averageOf(await pixelsOf(bytes)); if (a) { hit = { ...a, picture, read: today }; break; } }
    catch (e) { if (e instanceof Refused) { save(); throw e; } console.log(`  ${key}: ${(e as Error).message}`); }
  }
  read[key] = hit; if (!hit) none++; if (++n % 25 === 0) save(); if (n % 100 === 0) console.log(`${n} read, ${none} without`);
}
save(); console.log(`done: ${Object.values(read).filter(Boolean).length} of ${wanted.size}`);
