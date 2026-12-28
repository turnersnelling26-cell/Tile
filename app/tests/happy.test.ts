import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { lookFromWords } from '../src/core/looks.ts';
import { joinCatalog, materialType } from '../src/core/products.ts';
import { readPick } from '../src/core/picks.ts';
import { whyNotLaid } from '../src/core/sheeted.ts';
import { happyCatalog } from '../server/readers/happy.ts';
import { catalogText } from '../server/readers/write.ts';

const text = (at: string) => readFileSync(new URL(at, import.meta.url), 'utf8'), { file, left } = happyCatalog(JSON.parse(text('../server/readers/known/happy.json'))), c = joinCatalog([file]);
const of = (sku: string) => { for (const p of file.products) for (const i of p.items) if (i.sku === sku) return { p, i }; throw new Error(`no ${sku}`); };

test('the file of the app is what the kept facts give, and holds together', () => {
  assert.equal(catalogText(file), text('../src/catalog/happy.json').replace(/\r\n/g, '\n')); assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []);
  assert.doesNotMatch(catalogText(file), /steam|\$\d|cdn\.shopify/i); const skus = file.products.flatMap(p => p.items.map(i => i.sku)).filter(Boolean); assert.equal(new Set(skus).size, skus.length, 'every number once');
});

test('a number that stands on several lines is not given to any of them', () => {
  const p = file.products.find(q => /^Eternity.*mixed mosaic/.test(q.name))!; assert.ok(p.items.every(i => i.sku === null));
});

test('sizes marked (Wall) are the ceramic ones, and not for floors', () => {
  const wall = of('10501-C').p, floor = of('10500-C').p; assert.deepEqual([wall.body, wall.floors], ['ceramic', 'no']); assert.deepEqual([floor.body, floor.floors], ['porcelain', 'yes']);
});

test('what its pages do not say stays open', () => {
  assert.ok(file.products.every(p => p.dcof === null && p.exterior !== 'no'), 'no DCOF is given'); assert.ok(file.products.filter(p => p.kind !== 'tile-trim').every(p => p.items.every(i => i.pack.area === null)), 'the boxes stand only in its brochures');
  const paver = of('10384-S'); assert.deepEqual([paver.i.thickness, paver.p.exterior], ['20 mm', 'unknown']);
  const hexagon = file.products.find(q => /^Arona, polished, hexagon mosaic/.test(q.name))!; assert.equal(materialType(hexagon, hexagon.items[0]), null); assert.match(whyNotLaid(hexagon, hexagon.items[0]), /\(hexagon\) but not the size/);
});

test('looks: Glaciar is white with a raised face, and stone and wood are known by the words of their collection', () => {
  const look = (name: RegExp) => { const p = file.products.find(q => name.test(q.name))!; return lookFromWords(p, p.items[0])!; };
  assert.ok(file.products.filter(p => /^Glaciar/.test(p.name)).every(p => p.items.every(i => /^White/.test(i.name)))); assert.equal(look(/^Stowe/).kind, 'wood'); assert.equal(look(/^Crash, natural/).kind, 'marble');
});

test('people find it by name, and what was left out is told', () => {
  const r = readPick(c, 'happy floors stowe maple 8x48'); assert.equal(r.tiles[0]?.item, '10510-C'); assert.ok(left.length > 40); assert.match(left.join('\n'), /Palissandro/i);
});
