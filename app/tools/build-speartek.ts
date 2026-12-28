// Builds src/catalog/speartek.json from the facts that tools/read-speartek.py wrote:  node tools/build-speartek.ts [--tell]
// It also writes one average color for each tile color to runs/speartek/averages.json; node tools/read-colors.ts --write takes them into the app. --tell lists what is left out.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { catalogText } from '../server/readers/write.ts';
import { speartekCatalog, type SpeartekFacts } from '../server/readers/speartek.ts';

const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), { file, left, tones } = speartekCatalog(JSON.parse(readFileSync(path('../server/readers/known/speartek.json'), 'utf8')) as SpeartekFacts), wrong = faults(readCatalog(file));
if (wrong.length) { console.error(wrong.slice(0, 40).join('\n')); process.exit(1); }
writeFileSync(path('../src/catalog/speartek.json'), catalogText(file)); mkdirSync(path('../runs/speartek'), { recursive: true }); writeFileSync(path('../runs/speartek/averages.json'), `${JSON.stringify(tones, null, 1)}\n`);
console.log(`${file.products.length} products, ${file.products.reduce((t, p) => t + p.items.length, 0)} items, ${Object.keys(tones).length} colors, ${left.length} lines left out`); if (process.argv.includes('--tell')) console.log(left.join('\n'));
