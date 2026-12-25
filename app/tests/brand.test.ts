// Price lists the user brings: what is read of common layouts, compared with the lists by hand, and what comes of them in a job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { amountIn, freeId, guessLayout, guessUsual, keep, priceMoves, putList, readBrands, readList, sizesIn, writeBrands, type Kept, type Table, type Told, type Usual } from '../src/core/brand.ts';
import { faults } from '../src/core/catalog.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { findProducts, listPrices, takePrices, useProduct, withLists, type Catalog } from '../src/core/products.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { readJob } from '../src/core/job.ts';
import { newJob } from '../src/core/starter.ts';
import { withoutLists } from '../server/catalog.ts';
import { csvRows, pageTables, readTables, twoPrices, Unreadable, xlsxTables } from '../server/readers/table.ts';

const real = withoutLists(), at = (name: string) => readFileSync(new URL(`fixtures/lists/${name}`, import.meta.url));
const told = (maker: string, more: Partial<Told> = {}): Told => ({ id: maker.toLowerCase(), maker, file: `${maker}.csv`, dated: '', read: '2026-12-24', ...more });
const readAll = (t: Table, who: Told, patch: Partial<Usual> = {}, c: Catalog = real) => { const l = guessLayout(t), u = { ...guessUsual(t, l), ...patch }; return { l, u, r: readList(t, l, u, who, c) }; };
const table = (csv: string): Table => ({ name: '', rows: csvRows(csv) });

test('sizes and amounts are read the way lists print them', () => {
  const one = (s: string) => { const [x] = sizesIn(s, 'in'); return x && [x.long, x.wide, x.third, x.called]; };
  assert.deepEqual(one('12X24'), ['24 in', '12 in', null, '12 x 24']); assert.deepEqual(one('3" x 6"'), ['6 in', '3 in', null, '3 x 6']); assert.deepEqual(one('2-1/2 x 8 in'), ['8 in', '2 1/2 in', null, '2 1/2 x 8']);
  assert.deepEqual(one('60 x 120 cm'), ['120 cm', '60 cm', null, '60 x 120 cm']); assert.deepEqual(one('300x600x9 mm'), ['600 mm', '300 mm', '9 mm', '300 x 600 mm']); assert.deepEqual(one('2" Hex'), ['2 in', '2 in', null, '2 in']); assert.equal(one('Series 4000'), undefined);
  assert.deepEqual(['$4.29', '$1,012.50', '4.29 / SF', '.95', 'call', '', '12x24', '-'].map(amountIn), [4.29, 1012.5, 4.29, 0.95, null, null, null, null]);
});

test('a price list in PDF: pages, series, two price columns, and trim without a price', async () => {
  const [t, ...more] = await readTables('ridgeline.pdf', at('ridgeline.pdf')); assert.equal(more.length, 0);
  const { l, u, r } = readAll(t, told('Ridgeline', { file: 'ridgeline.pdf' }));
  assert.deepEqual(l.columns, ['sku', 'color', 'size', 'finish', 'pieces', 'area', '', 'price']); assert.equal(l.heads[7], 'Your Price $/SF'); assert.equal(u.per, 'sqft'); assert.equal(u.unit, 'in');
  assert.equal(r.rows.length, 17); assert.ok(r.rows.every(x => x.state === 'new')); assert.deepEqual(r.file!.products.map(p => [p.name, p.kind, p.body, p.shape, p.face, p.items.length]), [
    ['Blanco Ridge, matte', 'tile', 'porcelain', 'rectangle', 'matte', 6], ['Blanco Ridge, matte, bullnose or trim tile', 'tile-trim', 'porcelain', 'rectangle', 'matte', 3], ['Harbor Lane, glossy', 'tile', 'ceramic', 'rectangle', 'gloss', 6], ['Penny Lane, matte, mosaic', 'mosaic', 'porcelain', 'hexagon', 'matte', 2]]);
  const [item] = r.file!.products[0].items; assert.deepEqual([item.sku, item.name, item.size, item.pack.pieces, item.pack.area], ['RT-1007', 'Ivory Dune, 12 x 24', ['24 in', '12 in'], 8, '15.5 sqft']);
  assert.deepEqual(r.rows[0].price, { amount: 3.59, per: 'sqft' }); assert.match(r.rows.find(x => x.kind === 'tile-trim')!.why, /“call” is not a price/); assert.ok(r.file!.products.every(p => p.wet === 'unknown' && p.floors === 'unknown'), 'what the list does not say stays unknown');
  assert.deepEqual(faults(r.file!), []); assert.match(r.file!.products[2].proof[0].source, /own-ridgeline/); assert.match(r.file!.products[2].proof[0].page, /^page 2, line/);
  await assert.rejects(readTables('scan.pdf', at('scanned.pdf')), (e: Error) => e instanceof Unreadable && /only pictures/.test(e.message)); await assert.rejects(readTables('x.pdf', strToU8('not a pdf')), Unreadable); await assert.rejects(readTables('old.xls', strToU8('x')), /save it as \.xlsx/);
});

