// Reading a maker's site: politely, only what stands there, and the same again from the same pages. The pages are saved ones, cut down to their facts, so nothing here needs the internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { asMaterial, findProducts, joinCatalog } from '../src/core/products.ts';
import { daltileCatalog, middleColor, productPages, readPage, sizeOf, type Kept } from '../server/readers/daltile.ts';
import { allowed, politePages, readRobots, readSitemap, Refused, Unreachable, type Get } from '../server/readers/polite.ts';
import { catalogText } from '../server/readers/write.ts';

const saved = (name: string, url: string) => readPage(`https://www.daltile.com/products/${url}`, readFileSync(new URL(`fixtures/daltile/${name}.html`, import.meta.url), 'utf8'))!;
const PAGES: [string, string][] = [['size-page', 'wall/artcrafted/aloe-rectangle-3x12-handcrafted-glossy'], ['sheet-page', 'wall/artcrafted/drift-straight-joint-1x6-glossy'], ['color-page', 'wall/color-wheel-classic/matte-black'], ['floor-page', 'wall/rigid-clay/brick'], ['empty-page', 'wall/aesthetic/arrow']];
const all = (): Kept[] => PAGES.map(([name, url]) => ({ page: saved(name, url), read: '2026-12-24', color: name === 'size-page' ? '#93a78c' : null }));

test('a size page gives one tile with its number, measured size and where it may go', () => {
  const p = saved(...PAGES[0]), [r] = p.rows;
  assert.deepEqual([p.series, p.rows.length, r.sku, r.code, r.color, r.nominal, r.actual, r.thickness, r.finish, r.shape, r.sheet], ['Artcrafted', 1, 'AC25RCT312HDCGL', 'AC25', 'Aloe', '3X12', '3.01 X 12.09', '5/16', 'Glossy', 'Rectangle', false]);
  assert.deepEqual([p.uses, p.joint, p.absorption, p.trims], [['walls'], '1/8"', '< 20.0', [{ name: 'Jolly', size: '1/2X12', shape: 'S1/212J' }]]);
  assert.match(p.picture, /DAL_AC25_3x12_Aloe_Silo_01\?wid=16&hei=16&fmt=png$/);
});

test('a color page gives every size, and textures with the same code and size stay apart', () => {
  const p = saved(...PAGES[2]); assert.deepEqual(p.rows.map(r => [r.code, r.nominal, r.shape, r.sku]), [['K711', '3X6', 'Rectangle', ''], ['K711', '4X4', 'Square', ''], ['K711', '6X6', 'Square', '']]);
  assert.deepEqual([p.series, p.rows[0].color, p.uses, p.trims.length], ['Color Wheel Classic', 'Matte Black', ['walls', 'counters', 'pools'], 57]);
  const clay = saved(...PAGES[3]); assert.deepEqual(clay.rows.map(r => [r.design, r.pattern, r.sheet]), [['Plateau', '', false], ['Stream', '', false], ['Ridge', '', false], ['Layer', '', false], ['', 'Off Set', true]]);
  assert.deepEqual(clay.uses, ['dry', 'level', 'shower', 'walls', 'counters', 'pools']);
  assert.equal(saved(...PAGES[4]).rows.length, 0); // listed, but no size of it any more
  assert.equal(readPage('https://www.daltile.com/products/wall/a/b', '<main><h1>We have moved</h1></main>'), null);
});

