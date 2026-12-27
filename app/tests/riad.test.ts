import { sheetParts } from '../src/core/sheeted.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { faults, readCatalog, type CatalogFile } from '../src/core/catalog.ts';
import { lookFromWords, photographed } from '../src/core/looks.ts';
import { lab } from '../src/core/wear.ts';
import { asMaterial, findProducts, joinCatalog, materialType } from '../src/core/products.ts';
import { MAKERS } from '../server/readers/makers.ts';
import { listedPages, politePages, Refused, type Get } from '../server/readers/polite.ts';
import { readRiad, riadCatalog, riadPages } from '../server/readers/riad.ts';
import { catalogText } from '../server/readers/write.ts';

// Pages of Riad Tile cut down to their facts, with a made-up price to show that none is taken.
const AT = 'https://riadtile.com/products/', html = new Map(readFileSync(new URL('./fixtures/riad/pages.html', import.meta.url), 'utf8').split(/<!-- /).slice(1).map(s => [s.slice(0, s.indexOf(' ')), s] as const));
const page = (slug: string) => readRiad(AT + slug, html.get(slug)!)!, all = [...html.keys()].map(s => ({ page: page(s), read: '2026-12-27' })), left: string[] = [], file = riadCatalog(all, left), c = joinCatalog([file]);
const of = (sku: string) => { for (const p of file.products) for (const i of p.items) if (i.sku === sku) return { p, i }; throw new Error(`no ${sku}`); }, mm = (n: number) => +(n * 25.4).toFixed(4);

test('a page gives its number, brand, measures and uses, and no price or description', () => {
  assert.deepEqual(page('snow-white-4x4-zellige-tile-glazed'), { url: `${AT}snow-white-4x4-zellige-tile-glazed`, title: 'Snow White 4x4 Zellige Tile | Glazed', sku: 'RD-ZLG-SNW44', brand: 'New Wave - Zellige', specs: ['Sq. Ft. Per Box: 10.76', 'Pieces Per Box: 100', 'Length: 4"', 'Width: 4"', 'Thickness: 1/2" - 5/8"'],
    uses: ['Interior Walls', 'Interior Floors', 'Sink Backsplash', 'Shower', 'Steam Shower', 'Fountain', 'Pool', 'Light Traffic', 'Heavy Residential Traffic', 'Exterior Walls', 'Fireplaces', 'Stove Backsplash', 'Radiant Heating Compatible', 'UV Resistant'] });
  assert.equal(readRiad(AT + 'x', '<h1>Something else</h1>'), null); assert.doesNotMatch(JSON.stringify(all) + catalogText(file), /\$|1\.00|not taken|price/i);
});

test('the file holds together, and is the same whatever the order of its pages', () => {
  assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []); assert.equal(catalogText(riadCatalog(all.toReversed())), catalogText(file));
  for (const p of file.products) { assert.equal(p.maker, 'Riad Tile'); for (const i of p.items) if (p.kind !== 'tile-trim') assert.ok(materialType(p, i), p.name); }
});

test('zellige: colors of one size are one product, the thickest of its range counts, and only listed places are stated', () => {
  const { p, i } = of('RD-ZLG-SNW44'); assert.deepEqual(p.items.map(x => x.name), ['Blush, 4 x 4', 'Glazed Clay, 4 x 4', 'Snow White, 4 x 4']);
  assert.deepEqual([p.id, p.body, p.shape, p.face, p.wet, p.floors, p.exterior, p.showerFloor], ['riad-new-wave-glazed-zellige', 'ceramic', 'rectangle', 'gloss', 'yes', 'yes', 'unknown', undefined]); // outdoors for walls only, and "shower" is not its floor
  assert.deepEqual([i.size, i.thickness, i.pack.pieces, i.pack.area], [['4 in', '4 in'], '5/8 in', 100, '10.76 sqft']);
  assert.equal(p.facts.find(f => f.label === 'Brand on its page')!.value, 'New Wave'); assert.match(p.facts.find(f => f.label === 'Thickness')!.value, /^1\/2 in to 5\/8 in/);
  assert.doesNotMatch(catalogText(file), /steam/i, 'steam belongs to core/steam.ts');
  const look = lookFromWords(p, i)!; assert.equal(look.kind, 'handmade'); assert.ok(look.told && look.variation > 10); assert.deepEqual(of('RD-ZLG-SNW26-THIN').i.size, ['6 in', '2 in']); assert.match(of('RD-ZLG-SNW26-THIN').p.name, /bejmat/); assert.equal(of('RD-ZLG-SNW22').p.kind, 'mosaic');
});

