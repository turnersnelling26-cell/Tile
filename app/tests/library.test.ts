import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, writeJob, type Material } from '../src/core/job.ts';
import { suitability } from '../src/core/checks.ts';
import { conflict, copyOf, editMaterial, materialNotes, merge, put, readMaterials, same, writeMaterials } from '../src/core/library.ts';
import { newField, newJob, newMaterial, newSurface, starterMaterials } from '../src/core/starter.ts';
import { inches, parseArea, parseVolume, SQFT_MM2 } from '../src/core/units.ts';
import { addSettingFields } from './upgrade.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';

const near = (a: number, b: number, tolerance: number) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const checked = (more: Partial<Material> = {}): Material => ({ ...newMaterial('tile'), source: 'Measured by the installer', verified: true, ...more });

test('a library saves and reopens identically, and a job can be read as one', () => {
  const list = [checked({ name: 'Real tile', price: { amount: 4.99, per: 'sqft' } }), newMaterial('grout')], text = writeMaterials(list);
  assert.deepEqual(readMaterials(text), list);
  assert.equal(writeMaterials(readMaterials(text)), text);
  assert.deepEqual(readMaterials(writeJob(backsplash())), backsplash().materials);
  assert.throws(() => readMaterials('{'), /not valid JSON/);
  assert.throws(() => readMaterials('{"kind":"photo"}'), /kind/);
  assert.throws(() => readMaterials(text.replace('"maker"', '"brand"')), /not a known field/);
  assert.throws(() => readMaterials(JSON.stringify({ kind: 'tile-materials', schemaVersion: 99, materials: [] })), /newer version/);
  assert.throws(() => writeMaterials([list[0], list[0]]), /used twice/);
  assert.throws(() => writeMaterials([{ ...list[0], size: [0, 100] }]), /size/);
});

test('a job saved by the second version opens with nothing lost', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v2.json', import.meta.url), 'utf8')), job = readJob(JSON.stringify(old));
  assert.equal(old.schemaVersion, 2);
  const { schemaVersion, currency, surfaces, materials, ...rest } = job, { schemaVersion: _, surfaces: s2, materials: m2, ...before } = addSettingFields(old);
  assert.deepEqual(rest, { ...before, rules: { ...before.rules, minFall: 2, cutGap: 6.35, cutMargin: 12.7 } });
  assert.deepEqual(surfaces.map(({ wet, outdoors, ...s }) => s), s2);
  assert.deepEqual(materials.map(({ maker, pack, price, veins, relief, ...m }) => m), m2);
  assert.deepEqual(materials.map(m => m.pack.kind).filter(k => k === 'bag').length, 3); // the three grouts
});

test('a job saved by the third version opens with nothing lost, and its tiles still look flat', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v3.json', import.meta.url), 'utf8')), job = readJob(JSON.stringify(old));
  assert.equal(old.schemaVersion, 3);
  const { schemaVersion, materials, ...rest } = job, { schemaVersion: _, materials: m3, ...before } = addSettingFields(old);
  assert.deepEqual(rest, { ...before, rules: { ...before.rules, minFall: 2, cutGap: 6.35, cutMargin: 12.7 } });
  assert.deepEqual(materials.map(({ veins, relief, ...m }) => (assert.deepEqual([veins.amount, veins.clouds, relief.height], [0, 0, 0]), m)), m3);
  // A library file of that version, too.
  assert.deepEqual(readMaterials(JSON.stringify({ kind: 'tile-materials', schemaVersion: 3, materials: old.materials })), materials);
});

test('changing a checked value asks for it to be checked again; changing the price does not', () => {
  const m = checked();
  assert.ok(editMaterial(m, { name: 'Other', price: { amount: 3, per: 'piece' }, color: '#000000' }).verified);
  assert.ok(!editMaterial(m, { size: [300, 300] }).verified);
  assert.ok(!editMaterial(m, { floors: 'yes' }).verified);
  assert.ok(!editMaterial(m, { source: '' }).verified, 'nothing to check against');
  assert.ok(!editMaterial(newMaterial('tile'), { verified: true }).verified, 'still the placeholder source');
  assert.deepEqual(editMaterial(checked({ size: [50, 80] }), { shape: 'hexagon' }).size, [50, 50]);
});

