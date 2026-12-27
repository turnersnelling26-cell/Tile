// What the AI did, in words for a customer who looks on, and the small file it is kept in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addChoice, changeChoice, openChoice, removeChoice, settleOn } from '../src/core/choices.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { doingWords, stepOf, Steps, where } from '../server/steps.ts';
import { Store } from '../server/store.ts';
import { asksOf, decisions, endOf, FINISHING, HANDED, heardWhy, holdOf, ideaOf, saidWhy, shopName, SILENT } from '../src/ui/WatchStory.ts';
import { sayWhy, type Step } from '../server/steps.ts';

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

/** Steps in short: tool, words, surfaces, and more. */
const told = (all: [string, string, number, Partial<Step>?][]): Step[] => all.map(([tool, words, n, more], i) => ({ n: i + 1, at: '', tool, words, surfaces: Array.from({ length: n }, (_, k) => `s${k}`), arrives: 'up', ...more }));

test('a design is finished when it was handed over or nothing came for long, and never while a tool runs', () => {
  const now = { handed: false, busy: false, since: 0, laid: true };
  assert.equal(endOf({ ...now, since: 60_000 }), null, 'an AI may think for a minute'); assert.equal(endOf({ ...now, since: SILENT }), 'quiet');
  assert.equal(endOf({ ...now, handed: true, since: HANDED - 1 }), null); assert.equal(endOf({ ...now, handed: true, since: HANDED }), 'done');
  assert.equal(endOf({ ...now, handed: true, since: SILENT, busy: true }), null); assert.equal(endOf({ ...now, since: SILENT, laid: false }), null, 'there is nothing to look at'); assert.equal(doingWords('save_package'), FINISHING);
});

test('a wish is kept beside the reason only when the AI handed it over as one', async () => {
  assert.deepEqual(heardWhy(saidWhy('Sand in place of gray.', 'warmer')), { asked: 'warmer', why: 'Sand in place of gray.' }); assert.deepEqual(heardWhy('You asked for: warmer'), { why: 'You asked for: warmer' }); assert.deepEqual(heardWhy('Warmer, as you wished.'), { why: 'Warmer, as you wished.' });
  const sent: string[] = [], tool = sayWhy({ why: async (_: string, words: string) => { sent.push(words); return { windows: 1 }; } } as never);
  await tool.run({ job: 'x', words: 'Sand in place of gray.', asked: 'warmer' } as never); assert.equal(sent[0], 'You asked for: warmer\nSand in place of gray.'); await assert.rejects(async () => tool.run({ job: 'x', words: 'a'.repeat(190), asked: 'warmer' } as never), /184/);
  const folder = mkdtempSync(join(tmpdir(), 'tile-steps-'));
  try { const store = new Store(folder), steps = new Steps(store), { id } = store.create(writeJob(bare), 'mcp:1'); steps.why(id, sent[0]); steps.add(id, 'lay_tile', '1', bare, full); steps.add(id, 'lay_tile', '2', full, bare); assert.deepEqual(steps.list(id).map(s => [s.asked, s.why]), [['warmer', 'Sand in place of gray.'], [undefined, undefined]]); }
  finally { rmSync(folder, { recursive: true, force: true }); }
});

