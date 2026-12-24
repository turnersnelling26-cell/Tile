// Checks catalog files before they are used: node tools/check-catalog.ts src/catalog/schluter-profiles.json
import { readFileSync } from 'node:fs';
import { faults, readCatalog } from '../src/core/catalog.ts';

let bad = false;
for (const name of process.argv.slice(2)) {
  try {
    const f = readCatalog(JSON.parse(readFileSync(name, 'utf8'))), found = faults(f), items = f.products.flatMap(p => p.items);
    console.log(`${name}: ${f.products.length} products, ${items.length} items, ${items.filter(i => i.sku).length} with an item number, ${found.length} faults`);
    for (const x of found.slice(0, 40)) console.log(`  ${x}`);
    bad ||= found.length > 0;
  } catch (e) { bad = true; console.log(`${name}: ${(e as Error).message}`); }
}
process.exit(bad ? 1 : 0);
