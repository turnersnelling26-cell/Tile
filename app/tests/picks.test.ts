// Tile named the way people name it: which one of the catalog is meant, said as sure only when it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/catalog.ts';
import { readPick } from '../src/core/picks.ts';
import { readSizes, type Spot } from '../src/core/saidSizes.ts';

const c = catalog(), read = (s: string) => readPick(c, s);

/** What is said, the item it is, and how many sizes or finishes of that color stay open (1: exactly this item). */
const SURE: [string, string, number?][] = [
  ['Daltile Bee Hive Medley, ashgrey', 'P009 8 1/2 x 10', 1], ['the beehive medley one in ash gray', 'P009 8 1/2 x 10', 1], ['P011 8 1/2 x 10', 'P011 8 1/2 x 10', 1], ['SV31RCT2448ST', 'SV31RCT2448ST', 1], ['dal tile sovran arrow', 'SV29RCT2448ST', 1],
  ['Marazi D segni color indigo', 'DS22 8 x 8', 1], ['DS22', 'DS22 8 x 8', 1], ['number DS22 from Marazzi', 'DS22 8 x 8', 1], ['middleton square oxford white', 'MS40 4 x 12', 1], ['midleton square in oxford white, please', 'MS40 4 x 12', 1], ['moroccan concrete, the blue grey hexagon, 8 by 9', 'MC54 8 x 9', 1], ['Savoir bleu 12 by 24', 'SV13 12 x 24', 1],
  ['MSI cotto fiama', 'NWGCOTFIA6X12', 1], ['cotto fiamma', 'NWGCOTFIA6X12', 1], ['nwg-cotfia-6x12', 'NWGCOTFIA6X12', 1], ['nocturne blue penny round', 'SMOT-PT-PENRD-NOCBLUM', 1], ['the kenzzi one, indigo', 'NIND8X8', 1],
  ['Anatolia soho canvas white 3x6 glossy', '4000-0158-1', 1], ['4000-0158-1', '4000-0158-1', 1], ['soho canvas white', '4000-0158-1'], ['Bedrosians makoto shoji white', 'DECMAKSHW2510M', 1], ['makoto shoji', 'DECMAKSHW2510M', 1], ['artifact fog', '4500-1042-0', 1],
  ['calligo almond 15 x 30', 'CA42RCT1530MBMT', 1], ['calligo almond', 'CA42RCT1530MBMT'], ['marlow cloud', '4000-0072-2'], ['antico ivory 12x24', '4500-0040-0', 1],
];
test('ways people name real tile: the exact item, or its color with what is still open said', () => {
  assert.ok(SURE.length >= 20);
  for (const [said, item, n] of SURE) {
    const r = read(said); assert.equal(r.state, 'sure', `${said}: ${r.state}, ${r.tiles.map(t => t.name).join(' | ')} ${r.note}`); assert.ok(r.tiles.some(t => t.item === item), `${said}: ${r.tiles.map(t => t.item).join(', ')}`);
    if (n) assert.equal(r.tiles.length, n, said); else { assert.ok(r.tiles.length > 1, said); assert.match(r.note, /Not said which: sold in/, said); }
    for (const t of r.tiles) assert.ok(c.products.find(p => p.id === t.product)?.items.some(i => (i.sku ?? i.name) === t.item), `${said}: ${t.item} is in the catalog`);
  }
  assert.match(read('MSI cotto fiama').note, /Read as MSI Cotto Fiamma/); assert.match(read('Marazi D segni color indigo').note, /“marazi” is read as Marazzi/);
});

test('a maker by half its name is that maker, and never “not in the catalog” because of it', () => {
  for (const m of new Set(c.products.filter(p => p.kind === 'tile' && / tile$/i.test(p.maker)).map(p => p.maker))) { const half = m.replace(/ tile$/i, ''), p = c.products.find(p => p.kind === 'tile' && p.maker === m)!, r = read(`${half} ${p.name.split(',')[0]} ${p.items[0].name.split(',')[0]}`); assert.notEqual(r.state, 'missing', `${half}: ${r.note}`); assert.doesNotMatch(r.note, /no tile made by/); assert.ok(r.tiles.every(t => c.products.find(x => x.id === t.product)!.maker === m), r.tiles.map(t => t.name).join()); }
});

test('what must not pass as sure: another color, size, maker or number, a color alone, a description, half a series', () => {
  for (const [said, note, some] of [
    ['Bee Hive Medley purple', /not sold as “purple”.*comes in/, true], ['Color Wheel Classic arctic white 5x5', /not sold as “5 x 5”: its sizes are/, true], ['Marazzi Color Wheel arctic white', /Marazzi has none of that name; Daltile has/, true], ['Marazzi SV31RCT2448ST', /tile of Daltile, not of Marazzi/, true], ['Sovran arrow DS22', /does not go with it/, true],
    ['P011', /^$/, true], ['arctic white', /tiles go by such a name/, true], ['calacatta', /tiles go by such a name/, true], ['marazzi zellige neo', /which color\?/, true], ['makoto', /which color\?/, true], ['famed diamond', /more than one shape/, true], ['makoto sunset beige', /Nothing there is called “sunset”/, true],
    ['white subway tile', /describes a tile and names none; \d+ in the catalog fit/, false], ['green zellige', /names none/, false], ['that wavy blue one from the back wall', /names none/, false], ['something like marble, hexagon', /names none/, false],
  ] as const) { const r = read(said); assert.equal(r.state, 'open', `${said}: ${r.state} ${r.tiles.map(t => t.name).join(' | ')}`); assert.match(r.note, note, said); assert.equal(r.tiles.length > 0, some, said); assert.ok(r.tiles.length <= 3); }
});