test('a change that would break a layer is refused with the reason', () => {
  const job = backsplash(), tile = job.materials.find(m => m.id === 'white-gloss-3x6')!;
  assert.match(conflict(job, { ...tile, shape: 'hexagon' })!, /White running bond.*running bond pattern/);
  assert.match(conflict(job, { ...newMaterial('grout'), id: tile.id })!, /as its tile/);
  assert.match(conflict(job, { ...tile, id: 'grout-grey' })!, /as its grout/);
  assert.equal(conflict(job, { ...tile, size: [100, 100] }), null);
  readJob(writeJob({ ...job, materials: put(job.materials, { ...tile, size: [100, 100] }) }));
});

test('adding from a file never replaces a product that is already there', () => {
  const [a, b] = starterMaterials(), mine = { ...a, name: 'My version' };
  const list = merge([mine], [a, b]);
  assert.deepEqual(list.slice(0, 1), [mine]);
  assert.deepEqual(list.map(m => m.name), ['My version', a.name, b.name]);
  assert.equal(new Set(list.map(m => m.id)).size, 3);
  assert.deepEqual(merge(list, [a, b, mine]), list, 'adding the same file twice changes nothing');
  assert.ok(!same(a, copyOf(a)));
});

test('area and volume are read the way boxes and data sheets print them', () => {
  assert.equal(parseArea('10.76 sq ft', 'mm'), parseArea('10.76', 'in'));
  near(parseArea('1 m²', 'in')!, 1e6, 0);
  near(parseArea('12.5 SF', 'mm')! / SQFT_MM2, 12.5, 1e-9);
  near(parseArea('1.2', 'mm')!, 1.2e6, 1e-6);
  near(parseVolume('1 cu ft')!, 28.316847, 1e-6);
  near(parseVolume('1 gal')!, 3.785412, 1e-6);
  near(parseVolume('500 ml')!, 0.5, 0);
  for (const bad of ['', 'ten', '3 kg', '-1']) { assert.equal(parseVolume(bad), null, bad); assert.equal(parseArea(bad, 'in'), null, bad); }
});

test('a box that cannot hold what it says is questioned', () => {
  // Eight 12 x 12 tiles are 8 sq ft.
  const box = (area: string) => materialNotes(checked({ size: [inches(12), inches(12)], pack: { kind: 'box', pieces: 8, area: parseArea(area, 'in'), litres: null } }), 'in');
  assert.deepEqual(box('8'), []);
  assert.match(box('16').join(), /8 pieces of this size make 8\.00 sq ft.*16\.00 sq ft/);
  assert.match(materialNotes(newMaterial('tile'), 'in').join(), /where these values come from/);
});

test('a tile marked unsuitable on a shower floor is reported', () => {
  const job = newJob('s', 'Shower', 'in'), floor = { ...newSurface('pan', 'Shower floor', 'floor', 900, 900), wet: true };
  job.surfaces = [floor, newSurface('hall', 'Hall wall', 'wall', 900, 900)];
  job.layers = [newField('a', 'A', 'pan'), newField('b', 'B', 'hall')];
  const answers = (more: Partial<Material>) => { job.materials = job.materials.map(m => m.id === 'white-gloss-3x6' ? { ...m, ...more } : m.type === 'grout' ? { ...m, wetAreas: 'yes' } : m); return suitability(job, 'pan'); };
  assert.deepEqual(answers({ floors: 'yes', wetAreas: 'no' }).map(s => [s.unsuitable, s.text]), [[true, 'White gloss 3 x 6 is marked as not suitable for wet areas.']]);
  assert.deepEqual(answers({ floors: 'no', wetAreas: 'yes' }).map(s => s.text), ['White gloss 3 x 6 is marked as not suitable for floors.']);
  assert.deepEqual(answers({ floors: 'unknown', wetAreas: 'yes' }).map(s => s.unsuitable), [false]);
  assert.deepEqual(answers({ floors: 'yes', wetAreas: 'yes' }), []);
  assert.deepEqual(suitability(job, 'hall'), [], 'a dry wall needs none of them');
  job.surfaces[0] = { ...floor, outdoors: true };
  assert.equal(suitability(job, 'pan').length, 2, 'tile and grout both have to stand the weather');
});
