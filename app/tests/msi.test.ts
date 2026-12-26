// Reading MSI's pages, and Marazzi's, which are laid out like Daltile's. The pages are cut down to their facts and need no internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { tileLookOf } from '../src/core/looks.ts';
import { layingOf } from '../src/core/sheeted.ts';
import { DALTILE, daltileCatalog, MARAZZI, productPages, readPage } from '../server/readers/daltile.ts';
import { MAKERS } from '../server/readers/makers.ts';
import { msiCatalog, readMsi, tilePages, type MsiPage } from '../server/readers/msi.ts';
import { catalogText } from '../server/readers/write.ts';

const AT = 'https://www.msisurfaces.com/', el = (list: string[]) => list.map(s => `<i>${s}</i>`).join('\n');
type Row = [size: string, name: string, sku: string, finish: string, buy?: boolean];
/** A page the way the site lays it out: title, trail, text, specs, uses, and the list of sizes in groups. */
function html(o: { title: string; trail?: string; text?: string; specs: string[]; uses: string[]; rows: Record<string, Row[]> }): string {
  return `<h1>${o.title}</h1><script type="application/ld+json">[{"position": 1, "name": "Home"},{"position": 2, "name": "${o.trail ?? 'Subway Tile'}"},{"position": 3, "name": "${o.title}"}]</script>${el(['PRODUCT DETAILS &amp; SPECS', 'SPECS', o.text ?? 'A tile.', 'SPECS', ...o.specs, 'Additional Resources', 'Disclaimer', 'Applications', ...o.uses, 'SIZES',
    ...Object.entries(o.rows).flatMap(([group, rows]) => [group, ...rows.flatMap(([size, name, sku, finish, buy]) => [size, name, 'ID#:', sku, 'Finish:', finish, ...buy === false ? [] : ['Add to Cart']])]), 'SIMILAR STYLES', '9x9', 'Something else', 'ID#:', 'NOT-THIS', 'Finish:', 'Matte'])}`;
}
const FLOOR = ['Flooring', 'Residential:', 'Yes', 'Commercial Light:', 'Yes', 'Commercial Heavy:', 'Wall', 'Residential:', 'Yes', 'Commercial:', 'Yes'], WALL = ['Countertops', 'Residential:', 'Yes', 'Flooring', 'Residential:', 'No', 'Commercial:', 'No', 'Wall', 'Residential:', 'Yes', 'Commercial:', 'Yes'];
const PAGES: [string, Parameters<typeof html>[0]][] = [
  ['porcelain-kenzzi/zanzibar/', { title: 'Zanzibar Encaustic Tile', trail: 'KenzziTM', text: 'A pattern. It works on backsplashes, floors, showers, and more. Easy.', specs: ['Primary Color(s)', 'Blue', 'PEI RATING', '3', 'Style', 'Encaustic', 'Coefficient Of Friction', 'DCOF &gt; 0.42', 'Shade Variations', 'V4', 'RECTIFIED/NON-RECTIFIED', 'Pressed'], uses: [...FLOOR, 'OUTDOORS', 'Residential:', 'Yes'], rows: { Tiles: [['8x8', 'KENZZI ZANZIBAR 8X8', 'NZAN8X8', 'Matte']] } }],
  ['ceramic-dymo/dymo-statuary-wavy-white-12x24-glossy/', { title: 'Dymo Statuary Wavy White Tile 12x24', trail: 'Dymo', specs: ['Primary Color(s)', 'White-Cool', 'Shade Variations', 'V3'], uses: WALL, rows: { Tiles: [['12x24', 'DYMO STATUARY WAVY WHITE 12X24 GLOSSY', 'NDYMSTAWAVWHI1224G-N', 'Glossy'], ['12x24', 'DYMO STATUARY CHEX WHITE 12X24 GLOSSY', 'NDYMSTACHEWHI1224G-N', 'Glossy', false], ['2x2', 'DYMO WHITE 2X2 PORCELAIN MOSAIC', 'NDYMOS', 'Matte']] } }],
  ['travertine/tuscany-ivory/', { title: 'Tuscany Ivory Travertine', trail: 'Travertine Tile', specs: ['Primary Color(s)', 'Beige', 'Material Type', 'Travertine', 'Variations', 'Low'], uses: ['Flooring', 'Residential:', 'Yes', 'Shower Wall:', 'Other', 'Freezing Climate:', 'No', 'Exterior Usage:', 'Yes'], rows: { Tiles: [['12x12', 'TUS IVORY 12X12X.38 H/F', 'TTIVORY1212HF', 'Honed', false], ['18x18', 'TUS IVORY 18X18X.50 H/F', 'TTIVORY1818HF', 'Honed']], 'Decorative Mosaics &amp; Wall Tiles': [['3/4x3/4x12', 'Ivory Travertine 3/4x3/4x12 Honed Pencil Molding', 'THDW1-MP-IVO', 'Honed']], Hardscape: [['16x24', 'Tus.Ivory 16x24x3cm Tumbled Pavers', 'LPAVTIVO1624T', 'Tumbled']] } }],
  ['marble/angora-elongated-octagon-polished/', { title: 'Angora Elongated Octagon Tile', specs: ['Primary Color(s)', 'White-Warm', 'Material Type', 'Marble'], uses: WALL, rows: { 'Decorative Mosaics &amp; Wall Tiles': [['Pattern', 'Angora Elongated Octagon Polished', 'SMOT-ANGORA-OCTELP', 'Polished']] } }],
  ['ceramic-mosaics/renzo-denim/', { title: 'Renzo Denim Ceramic Tile 3x12', trail: 'Denim', text: 'Not recommended for showers.', specs: ['Primary Color(s)', 'Blue', 'Material Type', 'Ceramic'], uses: WALL, rows: { Tiles: [['3x12', 'RENZO DENIM 3X12 GLOSSY', 'NRENDEN3X12', 'Dual Finish - Glossy,Glossy'], ['3x12', 'RENZO DENIM 3X12 BULLNOSE', 'NRENDEN3X12BN', 'Glossy']] } }],
  ['ceramic-mosaics/renzo-dove-25x13-picket/', { title: 'Renzo Dove Ceramic Picket Tile', trail: 'Renzo', specs: ['Primary Color(s)', 'White-Cool', 'Material Type', 'Ceramic'], uses: WALL, rows: { Tiles: [['2.5x13', 'RENZO DOVE PICKET 2.5X13 GLOSSY', 'NRENDOVPIC2.5X13', '']] } }],
  ['ceramic-mosaics/renzo-jade/', { title: 'Renzo Jade Ceramic Tile 3x12', trail: 'Jade', specs: ['Primary Color(s)', 'Green', 'Material Type', 'Ceramic', 'Available Finishes', 'Glossy'], uses: WALL, rows: { Tiles: [['3x12', 'RENZO JADE 3X12', 'NRENJAD3X12', 'N/A']] } }],
  ['glass-metal-blend/harlow/', { title: 'Harlow Interlocking', text: 'Great for shower surrounds.', specs: ['Primary Color(s)', 'Gray-Light', 'Material Type', 'Glass Metal Blend'], uses: WALL, rows: { 'Decorative Mosaics &amp; Wall Tiles': [['Pattern', 'Harlow Interlocking 8mm', 'SMOT-HAR8MM', 'Misc']] } }],
  ['ceramic-urbanslat/clay-brick/', { title: 'Reclaimed Clay Brick', specs: ['Primary Color(s)', 'Red', 'Material Type', 'Clay'], uses: WALL, rows: { Tiles: [['2x7', 'NOBLE RED CLAY BRICK 2X7', 'NOBLE', 'Matte']] } }],
];
const page = (n: number): MsiPage => readMsi(AT + PAGES[n][0], html(PAGES[n][1]))!, all = () => PAGES.map((_, n) => ({ page: page(n), read: '2026-12-25' }));

