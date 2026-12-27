// What the AI did, in words for a customer who looks on, and the small file it is kept in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { doingWords, stepOf, Steps, where } from '../server/steps.ts';
import { Store } from '../server/store.ts';

const full = readJob(readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8')), bare: Job = { ...full, layers: [], things: [], parts: [] }, empty: Job = { ...bare, surfaces: [] };
const copy = (job: Job): Job => structuredClone(job);

test('each kind of change gets plain words and the surfaces it touched', () => {
  assert.equal(stepOf('create_job', null, empty)!.words, 'Started a new design');
  const drawn = stepOf('add_space', empty, bare)!; assert.match(drawn.words, /^Drew the space: three walls, the floor/); assert.equal(drawn.surfaces.length, bare.surfaces.length);
  const walls = full.layers.filter(l => l.type === 'field' && full.surfaces.find(s => s.id === l.surface)!.type === 'wall'), laid = stepOf('lay_tile', bare, { ...bare, layers: walls })!;
  assert.match(laid.words, /^Laid .+ on three walls$/); assert.equal(laid.surfaces.length, 3); assert.equal(laid.arrives, 'up');
  const other = full.materials.find(m => m.type === 'tile' && m.id !== (walls[0] as { material: string }).material)!, mixed = copy({ ...bare, layers: walls }); for (const l of mixed.layers) if (l.type === 'field') l.swaps = [{ tile: '0:0', material: other.id }];
  const composed = stepOf('compose', { ...bare, layers: walls }, mixed)!; assert.match(composed.words, /^Composed three walls tile by tile/); assert.equal(composed.arrives, 'tone');
  const fitted = stepOf('choose_fixtures', { ...full, things: [], parts: [] }, full)!; assert.match(fitted.words, /^Chose the fittings in dark bronze: /);
  assert.equal(stepOf('undo', full, bare)!.words, 'Took the last step back');
  assert.equal(where(full.surfaces.filter(s => s.name === 'Shower back wall')), 'the shower back wall');
});

test('what a customer must not read is no step', () => {
  const j = copy(full); j.notes = 'Client is slow to pay'; j.client = 'Pat Lane'; j.offer.markupPercent = 35; j.rules.wastePercent = 20; j.materials[0].price = { amount: 9, per: 'piece' } as never;
  for (const tool of ['edit_job', 'price_job', 'set_material']) assert.equal(stepOf(tool, full, j), null);
  for (const tool of ['price_job', 'invoices', 'change_orders', 'supplier_orders', 'my_usual', 'job_result', 'calendar', 'approval', 'done']) assert.equal(doingWords(tool), '');
});

test('steps are kept beside the job, with the version each one left', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tile-steps-'));
  try {
    const store = new Store(folder), steps = new Steps(store), made = store.create(writeJob(empty), 'mcp:1'), { id } = made; let { rev, text } = made;
    const write = (job: Job, by: string, call?: string) => { const before = readJob(text), k = store.write(id, writeJob({ ...job, id }), rev, by); if (k.was) steps.replaced(id, k.was); ({ rev, text } = k); return call ? steps.add(id, 'lay_tile', call, before, readJob(text)) : null; };
    steps.add(id, 'create_job', '1', null, readJob(text)); steps.why(id, 'Dark below, light above.');
    write(bare, 'mcp:1', '2'); write({ ...bare, layers: full.layers.slice(0, 1) }, 'mcp:1', '3'); write({ ...bare, layers: full.layers }, 'mcp:1', '3'); write({ ...bare, layers: full.layers, notes: 'by hand' }, 'app:1');
    const all = new Steps(store).list(id); assert.deepEqual(all.map(s => s.n), [1, 2, 3], 'two writes of one call are one step');
    assert.deepEqual(all.map(s => s.why), [undefined, 'Dark below, light above.', undefined]);
    assert.deepEqual(all.map(s => readJob(store.version(id, s.version!)).layers.length), [0, 0, full.layers.length], 'each as it was after its step'); assert.equal(readJob(store.version(id, all[1].version!)).surfaces.length, bare.surfaces.length);
    assert.equal(readJob(store.read(id).text).notes, 'by hand'); assert.ok(!readFileSync(join(folder, id, 'job.json'), 'utf8').includes('Dark below'));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
