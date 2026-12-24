// The catalog of real products: nothing in it without its source, and what goes from it into a job, worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { areaMm2, faults, lengthMm, readCatalog, type CatalogFile, type Product } from '../src/core/catalog.ts';
import { describeChanges } from '../src/core/changes.ts';
import { findings } from '../src/core/findings.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { editMaterial } from '../src/core/library.ts';
import { asMaterial, coverageChoices, enoughFor, findProducts, joinCatalog, materialType, SHELVES, useProduct } from '../src/core/products.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { buyingCsv, buyingTable } from '../src/install/buying.ts';
import { catalog } from '../server/catalog.ts';
import { addParts } from './upgrade.ts';

const FOLDER = new URL('../src/catalog/', import.meta.url), pack = (kind: string, more = {}) => ({ kind, pieces: null, area: null, litres: null, kg: null, ...more });
const base = { body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [], facts: [], goesWith: [] };
/** Made up for these tests, and nowhere else. */
const made = (): CatalogFile => readCatalog({ kind: 'tile-catalog', sources: [{ id: 'sheet', title: 'Data sheet', url: 'https://example.com/a.pdf', by: 'maker', dated: '2025-01', read: '2026-12-24' }], products: [
  { ...base, id: 'test-wall', maker: 'Testco', name: 'Plain Wall', kind: 'tile', about: 'A wall tile.', body: 'ceramic', shape: 'rectangle', face: 'gloss', wet: 'yes', floors: 'no', proof: [{ source: 'sheet', page: '2', says: 'interior walls and showers, not floors', for: ['sku', 'size', 'thickness', 'pack', 'wet', 'floors'] }],
    items: [{ sku: 'PW-36 W', seen: 'PW-36 W White', name: 'White, 3 x 6', color: '#f4f4f0', size: ['6 in', '3 in'], thickness: '5/16 in', pack: pack('box', { pieces: 80, area: '10 sqft' }) }, { sku: 'PW-1224 S', seen: 'PW-1224 S Sand', name: 'Sand, 12 x 24', color: '#d8c7a5', size: ['24 in', '12 in'], thickness: null, pack: pack('box') }] },
  { ...base, id: 'test-set', maker: 'Testco', name: 'Big Set', kind: 'mortar', about: 'A mortar.', wet: 'yes', coverage: [{ how: '1/4 in square-notch trowel', least: '60 sqft', most: '70 sqft' }, { how: '1/2 in square-notch trowel', least: '40 sqft', most: '47 sqft' }],
    proof: [{ source: 'sheet', page: '', says: '40 to 47 sq ft', for: ['sku', 'pack', 'coverage', 'wet'] }], items: [{ sku: '777', seen: 'Item 777', name: 'Grey', color: null, size: null, thickness: null, pack: pack('bag', { kg: 22.7 }) }] },
  { ...base, id: 'test-fill', maker: 'Testco', name: 'Thin Grout', kind: 'grout', about: 'A grout.', joint: ['1/16 in', '1/8 in'], proof: [{ source: 'sheet', page: '', says: 'joints 1/16 to 1/8', for: ['sku', 'joint'] }], items: [{ sku: 'TG 09', seen: 'TG 09', name: 'Bone', color: '#d9d0bf', size: null, thickness: null, pack: pack('bag') }] },
  { ...base, id: 'test-edge', maker: 'Testco', name: 'Edge', kind: 'edge-profile', about: 'A trim.', proof: [{ source: 'sheet', page: '9', says: 'E 80, E 100', for: ['sku', 'size', 'thickness'] }],
    items: ['80', '100'].map(h => ({ sku: `E ${h} S`, seen: `E ${h} + color*; S Silver`, name: 'Silver', color: '#c0c0c0', size: ['2.5 m', '9 mm'], thickness: `${+h / 10} mm`, pack: pack('piece') })) },
  { ...base, id: 'test-board', maker: 'Boardco', name: 'Foam Board', kind: 'board', about: 'A board.', proof: [{ source: 'sheet', page: '9', says: '48 x 64', for: ['sku', 'size'] }], items: [{ sku: 'FB1', seen: 'FB1', name: '1/2 in', color: null, size: ['64 in', '48 in'], thickness: null, pack: pack('piece') }] },
] });
const shelf = () => joinCatalog([made()]), get = (id: string, n = 0) => { const p = shelf().products.find(x => x.id === id)!; return [p, p.items[n]] as const; };
/** A wall of 10 x 5 ft, which is 50 sq ft. */
const wall = (): Job => { const j = newJob('w', 'W', 'in'); j.surfaces = [newSurface('wall', 'Wall', 'wall', inches(120), inches(60))]; j.layers = [newField('f', 'Field', 'wall')]; return j; };