test('an MSI page gives its series, what it says about use, and every size with its own item number', () => {
  const p = page(0); assert.deepEqual([p.title, p.series, p.specs['Primary Color(s)'], p.shower], ['Zanzibar Encaustic Tile', 'Kenzzi', 'Blue', 'It works on backsplashes, floors, showers']);
  assert.deepEqual(p.uses, { 'Flooring Residential': true, 'Flooring Commercial Light': true, 'Wall Residential': true, 'Wall Commercial': true, 'Outdoors Residential': true });
  assert.deepEqual(p.rows, [{ group: 'Tiles', size: '8x8', name: 'KENZZI ZANZIBAR 8X8', sku: 'NZAN8X8', finish: 'Matte' }]); // and nothing of "similar styles"
  const stone = page(2); assert.equal(stone.series, ''); assert.deepEqual(stone.rows.map(r => r.group), ['Tiles', 'Tiles', 'Decorative Mosaics & Wall Tiles', 'Hardscape']); assert.equal('Shower Wall' in stone.uses, false); // left empty there, so not answered
  assert.equal(page(4).shower, ''); // "Not recommended for showers"
  assert.equal(readMsi(`${AT}porcelain/antoni/`, '<h1>Antoni Collection</h1><p>Four tones</p>'), null);
});