test('the pages become catalog entries that show where everything was read, the same every time', () => {
  const { file, series, left } = daltileCatalog(all(), { read: '2026-12-24' }), get = (id: string) => file.products.find(p => p.id === id)!;
  assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []); assert.equal(catalogText(daltileCatalog(all().reverse(), { read: '2026-12-24' }).file), catalogText(file));
  assert.deepEqual(series.map(s => [s.name, s.items]), [['Artcrafted', 2], ['Color Wheel Classic', 3], ['Rigid Clay', 5]]); assert.deepEqual(left, ['Aesthetic, arrow: the site lists no size of it']);
  // A wall tile: for wet walls because Daltile says so of ceramic, not for floors because its table does not tick them, and nothing said about outdoors.
  const wall = get('daltile-artcrafted-handcrafted-glossy'); assert.deepEqual([wall.body, wall.wet, wall.floors, wall.exterior, wall.dcof, wall.face], ['ceramic', 'yes', 'no', 'unknown', null, 'gloss']);
  assert.deepEqual([wall.items[0].sku, wall.items[0].size, wall.items[0].thickness, wall.items[0].color], ['AC25RCT312HDCGL', ['12.09 in', '3.01 in'], '5/16 in', '#93a78c']); assert.match(wall.proof.find(x => x.for.includes('wet'))!.says, /ceramic and porcelain for the shower wall/);
  // A mosaic is sold by the sheet: 11.50 x 9.75 in is 0.78 sq ft.
  const sheet = file.products.find(p => p.kind === 'mosaic' && p.name.startsWith('Artcrafted'))!; assert.deepEqual([sheet.shape, sheet.items[0].size, sheet.items[0].pack.kind, sheet.items[0].pack.area], ['rectangle', ['6 in', '1 in'], 'sheet', '0.78 sqft']);
  // Four textures, one code and size: four products, none of them lost.
  assert.deepEqual(file.products.filter(p => p.name.startsWith('Rigid Clay') && p.kind === 'tile').map(p => p.items[0].sku), ['RC13 12 x 24 Plateau', 'RC13 12 x 24 Stream', 'RC13 12 x 24 Ridge', 'RC13 12 x 24 Layer']);
  assert.ok(file.products.filter(p => p.name.startsWith('Rigid Clay') && p.kind === 'tile').every(p => p.showerFloor === 'yes' && p.exterior === 'no'));
  // What another file knows more about is not listed twice.
  assert.equal(daltileCatalog(all(), { read: '2026-12-24' }, (code, size) => code === 'K711' && size === '3X6').file.products.find(p => p.name.startsWith('Color Wheel Classic'))!.items.length, 2);
  // And it goes into a job like any other tile.
  const c = joinCatalog([file]), [found] = findProducts(c, { text: 'daltile aloe 3 x 12' }); assert.equal(asMaterial(c, found.product, found.items[0], 'x').sku, 'AC25RCT312HDCGL');
});

test('natural stone is known by its usage chart, and what does not say what it is made of is left out by name', () => {
  const url = 'mosaic/pebble-oasis/harbor', p = saved('stone-page', url); assert.deepEqual([p.series, p.stone, p.uses, p.rows.map(r => r.code)], ['Pebble Oasis', true, null, ['PB21', 'PB25', 'PB29', 'PB45']]); assert.equal(saved(...PAGES[2]).stone, false);
  const made = (page: typeof p) => daltileCatalog([{ page, read: '2026-12-24', color: null }], { read: '2026-12-24' }), { file, left } = made(p); assert.deepEqual(left, []); assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []);
  // Its chart does not speak of showers, so neither does the catalog.
  assert.ok(file.products.length === 4 && file.products.every(x => x.body === 'stone' && x.wet === 'unknown' && x.floors === 'unknown'));
  const bare = made({ ...p, stone: false }); assert.equal(bare.file.products.length, 0); assert.match(bare.left[0], /^Pebble Oasis PB21 .*does not say what it is made of$/);
});

