import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { lookFromWords } from '../src/core/looks.ts';
import { joinCatalog, materialType } from '../src/core/products.ts';
import { readPick } from '../src/core/picks.ts';
import { emserCatalog } from '../server/readers/emser.ts';
import { catalogText } from '../server/readers/write.ts';

const at = (p: string) => new URL(p, import.meta.url), facts = JSON.parse(gunzipSync(readFileSync(at('../server/readers/known/emser.json.gz'))).toString('utf8')), { file, left } = emserCatalog(facts), c = joinCatalog([file]);
const of = (sku: string) => { for (const p of file.products) for (const i of p.items) if (i.sku === sku) return { p, i }; throw new Error(`no ${sku}`); };

test('the file of the app is what the kept lists give, and holds together', () => {
  assert.equal(catalogText(file), readFileSync(at('../src/catalog/emser.json'), 'utf8').replace(/\r\n/g, '\n')); assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []);
  assert.doesNotMatch(catalogText(file), /steam|\$\d|cloudfront/i); const skus = file.products.flatMap(p => p.items.map(i => i.sku)); assert.ok(skus.every(Boolean)); assert.equal(new Set(skus).size, skus.length, 'every number once');
  assert.equal(skus.length + left.length, facts.rows.length, 'every line is in the catalog or named among what was left out');
});

test('a size is the measured one where the page gives it, because the names cut fractions off', () => {
  const { p, i } = of('F14ANTIJE0505P'); assert.deepEqual(i.size, ['125 mm', '125 mm']); assert.match(i.name, /5 x 5/); assert.match(p.facts.find(f => f.label === 'Size')!.value, /its name is rounded/);
});

test('answers read from another color say so, and TIP is no answer', () => {
  const { p } = of('C17PLURBABL0212P'); assert.deepEqual([p.floors, p.wet, p.dcof], ['unknown', 'unknown', null]);
  for (const q of file.products.filter(x => x.dcof !== null)) assert.ok(q.dcof! > 0.2 && q.dcof! < 1.2, q.name);
});

test('sheets are mosaics by the letters of their number, pebbled terrazzo is laid as squares', () => {
  assert.equal(of('M10THASWH1224').p.kind, 'tile'); const p = file.products.find(q => /^Alluro.*Palace/.test(q.name))!; assert.equal(p.kind, 'mosaic');
  const m = file.products.find(q => /^Milzetti, brushed, terrazzo, pebbled, mosaic/.test(q.name))!; assert.ok(materialType(m, m.items[0]));
});

test('colors come from its own words for the color, as its picture server refuses a program', () => {
  const hex = (sku: string) => { const { p, i } = of(sku); return lookFromWords(p, i)!.color; }; const [r, , b] = [1, 3, 5].map(k => parseInt(hex('C17PLURBABL0212P').slice(k, k + 2), 16)); assert.ok(b > r, 'Blue is blue');
});

test('people find it by name', () => { const r = readPick(c, 'emser milzetti amber groove 47x110'); assert.equal(r.tiles[0]?.item, 'C08MILZGRAM47110M'); });