test('MSI pages become catalog entries; a neighbor on the page does not get what is said of the tile the page is about', () => {
  const left: string[] = [], file = msiCatalog(all(), left), of = (sku: string) => { const p = file.products.find(p => p.items.some(i => i.sku === sku))!; return { p, i: p.items.find(i => i.sku === sku)! }; };
  assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []); assert.equal(catalogText(msiCatalog(all().reverse())), catalogText(file));
  const { p: tile, i } = of('NZAN8X8'); assert.deepEqual([tile.name, i.name, i.size, tile.body, tile.floors, tile.exterior, tile.wet, tile.showerFloor, tile.dcof], ['Kenzzi, encaustic matte', 'Zanzibar, 8 x 8', ['8 in', '8 in'], 'porcelain', 'yes', 'yes', 'yes', undefined, 0.42]);
  const look = tileLookOf(tile, i)!; assert.ok(look.told && look.standIn); assert.match(look.from.map(f => f.gave).join('; '), /main color on its page.*pattern of its maker’s own/); // blue by the page, and its print is not imitated
  // Its own page says walls only. The one beside it has no page here, so nothing is known of where it may go; a mosaic of another material is not taken for ceramic.
  assert.deepEqual([of('NDYMSTAWAVWHI1224G-N').p.floors, of('NDYMSTACHEWHI1224G-N').p.floors], ['no', 'unknown']); assert.ok(!file.products.some(p => p.items.some(i => i.sku === 'NDYMOS'))); assert.match(left.join('\n'), /DYMO WHITE 2X2 PORCELAIN MOSAIC: made of something else/);
  // Shortened in the list, spelled out in the address; thickness stands in the name of the row.
  const ivory = of('TTIVORY1212HF'); assert.deepEqual([ivory.p.name, ivory.i.name, ivory.i.thickness, ivory.p.body, ivory.p.exterior, ivory.p.wet], ['Travertine, honed', 'Tuscany Ivory, 12 x 12', '0.38 in', 'stone', 'yes', 'unknown']); assert.equal(ivory.p.items.length, 2);
  assert.equal(of('THDW1-MP-IVO').p.kind, 'tile-trim'); assert.ok(!file.products.some(p => p.items.some(i => i.sku === 'LPAVTIVO1624T' || i.sku === 'NOBLE'))); assert.match(left.join('\n'), /Reclaimed Clay Brick: the catalog has no kind for its material, clay/);
  const oct = of('SMOT-ANGORA-OCTELP'); assert.deepEqual([oct.p.kind, oct.p.shape, oct.i.size, oct.i.pack.kind], ['mosaic', 'other', null, 'sheet']);
  // Its own page praises it for showers; MSI's notice about all mosaics with metal says no.
  const metal = of('SMOT-HAR8MM'); assert.deepEqual([metal.p.name, metal.p.wet, metal.p.body, metal.i.thickness], ['Harlow, interlocking mosaic', 'no', 'metal', '8 mm']); assert.match(metal.p.proof.find(x => x.for.includes('wet'))!.says, /not recommended/);
  // Jade's row has no finish ("N/A"), but its page names one.
  // The site names the series of these pages three ways; they are one series all the same.
  assert.deepEqual(['NRENDEN3X12', 'NRENDEN3X12BN', 'NRENDOVPIC2.5X13', 'NRENJAD3X12'].map(s => `${of(s).p.name} | ${of(s).i.name}`), ['Renzo, glossy | Denim, 3 x 12', 'Renzo, glossy, trim | Denim, 3 x 12, bullnose', 'Renzo, glossy, picket | Dove, 2.5 x 13', 'Renzo, glossy | Jade, 3 x 12']);
  assert.equal(of('NRENDEN3X12').p.wet, 'unknown'); const picket = of('NRENDOVPIC2.5X13'); assert.equal(layingOf(picket.p, picket.i)?.shape, 'picket');
});