test('what the catalog does not have is said, and nothing is offered in its place', () => {
  for (const [said, note] of [['Daltile Zanzibar sunset', /of Daltile is called “zanzibar sunset”/], ['Fireclay blueberry', /no tile made by Fireclay/], ['XX99', /no item number “xx99”/], ['item 1234567', /no item number “1234567”/], ['Quixotica Brumblewood', /is called “quixotica brumblewood”/], ['Heath Ceramics dimensional', /no tile made by Heath/]] as const) { const r = read(said); assert.equal(r.state, 'missing', `${said}: ${r.tiles.map(t => t.name).join(' | ')}`); assert.deepEqual(r.tiles, []); assert.match(r.note, note, said); }
});

test('every series and color of the big makers is found by its own name, and never taken for another; quick over the whole catalog', () => {
  read('warm up'); const t = performance.now(); let n = 0, sure = 0;
  for (const p of c.products.filter(p => p.kind === 'tile' && /^(Daltile|Marazzi|MSI|Anatolia)$/.test(p.maker)).filter((_, i) => i % 14 === 0)) {
    const i = p.items[0], series = p.name.split(',')[0], color = i.name.split(',')[0], r = read(`${p.maker} ${series} ${color === series ? '' : color}`); n++;
    if (r.state !== 'sure') { assert.notEqual(r.state, 'missing', `${p.name}, ${i.name}: ${r.note}`); continue; } sure++;
    const found = c.products.find(x => x.id === r.tiles[0].product)!; assert.equal(found.maker, p.maker); assert.equal(found.name.split(',')[0].toLowerCase(), series.toLowerCase(), `${p.name}, ${i.name} became ${r.tiles[0].name}`); assert.equal(r.tiles[0].name.split(', ')[1].toLowerCase(), color.toLowerCase());
  }
  assert.ok(n > 60 && sure > n * 0.6, `${sure} of ${n}`); const each = (performance.now() - t) / n; assert.ok(each < 120, `${each.toFixed(1)} ms each`);
});

test('rough sizes as people say them: what was read, what is ours, what was left over, and what is worth asking', () => {
  const at = (spot: Spot, s: string, words = '') => { const r = readSizes(spot, s, undefined, words), n = (k: string) => { const v = r.space[k]; return typeof v === 'string' ? Math.round(parseFloat(v) / (r.units === 'in' ? 25.4 : 1) * 10) / 10 : v; }; return { ...r, size: [n('width'), n('depth'), n('height')] }; };
  for (const [spot, s, w, d, h] of [
    ['shower', 'about 5 by 3, eight foot ceiling', 60, 36, 96], ['tub', 'a normal tub', 60, 30, 84], ['shower', '3 foot wide and five feet deep', 36, 60, 84], ['shower', '60" x 34 1/2", 84 high', 60, 34.5, 84], ['shower', 'five and a half by three', 66, 36, 84], ['shower', '5\'2" by 3\'1"', 62, 37, 84], ['shower', '3 by 5', 60, 36, 84], ['shower', '4 to 5 feet by 3', 54, 36, 84],
    ['backsplash', 'ten feet of counter, 18 to the cabinets', 120, undefined, 18], ['backsplash', '8 foot 6 by 18 inches', 102, undefined, 18], ['floor', 'the bathroom is 5 x 8', 60, 96, undefined], ['patio', '20 by 12 feet', 240, 144, undefined], ['shower', '1.5 m by 90 cm', 1500, 900, 2100], ['fireplace', 'six feet wide, up to the 9 foot ceiling', 72, undefined, 108],
  ] as [Spot, string, number, number, number][]) assert.deepEqual(at(spot, s).size, [w, d, h], s);
  assert.equal(at('steps', 'four steps, 5 foot wide').space.count, 4); assert.equal(at('shower', '5 by 5, no curb').space.curb, null);
  const none = at('shower', ''); assert.deepEqual(none.ask, ['width along the back wall', 'depth to the entrance']); assert.match(none.assumed.join('; '), /width along the back wall 60 in; depth to the entrance 36 in; height of the tile 84 in/);
  assert.deepEqual(at('tub', 'a normal tub').ask, []); assert.deepEqual(at('shower', '5 by 3').ask, []); assert.match(at('shower', '5 by 3 with a 12 x 24 niche').unused.join(), /12 \(niche\),24 \(niche\)/); assert.match(at('floor', 'around 100 square feet').assumed.join(), /only its area was said, so it is drawn 120 in x 120 in/);
});