/** Words of a page with their places, as a PDF gives them. */
const page = (...lines: [number, string][][]) => lines.flatMap((l, n) => l.map(([x, s]) => ({ x, to: x + s.length * 4, y: 700 - n * 12, h: 8, s })));
test('a distributor’s PDF: many brands, two prices that nearly touch, sizes in two parts, chapters that say what it is made of', () => {
  const head: [number, string][] = [[40, 'CODE'], [100, 'DESCRIPTION'], [260, 'SIZE'], [320, 'UNIT'], [350, 'NET I / PC'], [394, 'NET I / SF'], [460, 'QTY/CTN'], [520, 'SQ. FT./CTN']];
  const row = (code: string, name: string, w: string, h: string, unit: string, a: string, b: string, n: string, sf: string): [number, string][] => [[40, code], [100, name], [260, w], [284, h], [320, unit], [350, '$'], [362, a], [386, `$ ${b}`], [470, n], [530, sf]];
  const [t] = pageTables([page([[40, 'PORCELAIN']], [[40, 'Norte | Vela || 12 x 24, 2 x 2'], [560, 'PG: A1']], head, row('VE101', 'Avorio Mat', '12 x', '24', 'pc', '28.75', '15.07', '6', '11.44'), row('VE102', 'Porcelain Blue Mat', '12 x', '24', 'pc', '28.75', '15.07', '6', '11.44'), row('VE1M', 'Avorio Mosaic (2 x 2)', '12 x', '12', 'sht', '29.81', '31.77', '11', '10.32')),
    page([[40, 'WALL TILE']], [[40, 'Sur | Metro || 3 x 6'], [560, 'PG: A2']], head, row('ME1', 'Black Glossy', '3 x', '6', 'pc.', '1.38', '11.26', '44', '5.39'), row('ME2', 'White Glossy', '3 x', '6', 'pc.', '1.38', '11.26', '44', '5.39'), row('ME3', 'Cream Glossy', '3 x', '6', 'pc.', '1.31', '10.48', '44', '5.50 9.1'))]);
  const { r, u } = readAll(t, told('Norte')); assert.equal(u.per, 'sqft');
  assert.deepEqual(r.rows.map(x => [x.sku, x.state, x.kind, x.body, x.size, x.price?.amount ?? null]), [['VE101', 'new', 'tile', 'porcelain', '12 x 24', 15.07], ['VE102', 'new', 'tile', 'porcelain', '12 x 24', 15.07], ['VE1M', 'new', 'mosaic', 'porcelain', '2 x 2 mosaic', 31.77], ['ME1', 'out', 'tile', '', '', null], ['ME2', 'out', 'tile', '', '', null], ['ME3', 'out', 'tile', '', '', null]]);
  assert.equal(r.rows[0].name, 'Norte Vela: Avorio Mat, 12 x 24'); assert.match(r.rows[3].why, /What it is made of is not said/); const two = readAll(t, told('Norte'), { body: 'ceramic' }).r.rows; assert.deepEqual([two[3].name, two[3].area, two[5].area], ['Sur Metro: Black Glossy, 3 x 6', '5.39 sqft', null], 'two numbers in one cell are neither');
  const cells = (...c: string[]) => ({ at: '', cells: c }); assert.deepEqual(twoPrices([cells('$ 76.94'), cells('$ 5.10'), cells('$1,250.00')]).map(r => r.cells), [['$ 76.94'], ['$ 5.10'], ['$1,250.00']], 'no digit goes missing'); assert.deepEqual(twoPrices([cells('A / PC B / SF'), cells('$ 1.38 $ 11.26'), cells('$1.31$10.48'), cells('$ 1.31 10.48')]).map(r => r.cells), [['A / PC', 'B / SF'], ['$ 1.38', '$ 11.26'], ['$1.31', '$10.48'], ['$ 1.31', '10.48']]);
});