test('stacked stone: the panel is tile set tight, its corner a piece of its own, and nothing is said that the page does not print', () => {
  const NONE = ['Flooring', 'Residential:', 'Commercial:'], NO = ['Flooring', 'Residential:', 'No', 'Commercial:', 'No'], read = (path: string, o: Parameters<typeof html>[0]) => ({ page: readMsi(AT + path, html(o))!, read: '2026-12-26' });
  const pages = [
    read('stacked-stone/sierra-blue/', { title: 'Sierra Blue Stacked Stone', trail: 'Stacked Stone', specs: ['Primary Color(s)', 'Blue', 'Material Type', 'Quartzite', 'Variations', 'Medium', 'Available Finishes', 'Split Face', 'Grout Free', 'Yes'], uses: NONE, rows: { Hardscape: [['6x12x6', 'Sierra Blue Corner &quot; L&quot; Panel 6x18', 'LPNLQSIEBLU618COR', ''], ['6X24', 'Sierra Blue Panel 6x24', 'LPNLQSIEBLU624', '']] } }),
    // The number says which one is the corner, not the name; and the size is height and both legs together.
    read('stacked-stone/xl-tuscan-cream/', { title: 'XL Rockmount Tuscan Cream', trail: 'Stacked Stone', specs: ['Primary Color(s)', 'White-Warm', 'Material Type', 'Marble', 'Available Finishes', 'Split Face'], uses: NO, rows: { Hardscape: [['9x18', 'XL ROCKMOUNT TUSCAN CREAM PANEL 9X18', 'LPNLMTUSCRE918COR', 'Split Face'], ['9x24', 'XL ROCKMOUNT TUSCAN CREAM PANEL 9X24', 'LPNLMTUSCRE924', 'Split Face']] } }),
    read('stacked-stone/cosmic-gray-3d-wave/', { title: 'Cosmic Gray 3d Wave Stacked Stone', trail: 'Stacked Stone', specs: ['Material Type', 'Marble', 'Available Finishes', 'Split Face'], uses: NONE, rows: { Hardscape: [['6X24', 'ROCKMOUNT Cosmic Gray 3D WavePanel 6x24', 'LPNLMCOSGRY624-3DW', '']] } }),
    read('stacked-stone/casa-blend-3d-honed/', { title: 'Casa Blend 3d Honed Stacked Stone', trail: 'Stacked Stone', specs: ['Material Type', 'Travertine'], uses: NONE, rows: { Hardscape: [['6x12x6', 'Casa Blend 3D Honed &quot; L&quot; Panel 6x18', 'LPNLTCASBLE618COR-3DH', '']] } }),
  ], left: string[] = [], file = msiCatalog(pages, left), of = (id: string) => file.products.find(p => p.id === id)!;
  assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []); assert.equal(catalogText(msiCatalog(pages.toReversed())), catalogText(file)); assert.equal(file.products.length, 5); assert.match(left.join(), /Casa Blend 3d Honed Stacked Stone: only a corner piece/);
  const blue = of('msi-sierra-blue-split-face-stacked-stone'), corner = of('msi-sierra-blue-split-face-stacked-stone-corner');
  assert.deepEqual([blue.kind, blue.body, blue.face, blue.wet, blue.floors, blue.exterior, blue.items[0].size, blue.items[0].thickness, blue.items[0].pack.pieces], ['tile', 'stone', 'textured', 'unknown', 'unknown', 'unknown', ['24 in', '6 in'], null, null]);
  assert.deepEqual([corner.kind, corner.items[0].sku, corner.items[0].name, corner.items[0].size], ['profile-part', 'LPNLQSIEBLU618COR', '6 x 12 x 6', null]);
  const cream = of('msi-tuscan-cream-split-face-stacked-stone-xl'); assert.deepEqual([cream.items[0].sku, cream.floors, of(`${cream.id}-corner`).items[0].name], ['LPNLMTUSCRE924', 'no', '9 x 18']);
  for (const p of file.products.filter(p => p.kind === 'tile')) assert.equal(tileLookOf(p, p.items[0])!.bumps, 'ledger', p.name); // also where it is called a wave
});

