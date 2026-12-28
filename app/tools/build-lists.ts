// Builds src/catalog/<maker>.json from the facts in server/readers/known:  node tools/build-lists.ts <emser|happy> [--tell]
// For the makers whose whole shop is read as one list (tools/read-emser.ts, tools/read-happy.ts). --tell lists what is left out, with why. The picture to read each color from goes to runs/<maker>/pictures.json for tools/read-colors.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { emserCatalog } from '../server/readers/emser.ts';
import { happyCatalog } from '../server/readers/happy.ts';
import { catalogText } from '../server/readers/write.ts';

const path = (s: string) => fileURLToPath(new URL(s, import.meta.url)), known = (s: string) => { const b = readFileSync(path(`../server/readers/known/${s}`)); return JSON.parse((s.endsWith('.gz') ? gunzipSync(b) : b).toString('utf8')); };
const BUILD: Record<string, () => ReturnType<typeof happyCatalog>> = { emser: () => emserCatalog(known('emser.json.gz')), happy: () => happyCatalog(known('happy.json')) };
const maker = process.argv[2]; if (!BUILD[maker]) throw new Error(`Which maker? ${Object.keys(BUILD).join(', ')}`);
const { file, left, pictures } = BUILD[maker](), wrong = faults(readCatalog(file)); if (wrong.length) { console.error(`${wrong.length} faults\n${wrong.slice(0, 40).join('\n')}`); process.exit(1); }
writeFileSync(path(`../src/catalog/${maker}.json`), catalogText(file)); writeFileSync(path(`../runs/${maker}/pictures.json`), `${JSON.stringify(Object.fromEntries(pictures), null, 1)}\n`);
console.log(`${file.products.length} products, ${file.products.reduce((t, p) => t + p.items.length, 0)} items, ${pictures.size} colors with a picture, ${left.length} lines left out or changed`); if (process.argv.includes('--tell')) console.log(left.join('\n'));