test('every file of the catalog shows where each number, size, coverage and limit was read', () => {
  const files = readdirSync(FOLDER).filter(f => f.endsWith('.json')), ids = new Set<string>(), sources = new Map<string, string>();
  assert.ok(files.length >= 4, 'the catalog has its files');
  for (const name of files) {
    const f = readCatalog(JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8')));
    assert.deepEqual(faults(f), [], name);
    for (const p of f.products) { assert.ok(!ids.has(p.id), `${p.id} is in two files`); ids.add(p.id); }
    for (const s of f.sources) { assert.equal(sources.get(s.id) ?? s.url, s.url, `source ${s.id} means two things`); sources.set(s.id, s.url); }
  }
  // Every kind has a shelf, or nobody would find it.
  for (const p of catalog().products) assert.ok(SHELVES.some(s => s.kinds.includes(p.kind)), p.kind);
});

test('a file that claims something without its source is refused', () => {
  const broken = (change: (p: Product, f: CatalogFile) => void, at = 0) => { const f = made(); change(f.products[at], f); return faults(f).join('\n'); };
  assert.equal(faults(made()).length, 0);
  assert.match(broken(p => { p.items[0].seen = ''; }), /"seen" is empty/);
  assert.match(broken(p => { p.items[0].sku = 'PW-37 W'; }), /PW-37 W: its number is not in what was copied/);
  assert.match(broken(p => { p.proof[0].for = ['size', 'thickness', 'pack', 'wet', 'floors']; }), /states sku but no proof/);
  assert.match(broken(p => { p.dcof = 0.42; }), /states dcof but no proof.*\n.*does not say 0\.42/);
  assert.match(broken(p => { p.dcof = 0.42; p.proof[0].for.push('dcof'); }), /the proof for its DCOF does not say 0\.42/);
  assert.equal(broken(p => { p.dcof = 0.42; p.proof.push({ source: 'sheet', page: '', says: 'DCOF wet > .42', for: ['dcof'] }); }), '');
  assert.match(broken(p => { p.exterior = 'yes'; }), /states exterior but no proof/);
  assert.match(broken(p => { p.proof[0].for = ['sku', 'pack', 'wet']; }, 1), /states coverage but no proof/);
  assert.match(broken(p => { p.proof[0].source = 'elsewhere'; }), /unknown source/);
  assert.match(broken((_, f) => { f.products[2].items[0].sku = '777'; f.products[2].items[0].seen = '777'; }), /777 is also listed under test-set/);
  for (const size of ['12', '12 x 24', 'about 3 in']) assert.throws(() => { const f = made() as any; f.products[0].items[0].size = [size, '3 in']; readCatalog(f); }, /not a length/);
});

test('sizes are read as they are printed', () => {
  assert.equal(lengthMm(`8' 2-1/2"`), 2501.9); assert.equal(lengthMm('98-1/2 in'), 2501.9); assert.equal(lengthMm('2.5 m'), 2500); assert.equal(lengthMm('12.5 mm'), 12.5); assert.ok(Math.abs(lengthMm('8 mil') - 0.2032) < 1e-9);
  assert.equal(areaMm2('323 sqft'), 323 * 304.8 ** 2); assert.equal(areaMm2('5 m2'), 5e6);
});

test('products are found by words, size, number, use and height', () => {
  const find = (q: Parameters<typeof findProducts>[1]) => findProducts(shelf(), q).map(f => `${f.product.id}:${f.items.map(i => i.sku).join(',')}`);
  assert.deepEqual(find({ text: 'white wall' }), ['test-wall:PW-36 W']);
  assert.deepEqual(find({ text: '12 x 24' }), ['test-wall:PW-1224 S']); assert.deepEqual(find({ text: '12x24 sand' }), ['test-wall:PW-1224 S']);
  assert.deepEqual(find({ text: '2 x 24' }), []); // not a part of 12 x 24
  assert.deepEqual(find({ text: 'pw36w' }), ['test-wall:PW-36 W']); assert.deepEqual(find({ text: 'E100S' }), ['test-edge:E 100 S']);
  assert.deepEqual(find({ shelf: 'setting' }), ['test-set:777', 'test-fill:TG 09']); assert.deepEqual(find({ maker: 'Boardco' }), ['test-board:FB1']);
  assert.deepEqual(find({ suits: ['wet'] }), ['test-wall:PW-36 W,PW-1224 S', 'test-set:777']); assert.deepEqual(find({ suits: ['wet', 'floors'] }), []);
  assert.deepEqual(find({ shelf: 'profiles', height: inches(5 / 16) }), ['test-edge:E 80 S']); // 7.94 mm: 8 fits, 10 is more than 2 mm too high
});

test('a tile takes the place of a stand-in, with its own size, number, pack and source', () => {
  const start = wall(), [p, i] = get('test-wall'), { job, id } = useProduct(start, shelf(), p, i, { replace: 'white-gloss-3x6' }), m = job.materials.find(x => x.id === id)!;
  assert.equal(id, 'white-gloss-3x6'); assert.equal(job.materials.length, start.materials.length);
  assert.deepEqual([m.name, m.maker, m.sku, m.size, m.thickness, m.wetAreas, m.floors, m.exterior, m.finish, m.verified, m.pack.pieces, m.price], ['Plain Wall, White, 3 x 6', 'Testco', 'PW-36 W', [152.4, 76.2], 7.9375, 'yes', 'no', 'unknown', 'gloss', false, 80, null]);
  assert.equal(m.source, 'Data sheet (2025-01), page 2, https://example.com/a.pdf, read 2026-12-24');
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.ok(describeChanges(start, job).some(c => c.includes('item number')));
  assert.match(buyingTable(job), /Testco, item PW-36 W/); assert.match(buyingCsv(job), /Plain Wall.*,Testco,PW-36 W,Tile/);
  // Where no thickness was read, that is said.
  const [, sand] = get('test-wall', 1); assert.match(asMaterial(shelf(), p, sand, 'x').source, /no thickness: 5\/16 in is assumed/);
  // Changed to another size, it is not that item any more. Its price and color are the user's to change.
  assert.equal(editMaterial(m, { size: [100, 100] }).sku, undefined); assert.equal(editMaterial(m, { price: { amount: 2, per: 'piece' }, color: '#ffffff' }).sku, 'PW-36 W');
  // A floor is told that its source rules it out.
  const floor = { ...job, surfaces: [{ ...job.surfaces[0], type: 'floor' as const }] }; assert.ok(findings(floor, floor.surfaces[0]).wrong.some(w => /not suitable for floors/.test(w)));
});

test('mortar is counted by the trowel that is chosen, at the low end', () => {
  const [p, i] = get('test-set'), one = useProduct(wall(), shelf(), p, i), open = one.job.materials.find(m => m.id === one.id)!;
  assert.equal(open.pack.area, null); // two trowels, so none is assumed
  assert.throws(() => useProduct(wall(), shelf(), p, i, { coverage: 'a comb' }), /It has: 1\/4 in square-notch trowel; 1\/2 in/);
  const two = useProduct(wall(), shelf(), p, i, { coverage: '1/2 in square-notch trowel' }), job = { ...two.job, layers: two.job.layers.map(l => ({ ...l, mortar: two.id })) }, m = job.materials.find(x => x.id === two.id)!;
  assert.deepEqual([m.pack.area, m.packFor, m.sku], [3716121.6, '1/2 in square-notch trowel', '777']);
  // 50 sq ft less the gap at the edges, plus 10%: 55 at most, and more than 40. Two bags of 40.
  assert.equal(jobTakeoff(job).items.find(x => x.material.id === two.id)!.packs, 2);
  assert.match(buyingTable(job, true), /Coverage for: 1\/2 in square-notch trowel/);
  // The same again is the one that is there.
  assert.equal(useProduct(job, shelf(), p, i, { coverage: '1/2 in square-notch trowel' }).job, job);
});

test('a joint the grout is not made for is a problem', () => {
  const [p, i] = get('test-fill'), { job } = useProduct(wall(), shelf(), p, i, { replace: 'grout-white' }), at = (joint: number) => { const j = { ...job, layers: [{ ...job.layers[0], joint } as FieldLayer] }; return findings(j, j.surfaces[0]).wrong.filter(w => /made for/.test(w)); };
  assert.deepEqual(at(inches(1 / 8)), []); assert.deepEqual(at(inches(1 / 16)), []);
  assert.deepEqual(at(inches(3 / 16)), ['Field: the joint is 3/16 in wide, and Thin Grout, Bone is made for 1/16 in to 1/8 in. Choose another grout, or change the joint.']);
});

test('grout is counted by what one pack fills, worked out from its coverage table', () => {
  const [p, i] = get('test-fill'), item = (kg: number | null) => ({ ...i, pack: { ...i.pack, kg, litres: null } }), said = { ...p, coverage: [{ how: '25 lb bag, 3 x 6 x 1/4 in tile, 1/8 in joint', least: '206 sqft', most: '206 sqft' }] };
  const litres = (q: Product, kg: number | null) => asMaterial(shelf(), { ...q, items: [item(kg)] }, item(kg), 'g').pack.litres;
  // One tile and its joint take 3 1/8 x 6 1/8 in = 19.14 sq in, of which 1.14 is joint, 1/4 in deep: 206 sq ft take 206 x 144 x 1.14 / 19.14 / 4 = 442 cu in = 7.24 litres.
  assert.equal(litres(said, 11.34), 7.2);
  assert.equal(litres(said, 3.63), 2.3); // 8 lb of the same powder: 7.24 x 8 / 25
  assert.equal(litres(said, null), null); assert.equal(litres(p, 11.34), null);
  assert.deepEqual(coverageChoices(said, item(11.34)), []); // no trowel to choose
});

test('a line of coverage only counts for the pack it is about', () => {
  const [p, i] = get('test-set'), line = (how: string, least: string) => ({ how, least, most: least }), pail = (litres: number) => ({ ...i, sku: `P${litres}`, name: `${litres}`, pack: { ...i.pack, kind: 'pail' as const, kg: null, litres } });
  const q: Product = { ...p, kind: 'waterproof-liquid', items: [pail(3.78), pail(13.2)], coverage: [line('1 gal pail, 2 coats', '55 sqft')] }, area = (n: number, x = q) => asMaterial(shelf(), x, x.items[n], 'm').pack.area;
  assert.equal(area(0), Math.round(areaMm2('55 sqft') * 1e3) / 1e3); assert.equal(area(1), null);
  const kit = { ...q, coverage: [line('full kit P13.2', '300 sqft')] };
  assert.equal(area(0, kit), null); assert.equal(area(1, kit), Math.round(areaMm2('300 sqft') * 1e3) / 1e3);
});

test('tile for floors and wet walls is still asked about on a shower floor', () => {
  const [p, i] = get('test-wall'), on = (showerFloor?: 'yes' | 'no') => { const { job } = useProduct(wall(), shelf(), { ...p, floors: 'yes', dcof: 0.5, ...showerFloor ? { showerFloor } : {} }, i, { replace: 'white-gloss-3x6' }), j = { ...job, surfaces: [{ ...job.surfaces[0], type: 'floor' as const, wet: true }] }, f = findings(j, j.surfaces[0]); return [f.wrong, f.unsure].map(l => l.filter(x => /shower floors/.test(x)).length); };
  assert.deepEqual([on('yes'), on('no'), on()], [[0, 0], [1, 0], [0, 1]]);
});

test('a profile that does not go with the thickness of the tile is a problem', () => {
  const [p] = get('test-edge'), said = (thickness: string, how: 'end' | 'edge', product = true) => {
    const { job, id } = useProduct(wall(), shelf(), p, { ...p.items[0], thickness }), f = job.layers[0] as FieldLayer; // the tile is 5/16 in, 7.94 mm
    const materials = product ? job.materials : job.materials.map(({ product: _, ...m }) => m);
    const j: Job = { ...job, materials, ...how === 'end' ? { layers: [{ ...f, trim: { strip: id, shows: 2 } }] } : { surfaces: [{ ...job.surfaces[0], edges: [{ opening: null, side: 0, sealant: null, strips: [id], free: true, against: false, laps: null }] }] } };
    return findings(j, j.surfaces[0]).wrong.filter(w => /thick, so/.test(w));
  };
  for (const how of ['end', 'edge'] as const) {
    assert.deepEqual([said('8 mm', how), said('10 mm', how), said('6 mm', how, false)], [[], [], []]);
    assert.match(said('6 mm', how)[0], /^Edge, Silver is ≈ 1\/4 in high and White gloss 3 x 6 is 5\/16 in thick, so the edge of the tile would stand out above it\. Choose the next height up\.$/);
    assert.match(said('15 mm', how)[0], /the trim would stand out above the tile/);
  }
});

test('what is bought by the piece is a part, with its count and price in the total', () => {
  const [p, i] = get('test-board'), start = wall();
  assert.equal(materialType(p, i), null);
  // 50 sq ft and 10% is 55; a board of 64 x 48 in is 21.33 sq ft: 2.58, so 3.
  assert.equal(enoughFor(start, p, i, ['wall']), 3);
  const { job, part, id } = useProduct(start, shelf(), p, i, { count: 3, note: 'Behind the tile' }); assert.ok(part);
  assert.deepEqual(job.parts, [{ id, name: 'Foam Board, 1/2 in', maker: 'Boardco', sku: 'FB1', product: 'test-board', count: 3, unit: 'piece', note: 'Behind the tile', price: null, source: 'Data sheet (2025-01), page 9, https://example.com/a.pdf, read 2026-12-24', verified: false }]);
  const before = jobTakeoff(start), open = jobTakeoff(job); assert.equal(open.unpriced, before.unpriced + 1);
  const priced = { ...job, parts: [{ ...job.parts[0], price: 21.5 }] }, sum = jobTakeoff(priced); assert.equal(sum.unpriced, before.unpriced); assert.equal(+(sum.total - before.total).toFixed(2), 64.5);
  assert.match(buyingTable(priced), /Foam Board, 1\/2 in, Boardco, item FB1.*3 pieces.*\$64\.50/); assert.match(buyingCsv(priced), /Boardco,FB1,Bought by the piece,3,piece/);
  // Again, with another count: the same line, and the price stays.
  const again = useProduct(priced, shelf(), p, i, { count: 4 }).job; assert.deepEqual([again.parts.length, again.parts[0].count, again.parts[0].price, again.parts[0].note], [1, 4, 21.5, 'Behind the tile']);
  assert.throws(() => useProduct(start, shelf(), p, i, { replace: 'grout-white' }), /bought by the piece/);
  assert.deepEqual(readJob(writeJob(priced)), priced);
});

test('jobs from before have no parts, and stay as they were', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v22.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 22); assert.deepEqual(readJob(JSON.stringify(old)), addParts(old));
});