test('a long design is told in six to eight decisions, in about two minutes', () => {
  const tries = Array.from({ length: 30 }, (_, i): [string, string, number] => i % 3 ? ['compose', 'Composed the back wall tile by tile: Galaxy and Almond', 1] : ['choices', 'Turned to another of the designs', 0]);
  const long = told([['create_job', 'Started a new design', 0], ['add_space', 'Drew the space: three walls and the floor', 4, { why: 'Dark at your feet and light above your head.' }], ['lay_tile', 'Laid Keystones in Galaxy on three walls', 3], ['compose', 'Composed three walls tile by tile: Galaxy and Almond', 3], ['choices', 'Set this design aside and began another to compare', 0], ...tries,
    ['carry_idea', 'Laid two tiles on the floor, the niche and the curb', 9], ['choose_fixtures', 'Chose the fittings in brass: shower head', 0], ['change_look', 'Changed the grout to Sand', 4, { asked: 'warmer', why: 'Sand in place of gray.' }], ['move_tile', 'Refined the cuts and edges of the niche', 4]]);
  const film = decisions(long); assert.deepEqual(film.map(s => s.words.split(' ').slice(0, 3).join(' ')), ['Drew the space:', 'Laid Keystones in', 'Composed three walls', 'Set this design', 'Turned to another', 'Laid two tiles', 'Changed the grout', 'Refined the cuts'].slice(0, film.length));
  assert.ok(film.length >= 6 && film.length <= 8); assert.deepEqual(film.map(s => s.n), film.map(s => s.n).toSorted((a, b) => a - b));
  // Way there and back, landing, and the time to read.
  const seconds = film.reduce((t, s) => t + 1.5 + 2.7 + 1.5 + holdOf(s) / 1000, 0); assert.ok(seconds > 70 && seconds < 150, `${seconds} s`);
  assert.equal(decisions(long.slice(0, 8)).length, 8, 'a short design is shown whole'); assert.ok(decisions(told(Array.from({ length: 40 }, () => ['move_tile', 'Refined the cuts and edges of the niche', 2]))).length >= 6);
});

test('the idea of the open design is never that of another one', () => {
  const steps = told([['add_space', 'Drew the space', 4, { why: 'Dark low, light high.' }], ['choices', 'Set this design aside and began another to compare', 0], ['compose', 'Composed three walls', 3, { why: 'Rust like a sunset.' }], ['choices', 'Turned to another of the designs', 0], ['change_look', 'Changed the grout', 3, { why: 'Sand.', asked: 'warmer' }]]);
  assert.equal(ideaOf(steps, { note: '', first: true }), 'Dark low, light high.'); assert.equal(ideaOf(steps, { note: '', first: false }), null); assert.equal(ideaOf(steps.slice(0, 3), { note: '', first: false }), 'Rust like a sunset.'); assert.equal(ideaOf(steps, { note: 'Calm.', first: false }), 'Calm.'); assert.deepEqual(asksOf(steps), ['warmer']);
});

test('turning between designs is told by their names, and a new name or note is no step', () => {
  const two = changeChoice(addChoice(full, 'Dusk'), 'choice-1', { name: 'Live oak' }), said = (a: Job, b: Job) => stepOf('choices', a, b)?.words ?? null;
  assert.equal(said(full, two), 'Set this design aside and began “Dusk” to compare'); assert.equal(said(full, addChoice(full)), 'Set this design aside and began another to compare'); assert.equal(said(two, openChoice(two, 'choice-1')), 'Turned to “Live oak”');
  assert.equal(said(two, settleOn(two, 'choice-1')), 'Chose “Live oak”'); assert.equal(said(two, changeChoice(two, 'choice-1', { note: 'Calm' })), null); assert.equal(said(two, removeChoice(two, 'choice-1')), 'Took one of the designs away');
});

test('a product is called by series and color, wherever its name has them', () => {
  const name = (name: string) => shopName({ ...full.materials[0], product: true, name } as never); // only whether there is a product counts
  assert.deepEqual(name('Keystones, 2 in hexagon mosaic, Arctic White'), { series: 'Keystones', color: 'Arctic White' }); assert.deepEqual(name('Zellige Neo, handcrafted glossy, Petrolio, 3 x 12'), { series: 'Zellige Neo', color: 'Petrolio' }); assert.deepEqual(name('Color Wheel Linear, matte, Matte Navy, 2 x 8'), { series: 'Color Wheel Linear', color: 'Matte Navy' }); assert.deepEqual(name('Whisper White, handcrafted glossy, 3 x 6'), { series: 'Whisper White', color: null });
});