test('a mixed CSV: a unit for each price, and rows that do not add up are left out with the reason', async () => {
  const [t] = await readTables('cascade.csv', at('cascade.csv')), { r } = readAll(t, told('Cascade')), by = (sku: string) => r.rows.findLast(x => x.sku === sku)!;
  assert.deepEqual(by('CS-0100').price, { amount: 1012.5, per: 'pack' }); assert.equal(by('CS-0100').body, 'stone'); assert.deepEqual(by('CS-0102').price, { amount: 21.4, per: 'sheet' }); assert.match(by('CS-0102').why, /size of the sheet/); assert.equal(by('CS-0103').kind, 'tile-trim'); assert.equal(by('CS-0108').kind, 'mortar');
  assert.equal(by('CS-0107').state, 'out'); assert.match(by('CS-0107').why, /12 pieces of 24 x 24 do not make 8 sqft/); assert.equal(by('CS-0110').price, null); assert.match(by('CS-0110').why, /PALLET/); assert.match(by('CS-0105').why, /also in row 10/); assert.equal(r.rows.filter(x => x.sku === 'CS-0104').length, 1, 'the same row twice counts once');
  assert.equal(by('CS-0109').state, 'out', 'the material of the row above is not taken for a gap'); assert.equal(readAll(t, told('Cascade'), { body: 'ceramic' }).r.rows.find(x => x.sku === 'CS-0109')!.body, 'ceramic');
});

