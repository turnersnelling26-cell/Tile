// The files for a print shop, a decal printer and a silk screener: tiles side by side give the picture, every color is on one film, the areas add up, and a PNG says how large it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { unzipSync, strFromU8 } from 'fflate';
import { readFileSync } from 'node:fs';
import { readJob, type Artwork, type FieldLayer, type Job, type Print } from '../src/core/job.ts';
import { printInstead } from '../src/core/printed.ts';
import { layPattern } from '../src/core/patternLay.ts';
import { drawn, newPrint, readSvg, tileFace } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { areasOf, askTrouble, canSvg, colorKey, drawingOf, FILMS_START, filmSvg, itemsOf, listText, noColors, paintStone, pngOf, rasters, shopFiles, shopLine, shopStart, tagPng, tileSvg, type Drawing, type ShopAsk } from '../src/make/printShop.ts';
import { crc32, zip } from '../src/make/zip.ts';
import { SHEET_START, sheetLine, sheetsFor, sheetsHtml, madeFor } from '../src/make/printFiles.ts';
import { shopOf } from '../server/printShop.ts';

/** Every kind of shape this app reads: groups that are turned, curves, arcs, a hole, lines of a width, colors by class and by style. */
const ART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><style>.leaf{fill:#208040}.edge{fill:none;stroke:#101010;stroke-width:1.5}</style><rect width="60" height="40" fill="#f0e0c0"/><g transform="translate(18 20) rotate(20)" fill="#c02020"><circle r="11"/><circle r="5" style="fill: rgb(32, 64, 208)"/></g>
<path class="leaf" d="M34 8c6-8 14-6 18 0s-2 12-8 12S30 14 34 8Z"/><path fill="#208040" fill-rule="evenodd" d="M34 24h20v12h-20ZM38 27h12v6h-12Z"/><path class="edge" d="M4 36Q16 24 28 36T52 36"/><polygon class="edge" points="6,4 12,4 9,10" stroke-linejoin="round"/><line x1="30" y1="2" x2="30" y2="38" stroke="#c02020" stroke-width="0.8"/><path d="M58 4a3 3 0 11-6 0 3 3 0 016 0" fill="#fff"/></svg>`;
/** The same with every color and width written at its shape, for a reader of drawings that knows no classes. */
const PLAIN = ART.replace(/<style>.*?<\/style>/, '').replaceAll('class="leaf"', 'fill="#208040"').replaceAll('class="edge"', 'fill="none" stroke="#101010" stroke-width="1.5"').replace('style="fill: rgb(32, 64, 208)"', 'fill="#2040d0"');
function wall(patch: Partial<Print> = {}, field: Partial<FieldLayer> = {}, art: Partial<Artwork> = {}): Job {
  const j = newJob('trial', 'Trial', 'mm'), s = newSurface('wall', 'Wall', 'wall', 1000, 700), w = { ...j, surfaces: [s], materials: [...j.materials, { ...newMaterial('tile'), id: 'six', name: 'White', size: [150, 150] as [number, number] }] };
  const l = { ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const }, joint: 3, edgeJoint: 0, origin: [0, 0] as [number, number], ...field } as FieldLayer, a: Artwork = { id: 'a', name: 'Garden', kind: 'svg', data: readSvg(ART)!.data, size: [60, 40], source: '', spots: [], ...art }, next = { ...w, layers: [l], artworks: [a] } as Job;
  return { ...next, prints: [{ ...newPrint(next, a, ['field'], 'garden'), at: [100, 80], size: [600, 400], ...patch }] };
}
const patterned = (id: string, border: boolean): Job => { const j = wall(); return layPattern({ ...j, prints: undefined, artworks: undefined }, 'field', { id, way: 0, colors: {} }, border).job; };
const ASK: ShopAsk = { bleed: 3, mirror: false, svg: true, png: null, films: null, spares: {}, jar: null };
type Seen = { data: Uint8ClampedArray; w: number; h: number };
const seen = async (svg: string, w: number, h: number): Promise<Seen> => { const g = createCanvas(w, h).getContext('2d'); g.drawImage(await loadImage(Buffer.from(svg.replace(/width="[^"]*" height="[^"]*"/, `width="${w}" height="${h}"`))), 0, 0, w, h); return { data: g.getImageData(0, 0, w, h).data, w, h }; };
const seen2 = async (png: Uint8Array): Promise<Seen> => { const im = await loadImage(Buffer.from(png)), g = createCanvas(im.width, im.height).getContext('2d'); g.drawImage(im, 0, 0); return { data: g.getImageData(0, 0, im.width, im.height).data, w: im.width, h: im.height }; };
/** Pixels that differ clearly, as a share. */
const differ = (a: Uint8ClampedArray, b: Uint8ClampedArray, by = 70) => { let k = 0; for (let i = 0; i < a.length; i += 4) if ([0, 1, 2, 3].some(j => Math.abs(a[i + j] - b[i + j]) > by)) k++; return k / (a.length / 4); };

test('SVG tiles side by side are the picture on the wall, also turned, repeated and spread', async () => {
  for (const patch of [{}, { turnDeg: 25 }, { joints: 'spread' }, { crop: [0.2, 0.1, 0.5, 0.6] }, { repeat: 'half-drop', size: [260, 170] }, { lies: 'each', turns: [[0, 1], [3, 2]] }] as Partial<Print>[]) {
    const job = wall(patch), truth = wall(patch, {}, { data: readSvg(PLAIN)!.data }), whole = await seen(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 -700 1000 700">${drawn(truth, 'field')}</svg>`, 1000, 700), g = createCanvas(1000, 700).getContext('2d');
    for (const it of itemsOf(job, job.prints![0])) { const text = tileSvg(job, it, { bleed: 0, mirror: false }); assert.ok(!/<image|<use|href/.test(text), 'nothing but shapes'); const im = await loadImage(Buffer.from(text.replace(/width="[^"]*" height="[^"]*"/, 'width="600" height="600"')));
      for (const t of it.m.tiles) { const { back } = tileFace(t.d), o = t.d.piece.shape.outer; g.save(); g.beginPath(); o.forEach(([x, y], i) => i ? g.lineTo(x, 700 - y) : g.moveTo(x, 700 - y)); g.closePath(); g.clip(); g.translate(back[4] + 75, 700 - back[5] - 75); g.rotate(-(t.turn - it.m.tiles.find(x => x.d === it.m.one)!.turn) * Math.PI / 2); g.drawImage(im, -75, -75, 150, 150); g.restore(); } }
    const off = differ(whole.data, g.getImageData(0, 0, 1000, 700).data); assert.ok(off < 0.004, `${JSON.stringify(patch)}: ${off}`);
  }
});
test('an SVG tile has its true size in mm with the bleed, and the bleed is not bare where the picture ends with the tile', async () => {
  const job = wall({ lies: 'each' }), it = itemsOf(job, job.prints![0])[0], text = tileSvg(job, it, { bleed: 3, mirror: false }); assert.match(text, /^<svg [^>]*width="156mm" height="156mm" viewBox="0 0 156 156"/);
  const { data } = await seen(text, 780, 780); for (let i = 0; i < 780; i++) for (const [x, y] of [[i, 2], [i, 777], [2, i], [777, i], [i, 15], [15, i], [764, i]]) assert.ok(data[4 * (y * 780 + x) + 3] > 250, `${x} ${y} is bare`);
  const m = await seen(tileSvg(job, it, { bleed: 3, mirror: true }), 780, 780), back = new Uint8ClampedArray(data.length); for (let y = 0; y < 780; y++) for (let x = 0; x < 780; x++) for (let j = 0; j < 4; j++) back[4 * (y * 780 + 779 - x) + j] = m.data[4 * (y * 780 + x) + j]; assert.ok(differ(data, back) < 0.004);
});
test('every colored spot is on exactly one film with knock-out, and overprint shows the same picture', async () => {
  for (const job of [wall(), patterned('star-and-cross', true)]) for (const way of ['knock-out', 'overprint'] as const) for (const order of ['drawn', 'light'] as const) {
    const p = job.prints![0], ask = { ...ASK, films: { way, trap: 0, order } }, key = colorKey(job, p, order)!, items = itemsOf(job, p), it = items.toSorted((a, b) => areasOf(drawingOf(job.artworks!.find(x => x.id === b.p.art)!) as Drawing, b).size - areasOf(drawingOf(job.artworks!.find(x => x.id === a.p.art)!) as Drawing, a).size)[0], W = 600, H = Math.round(W * (156 + 24 + 6) / (156 + 24)), k = W / 180, art = await seen(tileSvg(job, it, ask), Math.round(156 * k), Math.round(156 * k));
    const films = await Promise.all(key.colors.map(c => seen(filmSvg(job, it, c, key, ask), W, H))); let wrong = 0, ink = 0; const at = Math.round(12 * k);
    for (let y = 3; y < art.h - 3; y++) for (let x = 3; x < art.w - 3; x++) {
      const i = 4 * (y * art.w + x), hex = `#${[0, 1, 2].map(j => art.data[i + j].toString(16).padStart(2, '0')).join('')}`, on = films.flatMap((f, n) => { const v = f.data[4 * ((y + at) * W + x + at)]; return v < 20 ? [n] : v < 235 ? [-1] : []; }); if (art.data[i + 3] < 250 || on.includes(-1) || !key.colors.some(c => c.hex === hex)) continue;
      ink++; const last = on.at(-1); if (last === undefined || key.colors[last].hex !== hex || way === 'knock-out' && on.length !== 1) wrong++;
    }
    assert.ok(ink > 100000, `${ink}`); assert.ok(wrong / ink < 0.002, `${way} ${order}: ${wrong} of ${ink}`);
  }
});
test('a border drawn in nearly the same colors as its field needs no screens of its own', () => {
  const job = patterned('canal-posy', true), key = colorKey(job, job.prints![0])!, drawnIn = [...key.same.keys()]; assert.equal(key.colors.length, 4); assert.equal(drawnIn.length, 8); assert.ok(Math.abs(key.colors.reduce((t, c) => t + c.area, key.bare) - key.tile) < 1); assert.match(listText(job, job.prints![0], ASK), /printed as one: #/);
  const it = itemsOf(job, job.prints![0]).at(-1)!; assert.ok(key.colors.every(c => filmSvg(job, it, c, key, { ...ASK, films: FILMS_START }).includes('#000000')), 'the corner is on the same films');
});
test('an overlap only adds to a film, about as wide as asked for', async () => {
  const job = wall(), p = job.prints![0], key = colorKey(job, p)!, it = itemsOf(job, p)[5], blackOf = async (trap: number, i: number) => { const { data } = await seen(filmSvg(job, it, key.colors[i], key, { ...ASK, films: { ...FILMS_START, trap } }), 900, 930); let t = 0; for (let k = 0; k < data.length; k += 4) if (data[k] < 128) t++; return t; };
  let more = 0; for (let i = 0; i < key.colors.length; i++) { const [a, b] = [await blackOf(0, i), await blackOf(0.5, i)]; assert.ok(b >= a); more += b - a; } assert.ok(more > 0);
  assert.match(filmSvg(job, it, key.colors[1], key, { ...ASK, films: FILMS_START }), /Tile \d+   color 2 of \d+/);
});
test('the areas of the key add up to the tile and agree with a count of pixels', async () => {
  const SEEN = 2100; // px: only pure colors are counted, so the soft edges of fine drawing must be a small part
  for (const job of [wall(), wall({ turnDeg: 30 }), patterned('star-and-cross', false), patterned('patio-rosette', true)]) {
    const p = job.prints![0], key = colorKey(job, p)!, tiles = itemsOf(job, p).reduce((t, i) => t + i.m.tiles.length, 0); assert.ok(Math.abs(key.colors.reduce((t, c) => t + c.area, key.bare) - tiles * 150 * 150) < 1, 'nothing is lost'); assert.ok(Math.abs(key.tile - tiles * 22500) < 1); assert.deepEqual(key.colors.map(c => c.no), key.colors.map((_, i) => i + 1));
    for (const it of itemsOf(job, p).slice(0, 12)) { const one = areasOf(drawingOf(job.artworks!.find(a => a.id === it.p.art)!) as Drawing, it), { data } = await seen(tileSvg(job, it, { bleed: 0, mirror: false }), SEEN, SEEN), count = new Map<string, number>(); for (let i = 0; i < data.length; i += 4) { const hex = data[i + 3] < 128 ? '' : `#${[0, 1, 2].map(j => data[i + j].toString(16).padStart(2, '0')).join('')}`; count.set(hex, (count.get(hex) ?? 0) + 1); }
      for (const [hex, area] of one) assert.ok(Math.abs(area / 22500 - (count.get(hex) ?? 0) / (SEEN * SEEN)) < 0.012, `${it.m.no} ${hex}: ${area / 22500} and ${(count.get(hex) ?? 0) / (SEEN * SEEN)}`); }
  }
  const spare = colorKey(wall(), wall().prints![0], 'drawn', { each: 1 })!; assert.ok(Math.abs(spare.withSpares - 2) < 1e-9);
  assert.match(listText(wall(), wall().prints![0], { ...ASK, jar: 1e5 }), /own number/); assert.ok(!/jar/i.test(listText(wall(), wall().prints![0], ASK)), 'no amount without a number from the user');
});
const chunks = (png: Uint8Array) => { const v = new DataView(png.buffer, png.byteOffset, png.byteLength), out: { type: string; data: Uint8Array }[] = []; for (let at = 8; at < png.length;) { const long = v.getUint32(at), type = strFromU8(png.subarray(at + 4, at + 8)); assert.equal(v.getUint32(at + 8 + long), crc32(png.subarray(at + 4, at + 8 + long)), type); out.push({ type, data: png.subarray(at + 8, at + 8 + long) }); at += 12 + long; } return out; };
test('a PNG has the size it is printed at, its dots per metre and sRGB', async () => {
  const [made] = (await shopOf(wall(), 'garden', { png: 150 })).files, all = unzipSync(made.data), name = Object.keys(all).find(n => n.endsWith('.png'))!, own = chunks(all[name]), v = new DataView(own[0].data.buffer, own[0].data.byteOffset);
  assert.deepEqual(own.slice(0, 3).map(c => c.type), ['IHDR', 'sRGB', 'pHYs']); assert.equal(own.at(-1)!.type, 'IEND'); assert.deepEqual([v.getUint32(0), v.getUint32(4)], [922, 922], '150 mm and twice 3 mm at 150 dots per inch, each a whole number'); const d = new DataView(own[2].data.buffer, own[2].data.byteOffset); assert.deepEqual([d.getUint32(0), d.getUint32(4), own[2].data[8]], [5906, 5906, 1]);
  const im = await loadImage(Buffer.from(all[name])); assert.equal(im.width, 922); assert.equal(Object.keys(all).filter(n => n.endsWith('.png')).length, itemsOf(wall(), wall().prints![0]).length);
  const rgb = new Uint8Array(3 * 7 * 5).map((_, i) => i * 37 % 256), back = createCanvas(7, 5).getContext('2d'); back.drawImage(await loadImage(Buffer.from(pngOf(rgb, 7, 5, 300))), 0, 0); const px = back.getImageData(0, 0, 7, 5).data; for (let i = 0; i < 35; i++) assert.deepEqual([...px.slice(4 * i, 4 * i + 3)], [...rgb.slice(3 * i, 3 * i + 3)]);
  assert.deepEqual(chunks(tagPng(pngOf(rgb, 7, 5, 300), 600)).map(c => c.type), ['IHDR', 'sRGB', 'pHYs', 'IDAT', 'IEND']);
});
test('a photo is laid on the PNG tiles as on the wall', async () => {
  const c = createCanvas(300, 200), g = c.getContext('2d'); for (const [i, hue] of ['#d02020', '#2040d0', '#20a040', '#f0d020', '#802080', '#10a0a0'].entries()) { g.fillStyle = hue; g.fillRect(i % 3 * 100, Math.floor(i / 3) * 100, 100, 100); } const job = wall({ turnDeg: 10 }, {}, { kind: 'picture', data: `data:image/png;base64,${c.toBuffer('image/png').toString('base64')}`, size: [300, 200] }), p = job.prints![0];
  const all = unzipSync((await shopOf(job, undefined, { png: 150, bleed: 0 })).files[0].data), put = createCanvas(1000, 700).getContext('2d'), w = createCanvas(1000, 700).getContext('2d'); assert.ok(!all['color-key.svg'] && !Object.keys(all).some(n => n.startsWith('svg/')));
  w.save(); w.beginPath(); for (const it of itemsOf(job, p)) for (const t of it.m.tiles) { const o = t.d.piece.shape.outer; o.forEach(([x, y], i) => i ? w.lineTo(x, 700 - y) : w.moveTo(x, 700 - y)); w.closePath(); } w.clip(); w.translate(400, 700 - 280); w.rotate(-10 * Math.PI / 180); w.drawImage(c, -300, -200, 600, 400); w.restore();
  for (const it of itemsOf(job, p)) { const im = await loadImage(Buffer.from(all[`png-150/${it.m.no}.png`])); for (const t of it.m.tiles) { const { back } = tileFace(t.d), o = t.d.piece.shape.outer; put.save(); put.beginPath(); o.forEach(([x, y], i) => i ? put.lineTo(x, 700 - y) : put.moveTo(x, 700 - y)); put.closePath(); put.clip(); put.drawImage(im, back[4], 700 - back[5] - 150, 150, 150); put.restore(); } }
  const off = differ(w.getImageData(0, 0, 1000, 700).data, put.getImageData(0, 0, 1000, 700).data); assert.ok(off < 0.006, `${off}`);
  assert.match(noColors(job, p)!, /halftones/); assert.match(canSvg(job, p)!, /PNG/); assert.throws(() => shopFiles(job, p, { ...ASK, svg: false, films: FILMS_START }), /no plain colors/);
});
test('what cannot be taken apart is said, and the drawing still goes along as SVG', async () => {
  for (const [body, says] of [['<defs><linearGradient id="g"/></defs><rect width="60" height="40" fill="url(#g)"/>', /gradient/], ['<text x="3" y="9">Hi</text>', /lettering/], ['<rect width="9" height="9" opacity=".5"/>', /see through/], ['<g filter="url(#f)"><rect width="9" height="9"/></g>', /filter/]] as [string, RegExp][]) {
    const job = wall({}, {}, { data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40">${body}</svg>` }), p = job.prints![0]; assert.match(noColors(job, p)!, says); assert.equal(colorKey(job, p), null); assert.match(askTrouble(job, p, { ...ASK, films: FILMS_START })!, says); const files = shopFiles(job, p, ASK); assert.ok(files.some(f => f.name.startsWith('svg/') && String(f.data).includes(body))); if (body.includes('opacity')) { const png = Object.entries(unzipSync((await shopOf(job, p.id, { png: 150, bleed: 0 })).files[0].data)).filter(([n]) => n.endsWith('.png')), alpha = new Set<number>(); for (const [, d] of png) { const { data } = await seen2(d); for (let i = 3; i < data.length; i += 4) alpha.add(data[i]); } assert.ok(alpha.has(0) && alpha.has(128), 'half clear, as drawn'); } else await assert.rejects(shopOf(job, p.id, { png: 150 }), /on screen/);
  }
});
test('the same job gives the same bytes, and the list has every tile, its spares and what is unproven', async () => {
  const job = patterned('star-and-cross', true), id = job.prints![0].id, call = { svg: true, png: 150, films: { way: 'overprint' as const, overlap: 0.2 }, spares_percent: 10, jar_covers: 50000 }, a = await shopOf(job, id, call), b = await shopOf(job, id, call); assert.equal(a.files.length, 1); assert.deepEqual(a.files[0].data, b.files[0].data);
  const all = unzipSync(a.files[0].data), list = strFromU8(all['list.txt']), key = colorKey(job, job.prints![0])!; assert.match(list, /Unproven/); assert.match(list, /No CMYK conversion was made/); assert.match(list, /\d+ and \d+ spares?\)/); assert.match(list, /0\.2 mm over/); assert.match(list, /own number/); for (const it of itemsOf(job, job.prints![0])) assert.ok(list.includes(`\n${it.m.no}   `) && all[`svg/${it.m.no}.svg`] && all[`png-150/${it.m.no}.png`]);
  const films = Object.keys(all).filter(n => n.startsWith('films/')); assert.ok(films.length < 3 * key.colors.length && key.colors.every(c => films.some(n => n.includes(c.hex.slice(1))))); for (const n of films) assert.match(strFromU8(all[n]), /#000000/, 'no empty film'); assert.ok(all['color-key.svg'] && all['test-tile.svg'] && all['map-field.svg']); assert.equal((strFromU8(all['test-tile.svg']).match(/<rect/g) ?? []).length, key.colors.length); assert.ok(zip([]).length); assert.match(shopLine(job, job.prints![0], { ...shopStart(job, job.prints![0]), films: FILMS_START }), /films for \d colors/);
});
test('the sheets take spares, a color key and a test tile', () => {
  const job = wall(), p = job.prints![0], made = madeFor(job, p), ask = { ...SHEET_START, spares: { percent: 10 }, key: true }; assert.equal(sheetsFor(made, ask).placed.length, 2 * made.length, 'one of each, rounded up'); const html = sheetsHtml(job, p, ask); assert.match(html, />Colors</); assert.match(html, /Test tile/); assert.equal(html, sheetsHtml(job, p, ask)); assert.match(sheetLine(job, p, ask), /\d+ spares.*2 pages with the colors and a test tile/); assert.ok(!/>Colors</.test(sheetsHtml(job, p, SHEET_START)));
});
test('stone is painted for each tile, mirrored where asked, and has no films', async () => {
  const job = readJob(readFileSync(new URL('../samples/mural-wall.json', import.meta.url), 'utf8')), r = printInstead(job, 'frame', {}), p = r.job.prints!.find(p => p.id === r.print)!, ask = { ...ASK, svg: false, png: 150 }, [a, b] = [ask, { ...ask, mirror: true }].map(q => paintStone(rasters(r.job, p, q)[3], 150)), [x, y] = [await seen2(a), await seen2(b)]; assert.equal(x.w, y.w);
  const back = new Uint8ClampedArray(x.data.length); for (let i = 0; i < x.h; i++) for (let k = 0; k < x.w; k++) for (let j = 0; j < 4; j++) back[4 * (i * x.w + x.w - 1 - k) + j] = y.data[4 * (i * x.w + k) + j]; assert.ok(differ(x.data, back) < 0.01, 'the mirrored one is the same tile'); assert.ok(differ(x.data, y.data) > 0.02); assert.match(noColors(r.job, p)!, /plain colors instead/); assert.match(canSvg(r.job, p)!, /PNG/);
});
test('a tile too large for the dots asked for is refused', () => { const job = wall({}, {}, {}); job.materials.find(m => m.id === 'six')!.size = [800, 800]; assert.throws(() => rasters(job, job.prints![0], { ...ASK, png: 600 }), /fewer dots/); });
