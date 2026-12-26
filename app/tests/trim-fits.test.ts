// Edge trim of the catalog that goes with a tile of a given thickness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { lengthMm, readCatalog } from '../src/core/catalog.ts';
import { joinCatalog } from '../src/core/products.ts';
import { trimFits } from '../src/core/trimFits.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));

test('trim offered for a tile reaches its face, and is the lowest that does', () => {
  // By hand: 3/8 in tile is 9.525 mm. SCHIENE comes 8, 9, 10, 11 and 12.5 mm high, so it is the one of 10 mm.
  const list = trimFits(catalog, 9.525, true); assert.ok(list.length > 40);
  for (const x of list) assert.ok(x.high >= 9.2 && x.high <= 12.8, `${x.p.name}, ${x.i.name}`);
  const schiene = list.filter(x => x.p.id === 'schluter-schiene-aluminum'); assert.deepEqual(schiene.map(x => lengthMm(x.i.thickness!)), schiene.map(() => 10)); assert.ok(schiene.length);
  // Each profile once before any comes again, and each finish of a profile once.
  const first = list.slice(0, new Set(list.map(x => x.p.id)).size); assert.equal(new Set(first.map(x => x.p.id)).size, first.length);
  assert.equal(new Set(list.map(x => `${x.p.id}/${x.i.name.split(', ')[0]}`)).size, list.length);
  assert.ok(list.every(x => x.p.floors !== 'no'), 'nothing its maker keeps off floors');
});
test('words narrow it down, and without tile there is nothing to fit', () => {
  const bronze = trimFits(catalog, 8, false, 'QUADEC bronze'); assert.ok(bronze.length); assert.ok(bronze.every(x => /quadec/i.test(x.p.name) && /bronze/i.test(`${x.p.name} ${x.i.name}`)));
  assert.deepEqual(trimFits(catalog, 0, false), []); assert.deepEqual(trimFits(catalog, 8, false, 'cheese'), []);
});
