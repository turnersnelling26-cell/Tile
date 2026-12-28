import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { lookFromWords } from '../src/core/looks.ts';
import { asMaterial, joinCatalog, materialType } from '../src/core/products.ts';
import { readPick } from '../src/core/picks.ts';
import { layingOf, whyNotLaid } from '../src/core/sheeted.ts';
import { speartekCatalog, type SpeartekFacts } from '../server/readers/speartek.ts';
import { catalogText } from '../server/readers/write.ts';

const text = (at: string) => readFileSync(new URL(at, import.meta.url), 'utf8'), facts = JSON.parse(text('../server/readers/known/speartek.json')) as SpeartekFacts, { file, left } = speartekCatalog(facts), c = joinCatalog([file]);
const of = (sku: string) => { for (const p of file.products) for (const i of p.items) if (i.sku === sku) return { p, i }; throw new Error(`no ${sku}`); };

test('the file of the app is what the kept facts give, and holds together', () => {
  assert.equal(catalogText(file), text('../src/catalog/speartek.json').replace(/\r\n/g, '\n')); assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []);
  assert.doesNotMatch(catalogText(file), /steam|\$\d/i); const skus = file.products.flatMap(p => p.items.map(i => i.sku)).filter(Boolean); assert.equal(new Set(skus).size, skus.length, 'every number once');
  assert.deepEqual(skus.filter(s => facts.discontinued.includes(s!)), []);
});

test('the blank in a number is filled with the code of the color, and the item says from what', () => {
  const { p, i } = of('PKTAQS2.5X10MAT'); assert.deepEqual([p.name, i.name, i.size, i.pack.area], ['Picket, matte, picket', 'Aqua Sea, 2.5 x 10', ['10 in', '2.5 in'], '4.73 sqft']); assert.match(i.seen!, /from PKT_+2\.5X10MAT and AQS/);
  assert.equal(asMaterial(c, p, i, 'x')!.shape, 'picket'); assert.ok(!file.products.some(q => q.items.some(x => /^AROX.*12X24/.test(x.sku ?? ''))), 'the onyx colors of Aura are not sold in 12 x 24');
});

test('ratings only as far as its pages give them', () => {
  const says = (sku: string) => { const { p } = of(sku); return [p.body, p.wet, p.floors]; };
  assert.deepEqual(says('PKTAQS2.5X10MAT'), ['porcelain', 'yes', 'yes']); assert.deepEqual(says('PKTAQS2.5X10GL'), ['porcelain', 'yes', 'no'], 'floors: matte only'); assert.deepEqual(says('CASABLK1.2X2BSKTWVH'), ['stone', 'unknown', 'unknown']);
  assert.ok(file.products.every(p => p.dcof === null), 'the catalog gives no DCOF');
});

test('its marble basketweave is laid one by one round a small square, and sets without sizes are not guessed', () => {
  const { p, i } = of('CASABLK1.2X2BSKTWVH'), l = layingOf(p, i)!; assert.equal(l.laidAs!.pattern, 'basketweave-dot'); assert.equal(l.laidAs!.other!.color, '#1f1f20'); assert.ok(Math.abs(l.laidAs!.other!.size - 6.985) < 0.01); assert.match(l.said[0], /does not give the size of the dots/);
  const diamond = file.products.find(q => /diamondback/.test(q.name))!; assert.equal(materialType(diamond, diamond.items[0]), null);
  const hera = file.products.find(q => /^Hera/.test(q.name))!; assert.equal(layingOf(hera, hera.items[0]), null); assert.match(whyNotLaid(hera, hera.items[0]), /herringbone/);
  const star = file.products.find(q => /^Duella.*star$/.test(q.name))!, cross = file.products.find(q => /^Duella.*cross$/.test(q.name))!; assert.deepEqual(layingOf(cross, cross.items[0])!.size, layingOf(star, star.items[0])!.size, 'the two fit together');
});

test('looks: ribs, wood that is called Prism, and printed patterns', () => {
  const look = (name: RegExp) => { const p = file.products.find(q => name.test(q.name))!; return lookFromWords(p, p.items[0])!; };
  assert.equal(look(/^Reed/).bumps, 'flutes'); assert.deepEqual([look(/^Prism/).kind, look(/^Prism/).motif], ['wood', undefined]); assert.ok(look(/^Mediterranea, matte, deco/).motif); assert.equal(look(/^Olympia/).kind, 'marble');
});

test('people find it by name, and the dots of a sheet are not the stone', () => {
  const first = (s: string) => { const r = readPick(c, s); return [r.state, r.tiles[0]?.item]; };
  assert.deepEqual(first('spear tek Casa Bianca basketweave with black dots'), ['sure', 'CASABLK1.2X2BSKTWVH']); assert.match(readPick(c, 'oyster bay hexagon').tiles[0].name, /Oyster Bay Marble/); assert.equal(first('BILASBSKTWVPO')[1], 'BILASBSKTWVPO', 'a number without digits');
  assert.match(left.join('\n'), /CAOYFA\.5X1\.2MINIH: called polished/);
});
