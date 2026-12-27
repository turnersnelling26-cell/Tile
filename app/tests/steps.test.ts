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
  const named = (name: string) => where([{ ...full.surfaces[0], name }]); assert.deepEqual(['Shower niche, right', 'Shower niche, back', 'Shower curb, top'].map(named), ['the right side of the niche', 'the back of the niche', 'the top of the curb']);
  const grout = { ...full.materials.find(m => m.type === 'grout')!, id: 'new-grout', name: 'Prism Ultimate Performance Grout, #115 Platinum' };
  assert.equal(stepOf('change_look', full, { ...full, materials: [...full.materials, grout], layers: full.layers.map(l => l.type === 'field' && walls.includes(l) ? { ...l, grout: grout.id } : l) })!.words, 'Changed the grout to Platinum');
});

test('art is told by its kinds, and the plain tile beside it on its own', () => {
  const said = (sample: string) => { const j = readJob(readFileSync(new URL(`../samples/${sample}.json`, import.meta.url), 'utf8')); return stepOf('stone_art', { ...j, layers: [] }, j)!.words; };
  assert.equal(said('entryway'), 'Laid a picture in cut stone and a border on the entry floor'); assert.equal(said('rose-wall-bath'), 'Laid a picture in cut stone on the bath back wall, and tile on the bath floor');
});

test('the second round on a wall says that it is one', () => {
  const folder = mkdtempSync(join(tmpdir(), 'tile-steps-'));
  try {
    const store = new Store(folder), steps = new Steps(store), { id } = store.create(writeJob(empty), 'mcp:1'), tiles = full.materials.filter(m => m.type === 'tile'), wall = full.layers.find(l => l.type === 'field')!, plain: Job = { ...bare, layers: [wall] }, round = (tile: string): Job => ({ ...plain, layers: [{ ...wall, swaps: [{ tile, material: tiles.find(m => m.id !== (wall as { material: string }).material)!.id }] } as typeof wall] });
    const said = [round('0:0'), round('0:1'), round('0:2')].map((j, i, all) => steps.add(id, 'compose', String(i), all[i - 1] ?? plain, j)!.words); assert.match(said[0], /^Composed /); assert.deepEqual(said.slice(1), [1, 2].map(() => said[0].replace('Composed', 'Reworked')));
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

test('a niche that grows, tile that comes back and small work on edges are told as what one sees', () => {
  const niche = full.surfaces.find(s => s.openings.some(o => o.type === 'niche'))!, grown = copy(full); for (const o of grown.surfaces.find(s => s.id === niche.id)!.openings) if (o.type === 'niche') { const x = Math.min(...o.outline.map(p => p[0])); o.outline = o.outline.map(([a, b]) => [x + (a - x) * 1.5, b]); }
  assert.equal(stepOf('put_in_wall', full, grown)!.words, 'Made the niche larger'); assert.equal(stepOf('put_in_wall', grown, full)!.words, 'Made the niche smaller');
  const floor = full.surfaces.find(s => s.type === 'floor' && full.layers.some(l => l.surface === s.id))!; assert.equal(stepOf('undo', { ...full, layers: full.layers.filter(l => l.surface !== floor.id) }, full)!.words, `Brought back the tile of before on ${where([floor])}`);
  const folder = mkdtempSync(join(tmpdir(), 'tile-steps-'));
  try {
    const store = new Store(folder), steps = new Steps(store), { id } = store.create(writeJob(full), 'mcp:1'), walls = full.surfaces.filter(s => s.type === 'wall' && full.layers.some(l => l.surface === s.id && l.type === 'field')).slice(0, 3);
    let now = full; for (const [i, w] of walls.entries()) { const next: Job = { ...now, layers: now.layers.map(l => l.type === 'field' && l.surface === w.id ? { ...l, origin: [l.origin[0] + 5, l.origin[1]] as [number, number] } : l) }; steps.add(id, 'move_tile', String(i), now, next); now = next; }
    const list = steps.list(id); assert.equal(list.length, 1); assert.match(list[0].words, /^Refined the cuts and edges of /); assert.deepEqual(new Set(list[0].surfaces), new Set(walls.map(w => w.id)));
    steps.why(id, 'The floor next.'); const next: Job = { ...now, layers: now.layers.map(l => l.type === 'field' && l.surface === walls[0].id ? { ...l, origin: [0, 0] as [number, number] } : l) }; steps.add(id, 'move_tile', '9', now, next); assert.equal(steps.list(id).length, 2, 'what has a reason of its own stays a step of its own');
  } finally { rmSync(folder, { recursive: true, force: true }); }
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