test('only pages of tile are asked for', () => {
  const list = ['porcelain-kenzzi/zanzibar/', 'porcelain-slabs/x/', 'luxury-vinyl-planks/cyrus/a/', 'porcelain-collection/kenzzi/', 'marble/angora/', 'granite/x/', 'domino/', 'wood-look-tile/porcelain/braxton/a/', 'stacked-stone/a/', 'mini-stacked-stone-panels/b/', 'hardscape/stacked-stone/', 'rockmount-stacked-stone-veneers/c/'].map(p => ({ url: AT + p, changed: '' }));
  assert.deepEqual(tilePages(list).map(x => x.url.slice(AT.length)), ['marble/angora/', 'mini-stacked-stone-panels/b/', 'porcelain-kenzzi/zanzibar/', 'stacked-stone/a/', 'wood-look-tile/porcelain/braxton/a/']);
});

test('Marazzi is read by the reader for Daltile, under its own name and from its own site', () => {
  const url = 'https://www.marazziusa.com/products/concrete-look/block/white', block = readPage(url, `<main><a title="Block" href="https://www.marazziusa.com/products/concrete-look/block"></a>${el(['Marazzi', '>', 'Block', '>', 'White', '>', 'Floor', 'White', 'Block', 'A porcelain tile.', 'Additional Colors', 'White Rectangle', 'Color Code', ':', 'BK05', 'Thickness', ':', '3/8', 'Nominal Size', ':', '12X24, 24X48', 'Finish', ':', 'Matte', 'Shade Variation', ':', 'V2: Medium', 'Application', 'Target Dcof Wet', 'Suitable',
    'Dry &amp; Level - Interior Floor', 'N/A', '✔', 'Walls/Backsplashes', 'N/A', '✔', 'Pool Linings', 'N/A', 'Grout Joint Recommendation:', '1/8&quot;', 'ASTM C373', '&lt; 0.5', 'Follow Marazzi', 'Shape Number: NOT-THIS'])}`)!;
  const file = daltileCatalog([{ page: block, read: '2026-12-25' }], { read: '2026-12-24' }, undefined, MARAZZI).file, [p] = file.products; assert.deepEqual(faults(readCatalog(JSON.parse(catalogText(file)))), []);
  assert.deepEqual([p.id, p.maker, p.name, p.body, p.items.map(i => i.sku), file.sources[0].title, file.sources[0].url], ['marazzi-block-matte', 'Marazzi', 'Block, matte', 'porcelain', ['BK05 12 x 24', 'BK05 24 x 48'], 'Marazzi Block, product pages of its colors, this one first', url]);
  const pages = [{ url, changed: '' }, { url: 'https://www.marazziusa.com/products/cotto-look/a/b', changed: '' }]; assert.equal(productPages(pages, MARAZZI).length, 2); assert.equal(productPages(pages, DALTILE).length, 1);
});

test('the app builds the files it came with from what it kept of each page', async () => {
  const { gunzipSync } = await import('node:zlib'), { readFileSync } = await import('node:fs');
  for (const m of MAKERS) { const known = JSON.parse(gunzipSync(readFileSync(new URL(`../server/readers/known/${m.id}.json.gz`, import.meta.url))).toString('utf8')); assert.equal(catalogText(m.build(known)), readFileSync(new URL(`../src/catalog/${m.id}.json`, import.meta.url), 'utf8').replaceAll('\r\n', '\n'), m.name); assert.ok(m.terms.url.startsWith('https://') && m.terms.read); }
});
