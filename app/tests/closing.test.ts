// The closing file: what is still missing, which system warranty the products are on the list of, and that nothing is said that was not recorded.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { openChoice, addChoice } from '../src/core/choices.ts';
import { readCatalog } from '../src/core/catalog.ts';
import { GROUT_CARE, riadKind } from '../src/core/careGrout.ts';
import { careOf, closingPoints, withLot } from '../src/core/closing.ts';
import { readJob, SCHEMA_VERSION, siteWithout, withoutMaterial, writeJob, type Job, type Site } from '../src/core/job.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { describeChanges } from '../src/core/changes.ts';
import { FormatError } from '../src/core/schema.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { usedIn, warranties, WARRANTIES, warrantyWords } from '../src/core/warranty.ts';
import { closingHtml } from '../src/share/closing.ts';

const catalog = joinCatalog(readdirSync(new URL('../src/catalog/', import.meta.url)).map(f => readCatalog(JSON.parse(readFileSync(new URL(`../src/catalog/${f}`, import.meta.url), 'utf8')))));
const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const put = (job: Job, id: string, replace: string): Job => { const p = catalog.products.find(p => p.id === id)!; assert.ok(p, id); return useProduct(job, catalog, p, p.items[0], { replace }).job; };
const record = (job: Job, site: Partial<Site>): Job => readJob(writeJob({ ...job, site: { ...job.site, ...site } }));
/** A dry floor of one tile, with mortar and grout of the catalog. */
function floor(mortar: string, grout: string): Job {
  const job = newJob('j', 'J', 'in'); job.materials.push({ ...newMaterial('tile'), id: 't', name: 'White' }, { ...newMaterial('mortar'), id: 'm', name: 'Mortar' });
  job.surfaces = [newSurface('floor', 'Floor', 'floor', 2000, 3000)]; job.layers = [{ ...newField('f', 'Field', 'floor', 't'), mortar: 'm' }];
  return put(put(job, mortar, 'm'), grout, job.layers[0].grout);
}
const verdict = (job: Job) => warranties(job, catalog).map(j => [j.doc.id, j.fits]);