test('hexagons by their width from flat to flat, stars with their crosses, and what a page contradicts', () => {
  const m = (sku: string) => { const { p, i } = of(sku); return asMaterial(c, p, i, 'x')!; };
  for (const [sku, across] of [['RD-ZLG-SNWHX', 4], ['RD-CBC-HEX2', 2], ['RD-TCOTTA-HEX8', 8], ['RD-SLT-BLK-HEX10', 10], ['RD-CER-TRI-200', 8]] as const) { const x = m(sku); assert.equal(x.shape, 'hexagon', sku); assert.deepEqual(x.size, [mm(across), mm(across)], sku); }
  assert.match(of('RD-CER-TRI-200').p.about, /A hexagon by its measures/); assert.match(of('RD-TCOTTA-HEX8').p.facts.map(f => `${f.label}: ${f.value}`).join(), /Length and width on its page: 8 x 6 in/);
  const star = m('RD-TCOTTA-STRCRS'); assert.deepEqual([star.shape, star.laidAs?.pattern, star.size[0]], ['star', 'star-cross', mm(8)]);
  const odd = of('RD-TCOTTA-28'); assert.deepEqual([odd.i.pack.pieces, odd.i.pack.area], [null, null]); assert.match(odd.p.facts.map(f => f.value).join(), /7\.20 sq ft and 17 pieces, which do not go with its size/);
});

test('decorated tile is drawn with a pattern of ours, in the colors its name says', () => {
  for (const [sku, first] of [['RD-CER-CST-100', '#f3f2ee'], ['RD-ARTC-CRST-BLE', '#f1ede4']] as const) { const { p, i } = of(sku), l = lookFromWords(p, i)!; assert.ok(l.standIn && l.motif, sku); assert.equal(l.motif.colors[0], first); assert.match(p.about, /maker’s own/); }
  const [a, b] = ['RD-CER-CST-100', 'RD-ARTC-CRST-BLE'].map(s => { const { p, i } = of(s); return lookFromWords(p, i)!.motif!.kind; }); assert.equal(a, b, 'one pattern in two colors');
  assert.equal(of('RD-ARTC-TLM-GRN').p.face, 'textured'); assert.equal(lookFromWords(of('RD-SLT-BLK-HEX10').p, of('RD-SLT-BLK-HEX10').i)!.kind, 'slate'); assert.equal(lookFromWords(of('RD-TRZ-G8-12').p, of('RD-TRZ-G8-12').i)!.kind, 'terrazzo');
});

test('what cannot be drawn or is no tile is left out, with the reason', () => {
  const why = left.join('\n'); assert.equal(left.length, 3); assert.match(why, /Sun Breeze Block: a hollow block/); assert.match(why, /3x3 Checkerboard Mosaic.*: a sheet of two stones/); assert.match(why, /Triangle Mosaic.*its exact outline open/);
  assert.deepEqual([of('RD-CBC-PNCL34').p.kind, of('RD-CBC-PNCL34').i.size, of('RD-CBC-PNCL34').i.pack.pieces], ['tile-trim', ['12 in', '3/4 in'], 6]);
});

test('its products are found by maker, color and pattern in the catalog of the app', () => {
  const app = joinCatalog([JSON.parse(readFileSync(new URL('../src/catalog/riad.json', import.meta.url), 'utf8')) as CatalogFile]), names = (text: string) => findProducts(app, { text, shelf: 'tile' }).map(x => x.product.name);
  assert.match(names('riad zellige snow white 4 x 4')[0], /zellige/); assert.match(names('riad star and cross terracotta')[0], /star and cross/); assert.ok(names('crest blue').some(n => /^Crest Blue/.test(n)));
});