test('finishes and patterns with one code and size stay apart, and glass is not taken for porcelain', () => {
  const rows = (list: string[][]) => list.flatMap(([name, size, finish]) => [name, 'Color Code', ':', 'FM14', 'Thickness', ':', '5/16', 'Nominal Size', ':', size, 'Finish', ':', finish, 'Order Sample']);
  const page = (series: string, text: string, list: string[][], floor: boolean, takesUp = '0.5') => readPage(`https://www.daltile.com/products/wall/${series.toLowerCase()}/fortune`, `<main><a title="${series}" href="https://www.daltile.com/products/x"></a>${['Daltile', '>', series, '>', 'Fortune', '>', 'Wall', 'Fortune', series, text, 'Additional Colors', ...rows(list), 'Application', 'Target Dcof Wet', 'Suitable', 'Dry &amp; Level - Interior Floor', 'N/A', ...floor ? ['✔'] : [], 'Walls/Backsplashes', 'N/A', '✔', 'Pool Linings', 'N/A', 'ASTM C373', `&lt; ${takesUp}`, 'You May Also Like', 'Glass tile'].map(x => `<i>${x}</i>`).join('')}</main>`)!;
  const made = (...pages: ReturnType<typeof page>[]) => daltileCatalog(pages.map(page => ({ page, read: '2026-12-24', color: null })), { read: '2026-12-24' }), skus = (f: ReturnType<typeof made>) => f.file.products.flatMap(p => p.items.map(i => `${i.sku}: ${p.body}`)).sort();
  const famed = made(page('Famed', 'For floors.', [['Fortune Rectangle', '12X24', 'Polished'], ['Fortune Rectangle', '12X24, 6X24', 'Matte'], ['Fortune Brick Joint', '1X3', 'Matte'], ['Fortune Herringbone', '1X3', 'Matte']], true));
  assert.deepEqual(skus(famed), ['FM14 1 x 3 Brick Joint: porcelain', 'FM14 1 x 3 Herringbone: porcelain', 'FM14 12 x 24 Matte: porcelain', 'FM14 12 x 24 Polished: porcelain', 'FM14 6 x 24: porcelain']); assert.deepEqual(famed.left, []); assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(famed.file)))), []);
  const list = [['Fortune Rectangle', '3X6', 'Glossy']], bare = page('Wave', 'A color for every wall.', list, false);
  assert.deepEqual(skus(made(page('Wave', 'A glass mosaic.', list, false))), ['FM14 3 x 6: glass']); assert.deepEqual(skus(made(page('Wave', 'A porcelain tile.', list, false))), ['FM14 3 x 6: porcelain']);
  assert.match(made(bare).left[0], /does not say what it is made of/); // Nor for floors: it could be either.
  // One figure for the page is that of its mosaic; its own text tells what the tile beside it is.
  assert.deepEqual(skus(made(page('Folio', 'A porcelain tile.', [['Fortune Rectangle', '12X24', 'Matte'], ['Fortune Straight Joint', '2X2', 'Matte']], true, '3.0'))), ['FM14 12 x 24: porcelain', 'FM14 2 x 2: ceramic']);
  const [empty] = readPage('https://www.daltile.com/products/wood-look/a/b', '<main><i>Daltile</i><i>></i><i>A</i><i>></i><i>B</i><i>A</i><i>B</i><i>B Rectangle</i><i>Color Code</i><i>:</i><i>AD35</i><i>Nominal Size</i><i>:</i><i>6X48</i><i>Finish</i><i>:</i><i>Shade Variation</i><i>:</i><i>V3</i></main>')!.rows; assert.equal(empty.finish, '');
  assert.deepEqual(['Plank', 'Hexagon', 'Linear Hexagon', 'Chevron'].map(kind => made(page('Woods', 'A porcelain tile.', [[`Fortune ${kind}`, '8X48', 'Matte']], true)).file.products[0].shape), ['rectangle', 'hexagon', 'other', 'other']);
  // A paver for outdoors: 2 cm thick, and a plain square or rectangle to lay.
  const slab = saved(...PAGES[0]); Object.assign(slab.rows[0], { shape: 'Xterior Paver', thickness: '2CM', nominal: '24X24', actual: '23.40 X 23.40' }); const [paver] = made(slab).file.products; assert.deepEqual([paver.shape, paver.items[0].thickness, paver.items[0].size], ['rectangle', '2 cm', ['23.40 in', '23.40 in']]);
  const same = { ...page('Wave', 'A glass mosaic.', [['Fortune Rectangle', '1X1', 'Glass']], false), url: 'https://www.daltile.com/products/mosaic/wave/other' }; assert.deepEqual(skus(made(bare, same)), ['FM14 1 x 1: glass', 'FM14 3 x 6: glass']);
});

test('sizes are read as Daltile prints them', () => {
  assert.deepEqual(sizeOf('12X24'), ['24 in', '12 in']); assert.deepEqual(sizeOf('1-1/2X1-1/2'), ['1 1/2 in', '1 1/2 in']); assert.deepEqual(sizeOf('1/2X12'), ['12 in', '1/2 in']); assert.deepEqual(sizeOf('2.5'), ['2.5 in', '2.5 in']);
  assert.equal(sizeOf('Penny Rounds'), null); assert.equal(sizeOf('Random Linear'), null);
});