test('every product a warranty names is in the catalog, under its maker', () => {
  for (const w of WARRANTIES) { assert.match(w.url, /^https:\/\//); for (const id of Object.values(w.lists).flat()) { const p = catalog.products.find(p => p.id === id); assert.ok(p, `${w.id}: ${id}`); assert.equal(p.maker, w.maker, id); } }
});

test('a warranty holds only while mortar and grout are both on its list', () => {
  assert.deepEqual(verdict(floor('laticrete-254-platinum', 'laticrete-permacolor')), [['laticrete-25', true]]);
  const cheaper = warranties(floor('laticrete-253-gold', 'laticrete-permacolor'), catalog); assert.deepEqual([cheaper[0].doc.id, cheaper[0].fits], ['laticrete-25', false]); assert.match(warrantyWords(cheaper[0]), /^Not on its list: 253 Gold/i);
  const mixed = warranties(floor('laticrete-254-platinum', 'custom-prism'), catalog); assert.equal(mixed.length, 1, 'a grout alone is no system'); assert.equal(mixed[0].fits, false); assert.match(warrantyWords(mixed[0]), /^From another maker: Prism/);
  // Custom: the same grout with a better mortar is for life, with a plain one for ten years.
  assert.deepEqual(verdict(floor('custom-megalite', 'custom-prism')), [['custom-residential', true]]);
  assert.deepEqual(verdict(floor('custom-prolite', 'custom-prism')), [['custom-10', true]]);
  assert.deepEqual(verdict(floor('custom-megalite', 'custom-prism-scg')), [['custom-residential', true]], 'only the list of 2024 has it');
  assert.deepEqual(verdict(floor('custom-prolite', 'custom-prism-scg')).map(x => x[1]), [false]);
  assert.deepEqual(verdict(floor('mapei-ultraflex-lft', 'mapei-ultracolor-plus-fa')), [['mapei-lifetime', true]]);
  assert.deepEqual(verdict(floor('mapei-ultraflex-1', 'mapei-ultracolor-plus-fa')), [['mapei-lifetime', false]]);
  const plain = newJob('p', 'P', 'in'); plain.materials.push({ ...newMaterial('tile'), id: 't' }); plain.surfaces = [newSurface('floor', 'Floor', 'floor', 2000, 3000)]; plain.layers = [newField('f', 'Field', 'floor', 't')]; assert.deepEqual(verdict(plain), []);
});

test('a shower built from one system: Schluter’s stands with any grout, and falls with another maker’s membrane', () => {
  const job = sample('hill-country-shower'), [own] = warranties(job, catalog); assert.deepEqual([own.doc.id, own.fits], ['schluter-shower', true]); assert.match(warrantyWords(own), /ask: SpeedSlope/);
  const wet = usedIn(job).find(m => m.product === 'schluter-kerdi')!, swapped = warranties(put(job, 'laticrete-hydro-ban', wet.id), catalog).find(j => j.doc.id === 'schluter-shower')!; assert.equal(swapped.fits, false); assert.match(warrantyWords(swapped), /From another maker: HYDRO BAN/);
  const lat = assemble(job, catalog, { ...startBuild(job), system: 'laticrete', grout: 'laticrete', picks: [], skip: [] }).job, j = warranties(lat, catalog).find(x => x.doc.id === 'laticrete-25')!; assert.ok(j, 'LATICRETE is found'); assert.equal(j.layers.some(l => l.maker === 'Schluter' && l.state === 'listed'), false);
});

test('what is missing goes away as it is recorded, and a test that lost water stays open until one holds', () => {
  let job = sample('hill-country-shower'); const open = () => closingPoints(job).filter(p => !p.done).map(p => p.id);
  assert.deepEqual(open(), ['lots', 'test', 'photo-wet', 'photo-end', 'spare', 'finished']);
  let site = job.site; for (const m of usedIn(job)) site = withLot(site, m.id, ` LOT-${m.id} `, taken => `lot-${taken.length + 1}`); job = record(job, site); assert.ok(!open().includes('lots')); assert.equal(job.site.lots[0].lot.trim(), job.site.lots[0].lot);
  const first = usedIn(job)[0].id; assert.equal(withLot(job.site, first, '', () => 'x').lots.length, job.site.lots.length - 1);
  const t = { surface: null, hours: 24, by: 'Sam', note: '' }; job = record(job, { tests: [{ ...t, id: 'a', on: '2026-12-02', tight: false }] }); assert.ok(open().includes('test'));
  job = record(job, { tests: [{ ...t, id: 'b', on: '2026-12-04', tight: true }, ...job.site.tests!] }); assert.ok(!open().includes('test'), 'the later one counts, whatever their order');
  job = record(job, { photos: [{ id: 'p', surface: null, on: '2026-12-01', note: 'Corner', width: 1, height: 1, jpeg: 'data:image/jpeg;base64,/9j/4AAQ', stage: 'waterproofing' }], spare: [{ id: 's', material: first, amount: '6 pieces', note: 'Garage' }], closing: { finished: '2026-12-20', promise: 'Two years on my work.' } }); assert.deepEqual(open(), ['photo-end']);
  const html = closingHtml(job, catalog, 'today'); for (const w of ['LOT-', '6 pieces', 'Garage', 'It lost water', 'The water level held', 'Two years on my work.', 'December 20, 2026', 'Corner', 'data-warranty="schluter-shower"', 'Only Schluter decides']) assert.ok(html.includes(w), w);
  const bare = closingHtml(sample('hill-country-shower'), catalog, 'today'); assert.match(bare, /No water test is recorded/); assert.match(bare, /not written down/); assert.ok(!/Finished on|The water level held/.test(bare));
});

test('a warranty the products are not on the list of is not put before the client', () => {
  const html = closingHtml(floor('laticrete-253-gold', 'laticrete-permacolor'), catalog, 'today'); assert.ok(!html.includes('25 Year System')); assert.match(html, /No system warranty of a single maker is named here/); assert.ok(!html.includes('Water test'), 'a dry floor has none');
});

test('care follows what is laid: vinegar is only a matter for stone, and the maker decides about sealing', () => {
  const stone = careOf(sample('entryway'), catalog), fired = careOf(floor('laticrete-254-platinum', 'laticrete-permacolor'), catalog);
  assert.ok(stone.some(c => c.never.some(n => n.includes('vinegar')))); assert.ok(!fired.some(c => c.never.some(n => n.includes('vinegar')))); assert.deepEqual(fired.map(c => c.what.split(':')[0]), ['Tile', 'Grout']); assert.match(fired[1].seal, /does not need to be sealed/); assert.ok(fired[1].source?.url);
  assert.match(careOf(floor('custom-megalite', 'custom-polyblend-plus-sanded'), catalog)[1].seal, /A sealer is a choice/);
});

test('the record keeps with its surfaces and materials, in every design, and older files open', () => {
  const job = record(sample('hill-country-shower'), { tests: [{ id: 'a', surface: sample('hill-country-shower').surfaces[0].id, on: '2026-12-02', hours: 24, tight: true, by: '', note: '' }], spare: [{ id: 's', material: usedIn(sample('hill-country-shower'))[0].id, amount: '1 box', note: '' }], closing: { finished: '2026-12-20', promise: '' } });
  assert.deepEqual(siteWithout(job.site, [job.surfaces[0]]).tests!.map(t => [t.surface, t.note]), [[null, `(was: ${job.surfaces[0].name})`]]); assert.deepEqual(withoutMaterial(job, job.site.spare![0].material).site!.spare, []);
  const two = addChoice(job, 'Other'), back = openChoice(two, two.choices!.find(c => c.id !== two.openChoice)!.id); assert.deepEqual([back.site.tests, back.site.spare, back.site.closing], [job.site.tests, job.site.spare, job.site.closing]);
  assert.ok(describeChanges(sample('hill-country-shower'), job).some(x => /water tests changed/.test(x)));
  assert.throws(() => record(job, { spare: [{ id: 's', material: 'nothing', amount: '1', note: '' }] }), FormatError); assert.throws(() => record(job, { tests: [{ ...job.site.tests![0], surface: 'nowhere' }] }), FormatError);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v40.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 40); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('grout and Riad’s own tile are kept clean as their makers say, each with its page', () => {
  for (const c of GROUT_CARE) { assert.match(c.source.url, /^https:\/\//); assert.ok(c.clean.length); for (const id of c.of) assert.ok(catalog.products.some(p => p.id === id), id); }
  const of = (grout: string) => careOf(floor('laticrete-254-platinum', grout), catalog).at(-1)!, epoxy = of('laticrete-spectralock-pro'), plain = of('laticrete-permacolor');
  assert.match(epoxy.clean.join(' '), /neutral soap/); assert.match(epoxy.never.join(' '), /Enzymatic/); assert.match(epoxy.seal, /never needs/); assert.match(plain.seal, /does not need to be sealed.*still recommends/); assert.match(plain.never.join(' '), /Acid/);
  // A maker whose pages could not be read is not given another one's advice.
  assert.match(of('mapei-keracolor-u').clean.join(' '), /Ask its maker/);
  const kinds = new Map(catalog.products.filter(p => p.maker === 'Riad Tile').map(p => [p.name, riadKind(p)])); assert.equal(kinds.get('New Wave, glazed zellige'), 'glazed'); assert.equal(kinds.get('New Wave, unglazed zellige'), 'bare'); assert.equal(kinds.get('Solid Cement, matte'), 'cement'); assert.equal(kinds.get('Formed Ceramic, gloss'), null);
  const laid = (id: string) => careOf(put(floor('laticrete-254-platinum', 'bostik-trucolor'), id, floor('laticrete-254-platinum', 'bostik-trucolor').layers.find(l => l.type === 'field')!.material), catalog), cement = laid('riad-solid-cement-matte'), zellige = laid('riad-new-wave-glazed-zellige');
  assert.equal(cement[0].what, 'Cement tile and terrazzo'); assert.match(cement[0].seal, /before grouting and once after/); assert.match(cement.at(-1)!.clean.join(' '), /beside them must not have/); assert.equal(zellige[0].what, 'Glazed zellige'); assert.doesNotMatch(zellige.at(-1)!.clean.join(' '), /beside them/);
});