test('its site is asked slowly, waits when told to, and gives a list of lists', async () => {
  const maker = MAKERS.find(m => m.id === 'riad')!, slept: number[] = [], index = '<sitemapindex><sitemap><loc>https://riadtile.com/sitemap_products_1.xml?from=1&amp;to=2</loc></sitemap><sitemap><loc>https://riadtile.com/sitemap_blogs_1.xml</loc></sitemap></sitemapindex>'; let busy = 1;
  const get: Get = async url => { const answer = (status: number, text = '') => ({ status, body: Buffer.from(text) }); if (url.endsWith('robots.txt')) return answer(200, 'User-agent: *\nAllow: /products/'); if (url.endsWith('sitemap.xml')) return answer(200, index); if (busy-- > 0) return { ...answer(429), wait: 900 }; return answer(200, `<urlset><url><loc>${AT}a</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://riadtile.com/</loc></url></urlset>`); };
  const site = politePages({ folder: '', get, pause: maker.slow!.pause, patient: true, sleep: async ms => { slept.push(ms); } }), text = async (url: string) => Buffer.from((await site.bytes(url))!).toString('utf8');
  assert.deepEqual(riadPages((await listedPages(text, maker.sitemap, maker.lists))!), [{ url: `${AT}a`, changed: '2026-12-01' }]); assert.ok(slept.includes(900_000)); assert.ok(slept.filter(ms => ms > 11_000 && ms <= 12_000).length >= 2);
  busy = 9; await assert.rejects(text(`${AT}b`), Refused); busy = 1; await assert.rejects(politePages({ folder: '', get, pause: 0, sleep: async () => {} }).bytes(`${AT}b`), Refused, 'any other site is left alone at the first refusal');
});

test('bundles of loose octagons with their dots, and one name for one finish', () => {
  const made = (title: string, sku: string, brand: string, specs: string[], uses = ['Interior Walls', 'Interior Floors']) => ({ page: { url: AT + sku.toLowerCase(), title, sku, brand, specs, uses }, read: '2026-12-27' }), out: string[] = [];
  const f = riadCatalog([
    made('Black & White 4x4 Octagon & Dot Terracotta & Marble Tile', 'A-OCT', 'Earthsmith - Terracotta', ['Sq. Ft. Per Bundle: 8', 'Pieces Per Bundle: 136', 'Length/Width Octagon: 3.75/3.75', 'Length/Width Marble:', 'Thickness: 3/8"']),
    made('Azru Grey 12x12 Octagon & Dot Moroccan Limestone Tile | Tumbled & Honed', 'B-OCT', 'TS Stone - Moroccan Stone', ['Sq. Ft. Per Bundle: 16', 'Pieces Per Bundle: 34', 'Length: 12"', 'Width: 12"', 'Thickness: 1/2"', 'Finish: Tumbled & Honed']),
    made('Snow White & Black 1x1 Checkerboard Mosaic Zellige Tile | Glazed', 'C-CKBR', 'New Wave - Zellige', ['Sq. Ft. Per Box: 3.87', 'Sheets Per Box: 9', 'Length: 1"', 'Width: 1"', 'Thickness: 1/2" - 5/8"']),
    made('Moss 2x8 Flat Ceramic Tile | Gloss', 'D-28', 'Ft Mosaics - Ceramic', ['Sq. Ft. Per Box: 11.10', 'Pieces Per Box: 100', 'Length: 8"', 'Width: 2"', 'Thickness: 3/8"', 'Finish: Glossy'], ['Interior Walls']),
    made('Moss 4x4 Flat Ceramic Tile | Gloss', 'D-44', 'Ft Mosaics - Ceramic', ['Sq. Ft. Per Box: 10.04', 'Pieces Per Box: 80', 'Length: 4"', 'Width: 4"', 'Thickness: 3/8"', 'Finish: Gloss'], ['Interior Walls']),
    made('Moss 4x4 Flat Ceramic Tile | Matte', 'E-44', 'Ft Mosaics - Ceramic', ['Sq. Ft. Per Box: 10.04', 'Pieces Per Box: 80', 'Length: 4"', 'Width: 4"', 'Thickness: 3/8"', 'Finish: Matte'], ['Interior Walls']),
    made('Bone 4x4 Flat Ceramic Tile | Matte', 'F-44', 'Ft Mosaics - Ceramic', ['Sq. Ft. Per Box: 10.04', 'Pieces Per Box: 80', 'Length: 4"', 'Width: 4"', 'Thickness: 3/8"', 'Finish: Matte']),
  ], out), all = joinCatalog([f]), get = (sku: string) => { const p = f.products.find(p => p.items.some(i => i.sku === sku))!; return { p, i: p.items.find(i => i.sku === sku)! }; };
  assert.deepEqual(faults(readCatalog(f)), []); assert.match(out.join(), /^Snow White & Black 1x1 .*two colors in a checkerboard/);
  const { p, i } = get('A-OCT'); assert.deepEqual([p.name, p.body, i.name, i.size, i.pack.area, i.pack.pieces], ['Terracotta, octagon and dot, 3.75 in', 'ceramic', 'Black Terracotta/White, 3.75 in', ['3.75 in', '3.75 in'], '8 sqft', null]);
  assert.match(p.about, /in one bundle/); assert.doesNotMatch(p.about, /sheet/); assert.deepEqual(['Size in its name', 'Pieces in a bundle', 'Dots'].map(l => p.facts.find(x => x.label === l)?.value), ['4 x 4 in', '136, both shapes together', 'marble']); assert.equal(asMaterial(all, p, i, 'x')!.laidAs?.pattern, 'octagon-dot');
  assert.match(sheetParts([], asMaterial(all, p, i, 'x')!)!.sheet.name, /, octagons and dots$/, 'loose in a bundle: no whole sheet');
  assert.equal(get('B-OCT').i.pack.area, '16 sqft'); assert.equal(get('D-28').p, get('D-44').p, 'glossy and gloss are one finish'); assert.deepEqual([get('E-44').p.name, get('F-44').p.name], ['Flat Ceramic, matte, for walls', 'Flat Ceramic, matte, for floors and walls']);
});

