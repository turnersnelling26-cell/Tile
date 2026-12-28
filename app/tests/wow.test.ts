import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { faults, readCatalog, type CatalogFile } from '../src/core/catalog.ts';
import { lookFromWords, photographed } from '../src/core/looks.ts';
import { lab } from '../src/core/wear.ts';
import { asMaterial, findProducts, joinCatalog, materialType } from '../src/core/products.ts';
import { readPick } from '../src/core/picks.ts';
import { MAKERS } from '../server/readers/makers.ts';
import { allowed, readRobots } from '../server/readers/polite.ts';
import { readWow, wowCatalog, wowPages } from '../server/readers/wow.ts';
import { catalogText } from '../server/readers/write.ts';

// Collection pages of WOW cut down to their facts: a few colors of each version, without its texts and pictures.
const AT = 'https://www.wowdesigneu.com/collection/', html = new Map(readFileSync(new URL('./fixtures/wow/pages.html', import.meta.url), 'utf8').split(/<!-- /).slice(1).map(s => [s.slice(0, s.indexOf(' ')), s] as const));
const page = (slug: string) => readWow(`${AT}${slug}/`, html.get(slug)!)!, all = [...html.keys()].map(s => ({ page: page(s), read: '2026-12-28' })), left: string[] = [], file = wowCatalog(all, left), c = joinCatalog([file]);
const of = (sku: string) => { for (const p of file.products) for (const i of p.items) if (i.sku === sku) return { p, i }; throw new Error(`no ${sku}`); };

test('a page gives its versions with number, size and finish, and where each may go', () => {
  const p = page('casablanca'); assert.deepEqual([p.name, p.bodies], ['Casablanca', ['PORCELAIN BODY']]);
  assert.deepEqual(p.sections[0].tiles[0], { version: 'CB', color: 'Lime', size: '5x15 / 2"x6"', finish: 'GLOSS', code: '135375' });
  assert.deepEqual(p.uses[0].places.map(x => [x.where, x.yes, !!x.note]), [['Indoor Wall', true, false], ['Outdoor Wall', true, false], ['Indoor Floor', true, true], ['Outdoor Floor', true, true], ['Showers & Steam S.', true, false], ['Pool', true, false]]);
  assert.deepEqual([p.uses[0].slip, p.uses[0].wear[0]], [['DCOF >0.42'], '5 Lime']); assert.equal(readWow(AT, '<h1>Something else</h1>'), null);
});

test('the file holds together, and is the same whatever the order of its pages', () => {
  assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []); assert.equal(catalogText(wowCatalog(all.toReversed())), catalogText(file));
  for (const p of file.products) for (const i of p.items) if (p.kind !== 'tile-trim') assert.ok(materialType(p, i), p.name);
  assert.doesNotMatch(catalogText(file), /steam/i, 'steam belongs to core/steam.ts');
});

test('its real centimetres count, and its inches are the name', () => {
  const { p, i } = of('135375'); assert.deepEqual([p.name, i.name, i.size, i.pack.pieces, i.thickness], ['Casablanca CB, gloss, handcrafted look', 'Lime, 2 x 6', ['15 cm', '5 cm'], null, null]); assert.deepEqual(asMaterial(c, p, i, 'x')!.size, [150, 50]);
  const hex = of('114718'); assert.deepEqual([hex.p.shape, hex.i.size], ['hexagon', ['14 cm', '14 cm']]); assert.match(hex.p.facts.map(f => f.value).join(), /14 x 16 cm, measured flat to flat/); assert.equal(asMaterial(c, of('111376').p, of('111376').i, 'x')!.shape, 'picket');
});