test('every item of the real catalog can go into a job', () => {
  const c = catalog(), start = wall();
  for (const p of c.products) for (const i of p.items) { const { job, part, id } = useProduct(start, c, p, i); readJob(writeJob(job)); assert.ok(part ? job.parts.some(x => x.id === id) : job.materials.some(x => x.id === id), `${p.id} ${i.sku}`); }
});

test('a whole KERDI shower and a whole DITRA floor can be listed, every line with its item number', () => {
  const c = catalog(), list = (ids: string[]) => ids.reduce((job, id) => { const p = c.products.find(x => x.id === `schluter-${id}`)!; assert.ok(p, id); return useProduct(job, c, p, p.items[0]).job; }, { ...wall(), materials: [], layers: [] } as Job);
  for (const ids of [
    ['kerdi-shower-t', 'kerdi-shower-cb', 'kerdi-board', 'kerdi-board-zt', 'kerdi-board-zs', 'kerdi', 'kerdi-band', 'kerdi-kereck-f', 'kerdi-kers', 'kerdi-seal-ps', 'kerdi-seal-mv', 'kerdi-fix', 'kerdi-drain-flange-kit', 'kerdi-drain-grate-classic', 'kerdi-board-sn', 'kerdi-board-sb', 'all-set', 'jolly-anodized', 'dilex-ahk-anodized', 'kerdi-trowel'],
    ['ditra', 'kerdi-band', 'ditra-heat', 'ditra-heat-cable-120v', 'ditra-heat-thermostats', 'all-set', 'reno-u-anodized', 'reno-t', 'dilex-bwb', 'dilex-ksn-aluminum', 'ditra-trowel'],
  ]) { const { materials, parts } = list(ids), all = [...materials, ...parts]; assert.equal(all.length, ids.length); assert.deepEqual(all.filter(x => !x.sku || !x.product || !x.source).map(x => x.name), []); }
});