/** A workbook as Excel writes it, with the parts that matter here. */
function workbook(rows: (string | number | { n: number; s: number } | null)[][]): Uint8Array {
  const shared: string[] = [], cell = (v: (typeof rows)[number][number], r: number, c: number) => { const ref = `${String.fromCharCode(65 + c)}${r + 1}`; if (v === null) return `<c r="${ref}" s="0"/>`; if (typeof v === 'string') { shared.push(v); return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`; } return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" s="${v.s}"><f>A1</f><v>${v.n}</v></c>`; };
  const data = rows.map((r, n) => `<row r="${n + 1}">${r.map((v, c) => cell(v, n, c)).join('')}</row>`).join('');
  return zipSync(Object.fromEntries(Object.entries({
    'xl/workbook.xml': '<workbook><sheets><sheet name="Notes" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Tile &amp; trim" sheetId="2" r:id="rId2"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="worksheets/sheet2.xml" Id="rId2"/></Relationships>',
    'xl/styles.xml': '<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="000000"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="16"/></cellXfs></styleSheet>',
    'xl/sharedStrings.xml': `<sst>${shared.map(s => `<si><r><t xml:space="preserve">${s.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}</t></r></si>`).join('')}</sst>`, 'xl/worksheets/sheet1.xml': '<worksheet/>', 'xl/worksheets/sheet2.xml': `<worksheet><sheetData>${data}</sheetData></worksheet>`,
  }).map(([k, v]) => [k, strToU8(v)])));
}
test('an Excel workbook: item numbers with zeros in front, a series that stands for several rows, thickness Excel took for a date', () => {
  // 8 March 2026 is day 46089 of Excel: what it makes of “3/8”.
  const [t, ...none] = xlsxTables(workbook([['Lumen Tile Studio'], [], ['Collection', 'Material #', 'Colour', 'Nominal Size', 'Actual Size', 'Thk.', 'Qty/Box', 'Sq Ft / Box', 'MSRP', 'Cost per Pc'], ['Orchard Glass Tile', { n: 1234, s: 1 }, 'Moss', '3x12', '2-15/16 x 11-13/16', { n: 46089, s: 2 }, 20, 5, 9.999999999999998, 1.75], [null, { n: 1235, s: 1 }, 'Rain', '3x12', '2-15/16 x 11-13/16', { n: 46089, s: 2 }, 20, 5, 10, 1.75], [null, { n: 1236, s: 1 }, 'Plum', '3x12', '2-15/16 x 11-13/16', { n: 46089, s: 2 }, 20, 5, 10, 1.75]]));
  assert.equal(none.length, 0); assert.equal(t.name, 'Tile & trim');
  const { l, r } = readAll(t, told('Lumen'), { body: 'glass' }); assert.deepEqual(l.columns, ['series', 'sku', 'color', 'size', 'actual', 'thickness', 'pieces', 'area', '', 'price']);
  assert.deepEqual(r.rows.map(x => [x.sku, x.name, x.price]), [['001234', 'Moss'], ['001235', 'Rain'], ['001236', 'Plum']].map(([n, c]) => [n, `Orchard Glass Tile: ${c}, 3 x 12`, { amount: 1.75, per: 'piece' }]));
  const p = r.file!.products[0]; assert.equal(r.file!.products.length, 1); assert.deepEqual(p.items[0].size, ['11 13/16 in', '2 15/16 in']); assert.equal(p.items[0].thickness, '3/8 in');
});

test('a list of a maker the catalog has gives its items prices and what a box holds, and adds only what is new', () => {
  const tile = real.products.find(p => p.maker === 'Daltile' && p.kind === 'tile' && p.shape === 'rectangle' && p.items.some(i => i.sku && !i.pack.area && i.name.includes('3 x 6')))!, item = tile.items.find(i => i.sku && !i.pack.area && i.name.includes('3 x 6'))!;
  const { r, l, u } = readAll(table(`Item Number,Description,Size,Pcs/Ctn,SF/Ctn,Net Price/SF\n${item.sku!.toUpperCase()},WHATEVER,3x6,100,12.5,2.15\nNEWONE1,SHOWROOM CERAMIC BLUE,3x6,100,12.5,3.15`), told('DALTILE'));
  assert.deepEqual(r.rows.map(x => x.state), ['known', 'new']); assert.equal(r.file!.products[0].maker, 'Daltile');
  const list = keep(r, l, u, told('Daltile')), c = withLists(real, [list]); assert.equal(c.products.length, real.products.length + 1); const now = c.products.find(p => p.id === tile.id)!.items.find(i => i.sku === item.sku)!;
  assert.deepEqual([now.pack.pieces, now.pack.area], [100, '12.5 sqft']); assert.equal(item.pack.area, null, 'the catalog itself is as it was');
  const { job, id } = useProduct(newJob('a', 'A', 'in'), c, c.products.find(p => p.id === tile.id)!, now), m = job.materials.find(m => m.id === id)!; assert.deepEqual(m.price, { amount: 2.15, per: 'sqft' }); assert.equal(m.pack.pieces, 100); assert.equal(findProducts(c, { text: 'NEWONE1' })[0].product.maker, 'Daltile');
  // A job from before the list: only told, and changed when asked.
  const { job: old } = useProduct(newJob('b', 'B', 'in'), real, tile, item), offer = listPrices(old, c); assert.deepEqual([offer.empty.length, offer.other.length], [1, 0]); assert.equal(old.materials.at(-1)!.price, null); const filled = takePrices(old, offer.empty); assert.deepEqual(filled.materials.at(-1)!.price, { amount: 2.15, per: 'sqft' });
  const typed = { ...filled, materials: filled.materials.map(m => m.price ? { ...m, price: { amount: 9, per: 'sqft' as const } } : m) }; assert.deepEqual([listPrices(typed, c).empty.length, listPrices(typed, c).other[0].was, listPrices(typed, c).other[0].now], [0, '$9 per sq ft', '$2.15 per sq ft']);
});

test('prices reach the buying list in the units it counts in', async () => {
  const [t] = await readTables('cascade.csv', at('cascade.csv')), { r, l, u } = readAll(t, told('Cascade')), c = withLists(real, [keep(r, l, u, told('Cascade'))]), use = (sku: string) => { const p = c.products.find(p => p.items.some(i => i.sku === sku))!, made = useProduct(newJob('a', 'A', 'in'), c, p, p.items.find(i => i.sku === sku)!); return made.part ? made.job.parts.at(-1)!.price : made.job.materials.at(-1)!.price; };
  assert.deepEqual(use('CS-0100'), { amount: 1012.5, per: 'pack' }); assert.deepEqual(use('CS-0101'), { amount: 18.75, per: 'sqft' }); assert.equal(use('CS-0102'), 214, 'ten sheets at 21.40 in a box'); assert.deepEqual(use('CS-0103'), { amount: 14.2, per: 'pack' }); assert.deepEqual(use('CS-0108'), { amount: 24.9, per: 'pack' });
});

test('the build-up takes prices of a list, and leaves no replaced product behind because it has one', () => {
  const sample = readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8')), allSet = real.products.find(p => p.id === 'schluter-all-set')!;
  const { r, l, u } = readAll(table(`Item No.,Description,List Price,Unit\n${allSet.items.map(i => `${i.sku},ALL-SET 50 LB,31.5,BAG`).join('\n')}\nXX-1,OTHER,1.00,EA`), told('Schluter'), { kind: 'tool' }), c = withLists(real, [keep(r, l, u, told('Schluter'))]); assert.equal(r.rows.filter(x => x.state === 'known').length, allSet.items.length);
  const start = startBuild(sample), one = assemble(sample, c, { ...start, system: 'schluter' }), bags = one.job.materials.filter(m => m.product === 'schluter-all-set'); assert.ok(bags.length > 0 && bags.every(m => m.price?.amount === 31.5 && m.price.per === 'pack')); const lines = jobTakeoff(one.job).items.filter(i => bags.includes(i.material)); assert.equal(lines.length, bags.length); assert.ok(lines.some(i => i.packs! > 0)); for (const i of lines) assert.equal(i.cost, i.packs! * 31.5);
  const two = assemble(one.job, c, { ...start, system: 'laticrete' }); assert.ok(!two.job.materials.some(m => m.product === 'schluter-all-set'), 'the other system took its place');
});

test('what is kept can be read again, the next edition is read like the last, and says what moved', async () => {
  const [t] = await readTables('cascade.csv', at('cascade.csv')), first = readAll(t, told('Cascade')), columns = first.l.columns.with(7, '').with(8, ''), list: Kept = keep(readList(t, { ...first.l, columns }, first.u, told('Cascade'), real), { ...first.l, columns }, first.u, told('Cascade'));
  assert.deepEqual(readBrands(writeBrands([list])), [list]); assert.throws(() => readBrands('{'), /damaged/); assert.deepEqual(guessLayout(t, [list]).columns, columns, 'as the user set it');
  const now = keep(first.r, first.l, first.u, told('Cascade')), later = structuredClone(now); for (const o of later.own) if (o.price && o.key !== now.own[0].key) o.price.amount *= 1.05; assert.deepEqual(priceMoves(now, later), { up: now.own.filter(o => o.price).length - 1, down: 0, middle: 5 });
  assert.equal(putList([now], later).length, 1); assert.equal(freeId([now], 'Cascade'), 'cascade-2'); assert.equal(freeId([], 'Émaux & Co.'), 'emaux-co');
});