test('floors by color, slip only for matte tile, and "selected outdoor floors" is no yes', () => {
  const says = (sku: string) => { const { p } = of(sku); return [p.body, p.wet, p.floors, p.exterior, p.dcof]; };
  assert.deepEqual(says('135375'), ['porcelain', 'yes', 'yes', 'unknown', null]); assert.deepEqual(says('135382'), ['porcelain', 'yes', 'yes', 'unknown', 0.42]);
  assert.deepEqual(says('123896'), ['porcelain', 'no', 'no', 'unknown', null], 'gold: except in showers and on floors'); assert.deepEqual(says('123890').slice(1, 4), ['yes', 'yes', 'yes']);
  assert.equal(of('128206').p.floors, 'yes'); assert.equal(of('128209').p.floors, 'no', 'indigo is excepted'); assert.equal(of('130048').p.floors, 'yes'); assert.equal(of('130050').p.floors, 'no', 'biscuit and tan only');
  assert.equal(of('134902').p.floors, 'no'); assert.equal(of('134900').p.dcof, null, 'below 0.42 stays in the words'); assert.match(of('134900').p.facts.map(f => f.value).join(), /<0\.42/);
  assert.deepEqual(says('128690'), ['ceramic', 'yes', 'no', 'no', null]); assert.deepEqual(says('109155'), ['ceramic', 'unknown', 'unknown', 'unknown', null], 'its page has no table');
});

test('versions get their shape and relief, and what cannot be laid is left out with the reason', () => {
  assert.match(of('135391').p.name, /ribbed/); assert.equal(lookFromWords(of('135391').p, of('135391').i)!.bumps, 'flutes'); assert.equal(lookFromWords(of('120285').p, of('120285').i)!.kind, 'marble', 'a color called Linen is no cloth'); assert.ok(lookFromWords(of('141627').p, of('141627').i)!.motif);
  const why = left.join('\n'); assert.match(why, /CB O Lime 135383: a capsule/); assert.match(why, /Nexo Quartz 142331: a tapered piece/); assert.match(why, /Crayon Indigo 109249: its number stands at .*Greige/); assert.match(why, /Abbey Stone Roots S White 128206/); assert.match(of('128206').p.name, /^Roots/);
  assert.equal(of('142276').p.facts.find(f => f.label === 'In the USA')?.value, 'Available in the USA in February 2027');
  const trim = file.products.find(p => p.name === 'Casablanca edge pieces')!; assert.deepEqual([trim.kind, trim.items[0].sku, trim.items[0].size], ['tile-trim', null, ['15 cm', '1.1 cm']]);
});

test('its PDFs and Spanish pages are closed to programs, its collections are not', () => {
  const robots = readRobots('User-agent: *\nDisallow: /wp-admin/\nDisallow: /es/\nDisallow: *.pdf$\n'), maker = MAKERS.find(m => m.id === 'wow')!; assert.equal(maker.name, 'WOW');
  assert.ok(allowed(robots, `${AT}casablanca/`)); assert.ok(!allowed(robots, 'https://www.wowdesigneu.com/wp-content/uploads/2024/11/Casablanca_web.pdf'));
  assert.deepEqual(wowPages(['collections/', 'collection/bits/', 'es/collection/bits/'].map(x => ({ url: `https://www.wowdesigneu.com/${x}`, changed: '' }))).map(x => x.url), [`${AT}bits/`]);
});

test('its tile is found in the catalog of the app, and its colors go with their names', () => {
  const app = joinCatalog([JSON.parse(readFileSync(new URL('../src/catalog/wow.json', import.meta.url), 'utf8')) as CatalogFile]), names = (text: string) => findProducts(app, { text, shelf: 'tile' }).map(x => x.product.name);
  assert.match(names('wow casablanca basil')[0], /^Casablanca/); assert.match(names('135375')[0], /^Casablanca CB, gloss/); assert.ok(names('yoko moss').some(n => /^Yoko/.test(n)));
  const at = (key: string) => lab(photographed(`wow/${key}`)!.color); assert.ok(at('fayenza/royal green')[1] < -5); assert.ok(at('fayenza/peacock blue')[2] < -3); assert.ok(at('fayenza/deep white')[0] > 80); assert.ok(at('solid/basalt')[0] < 55);
});

test('“wow” is mostly no maker', () => {
  const app = joinCatalog(['wow', 'riad'].map(f => JSON.parse(readFileSync(new URL(`../src/catalog/${f}.json`, import.meta.url), 'utf8')) as CatalogFile));
  for (const s of ['something with a wow factor in green', 'make it wow', 'Wow! that blue zellige', 'a marble shower that says wow']) assert.doesNotMatch(readPick(app, s).note, /catalog of WOW/, s);
  for (const s of ['wow casablanca basil', 'Casablanca by WOW in basil', 'WOW 135381']) assert.equal(readPick(app, s).tiles[0]?.item, '135381', s);
});