test('its average colors go with their names, and pictures that contradict them were not taken', () => {
  const at = (key: string) => lab(photographed(`riad tile/${key}`)!.color);
  for (const k of ['flat ceramic/evergreen', 'flat ceramic/green river', 'new wave/agave', 'solid cement/green']) assert.ok(at(k)[1] < -2, `${k} is green`);
  for (const k of ['flat ceramic/aegean blue', 'flat ceramic/blue sky', 'solid cement/blue']) assert.ok(at(k)[2] < -4, `${k} is blue`);
  for (const k of ['casablanca carrara/casablanca carrara', 'italian statuary/italian statuary', 'solid cement/white']) assert.ok(at(k)[0] > 85, `${k} is light`);
  // Glossy zellige, whose plain averages were nearly gray from gleam and joints: read as the glaze's own tone.
  for (const [k, c, sign] of [['emerald green', 1, -1], ['agadir blue', 2, -1], ['blue', 2, -1], ['midnight blue', 2, -1], ['merlot', 1, 1], ['honey', 2, 1], ['coral', 1, 1]] as const) assert.ok(at(`new wave/${k}`)[c] * sign > 7, `${k} has its hue: ${at(`new wave/${k}`)}`);
  for (const k of ['emerald green', 'black', 'merlot', 'midnight blue']) assert.ok(at(`new wave/${k}`)[0] < 25, `${k} is deep`);
  assert.ok(at('flat ceramic/deep black')[0] < 30); assert.ok(at('rosso alicante/rosso alicante')[1] > 15, 'a red marble, without the ground it lies on');
  for (const k of ['venezia terrazzo/nightfall', 'venezia terrazzo/snow cap', 'nero marquina/nero marquina', 'terracotta/terracotta', 'formed ceramic/deep black', 'solid cement/merlot', 'crest blue/crest', 'superstar black/superstar']) assert.equal(photographed(`riad tile/${k}`), null, k);
});