test('a color is the middle one of its picture, without the white around it', () => {
  const chunk = (kind: string, data: Buffer) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length); out.write(kind, 4, 'latin1'); data.copy(out, 8); out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length); return out; };
  const png = (rows: number[][][]) => { const head = Buffer.alloc(13); head.writeUInt32BE(rows[0].length, 0); head.writeUInt32BE(rows.length, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(rows.flatMap(r => [0, ...r.flat()])))), chunk('IEND', Buffer.alloc(0))]); };
  const w = [255, 255, 255], a = [100, 110, 120], b = [102, 112, 122], c = [104, 114, 124];
  assert.equal(middleColor(png([[w, w, w], [a, b, c], [w, w, w]])), '#66707a'); assert.equal(middleColor(png([[w, w], [w, w]])), '#ffffff'); assert.equal(middleColor(Buffer.from('not a picture')), null);
});

test('robots.txt is kept, also its wildcards and its pause', () => {
  const r = readRobots('User-agent: Bad\nDisallow: /\n\nUser-agent: *\nAllow: /\nDisallow: /search*\nDisallow: /*?q=\nCrawl-delay: 10\nSitemap: https://a.test/s.xml');
  assert.equal(r.delay, 10); assert.ok(allowed(r, 'https://a.test/products/x')); assert.ok(!allowed(r, 'https://a.test/search?x=1')); assert.ok(!allowed(r, 'https://a.test/list?q=a'));
  assert.ok(allowed(readRobots(''), 'https://a.test/x')); assert.ok(!allowed(readRobots('User-agent: *\nDisallow: /'), 'https://a.test/x'));
});

test('a site is asked slowly, once for what has not changed, and never again after it refuses', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'tile-read-')), asked: string[] = [], waits: number[] = [];
  let answer: (url: string) => number = () => 200;
  const get: Get = async url => { asked.push(url); const status = url.endsWith('/robots.txt') ? 200 : answer(url); return { status, body: Buffer.from(url.endsWith('/robots.txt') ? 'User-agent: *\nDisallow: /private' : `page ${url}`) }; }, open = () => politePages({ folder, get, pause: 1000, today: '2026-12-24', sleep: async ms => { waits.push(ms); } });
  try {
    const one = open(); assert.equal((await one.page('https://a.test/1', '2026-01-01'))!.text, 'page https://a.test/1'); await one.page('https://a.test/2', '2026-01-01'); one.save();
    assert.deepEqual(asked, ['https://a.test/robots.txt', 'https://a.test/1', 'https://a.test/2']); assert.ok(waits.length === 2 && waits.every(ms => ms > 900));
    // The next reading asks only for what the sitemap says is new.
    asked.length = 0; const two = open(); await two.page('https://a.test/1', '2026-01-01'); assert.deepEqual(asked, []); await two.page('https://a.test/2', '2026-05-05'); assert.deepEqual(asked, ['https://a.test/robots.txt', 'https://a.test/2']);
    await assert.rejects(two.page('https://a.test/private/x'), Refused);
    // A page that is gone is remembered; a site that is down is tried three times and what was read before stays.
    answer = () => 404; assert.equal(await two.page('https://a.test/3', '2026-01-01'), null);
    answer = () => 503; asked.length = 0; await assert.rejects(two.page('https://a.test/1', '2026-06-06'), Unreachable); assert.equal(asked.length, 3); assert.equal(two.kept('https://a.test/1')!.text, 'page https://a.test/1');
    // A refusal ends it for this site, and nothing more is sent.
    answer = () => 403; asked.length = 0; await assert.rejects(two.page('https://a.test/4'), Refused); await assert.rejects(two.page('https://a.test/5'), Refused); assert.equal(asked.length, 1);
    assert.ok(readdirSync(folder).includes('index.json'));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('the sitemap gives the product pages, series after series', () => {
  const loc = (u: string, d: string) => `<url>\n<loc>https://www.daltile.com${u}</loc>\n<lastmod>${d}</lastmod></url>`, map = readSitemap(`<urlset>${loc('/about', '2026-01-01')}${loc('/products/mosaic/keystones/a', '2026-02-02')}${loc('/products/wall/zeta/b', '2026-03-03')}${loc('/products/wall/amity/taupe', '2026-04-04')}${loc('/products/wall/amity', '2026-04-04')}${loc('/products/slab/x/y', '2026-04-04')}</urlset>`);
  assert.equal(map.length, 6); assert.deepEqual(productPages(map).map(x => [x.url.slice(33), x.changed]), [['wall/amity/taupe', '2026-04-04'], ['wall/zeta/b', '2026-03-03'], ['mosaic/keystones/a', '2026-02-02']]);
});
