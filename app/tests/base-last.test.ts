// What a contractor's trial of a mudroom found (docs/REVIEWS.md, 27 December): base is set after the floor it stands on, the paper names the slab as what lies under the tile, and a closing file says truly why it names no warranty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { closingOf } from '../src/core/closing.ts';
import { newPlan, planDays } from '../src/core/days.ts';
import type { Job } from '../src/core/job.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { layBase } from '../src/core/wallBase.ts';
import { sheets } from '../src/install/package.ts';
import { rect } from '../src/core/geometry.ts';
import { translator } from '../src/install/spanish.ts';

const catalog = joinCatalog(readdirSync(new URL('../src/catalog/', import.meta.url)).map(f => readCatalog(JSON.parse(readFileSync(new URL(`../src/catalog/${f}`, import.meta.url), 'utf8')))));
const put = (job: Job, id: string, replace: string): Job => { const p = catalog.products.find(p => p.id === id)!; assert.ok(p, id); return useProduct(job, catalog, p, p.items[0], { replace }).job; };
function mudroom(): Job {
  const job = newJob('m', 'Mudroom', 'in'); job.materials.push({ ...newMaterial('tile'), id: 't', name: 'Gray' }, { ...newMaterial('mortar'), id: 'm', name: 'Mortar' });
  job.surfaces = [newSurface('floor', 'Floor', 'floor', 2184, 3200)]; job.layers = [{ ...newField('f', 'Field', 'floor', 't'), mortar: 'm' }]; return put(job, 'schluter-all-set', 'm');
}
const plan = { ...newPlan(), times: [{ task: 'floors' as const, value: 6e6 }, { task: 'walls' as const, value: 1e6 }] };

test('tile base is planned after the floor, waits for its mortar, and is called what it is', () => {
  const floor = mudroom(), tile = floor.materials.find(m => m.id === 't')!; if (tile.type !== 'tile') throw new Error('no tile');
  const job = layBase(floor, { floor: 'floor', tile, high: 76 }).job, steps = planDays(job, plan).steps, at = (task: string) => steps.findIndex(s => s.task === task);
  assert.ok(at('floors') >= 0 && at('floors') < at('walls') && at('walls') < at('grout'), steps.map(s => s.task).join()); assert.equal(steps[at('walls')].name, 'Set tile base'); assert.ok(steps[at('walls')].after.some(w => /before anyone kneels/.test(w.what)));
  // With a tiled wall as well, walls go first as before: the base is only a part of them.
  const more: Job = { ...job, surfaces: [...job.surfaces, newSurface('w', 'Wall', 'wall', 1000, 1000)], layers: [...job.layers, { ...newField('wf', 'Wall tile', 'w', 't'), mortar: job.layers[0].mortar }] }, names = planDays(more, plan).steps; assert.ok(names.findIndex(s => s.task === 'walls') < names.findIndex(s => s.task === 'floors')); assert.ok(names.some(s => s.name === 'Set wall tile'));
});

test('in Spanish the slab lies under the tile and is not a baseboard', () => { const es = translator(mudroom()); assert.equal(es('Floor under the tile'), 'Piso debajo del azulejo'); assert.equal(es('Set tile base'), 'Poner el zócalo de azulejo'); assert.equal(es('Floor tile, before anyone kneels on it'), 'Azulejo del piso, antes de arrodillarse sobre él'); });

test('a closing file without a warranty names what is there of the makers it knows', () => {
  const c = closingOf(put({ ...mudroom() }, 'bostik-trucolor', mudroom().layers[0].grout), catalog); assert.equal(c.warranties.length, 0); assert.match(c.none, /what is in this job from them \(ALL-SET\).*ask the maker/); assert.doesNotMatch(c.none, /has no mortar/);
  const bare = closingOf({ ...mudroom(), materials: mudroom().materials.map(m => m.type === 'mortar' ? { ...m, product: undefined, maker: '' } : m) } as Job, catalog); assert.match(bare.none, /no mortar or waterproofing of theirs/);
});

test('the setter reads on the sheet of the floor that nobody has said how it falls to its drain, in Spanish too', () => {
  const dry = mudroom(), job: Job = { ...dry, surfaces: dry.surfaces.map(s => ({ ...s, openings: [{ id: 'drain', name: 'Floor drain', type: 'drain' as const, outline: rect(1000, 1500, 102, 102) }] })) };
  const said = sheets(job)[0].problems.filter(p => /how the floor falls to it/.test(p)); assert.equal(said.length, 1); assert.match(translator(job)(said[0]), /nadie ha dicho qué pendiente tiene el piso/); assert.ok(!sheets(dry)[0].problems.some(p => /falls/.test(p)));
});
