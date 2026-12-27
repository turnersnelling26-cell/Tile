// What fresh AIs ran into on 2026-12-27: niches made smaller than need be, holes counted as cuts, a small area charged as a box, trim of the wrong height, a set that is not whole in one metal, and names that stay behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { narrowPieces, openProblems } from '../src/core/checks.ts';
import { narrowOn, resize, wholeSizes } from '../src/core/fitted.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { metalFor, type Lead } from '../src/core/roomIdea.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const shower = async (more: Record<string, unknown> = {}) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', ...more } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], back = walls[1], IN = 25.4;
const zellige = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });
const fieldOn = (surface: string) => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === surface)!;
const niche = () => { const b = bounds([job().surfaces.find(s => s.id === back)!.openings.find(o => o.id === 'niche')!.outline]); return [b.x1 - b.x0, b.y1 - b.y0].map(n => n / IN); };

test('a niche takes the nearest size that ends at joints, smaller or larger, and the other one is named', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', pattern: 'grid' });
  await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  // By hand: 6 in tile with 1/8 in joints, so whole sizes are 6 1/8 in apart.
  for (const width of [9, 10, 11, 12, 13]) for (const at of [20, 21.5, 24, 25]) {
    const j = resize(job(), back, 'niche', { x0: at * IN, x1: (at + width) * IN, y0: 42 * IN, y1: 54 * IN }).job, to = wholeSizes(j, j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === back)!, 'niche')!, size = (to.box.x1 - to.box.x0) / IN;
    assert.ok(to.across); assert.ok(Math.abs(size - width) <= 6.125 / 2 + 0.02, `${width} in at ${at} became ${size}`);
    if (to.other?.across) { const other = to.other.across.size / IN; assert.ok(Math.abs(Math.abs(other - size) - 6.125) < 0.02, `${size}, other ${other}`); assert.ok((other - width) * (size - width) < 0 && Math.abs(other - width) >= Math.abs(size - width) - 0.02); }
  }
  const said = await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', pattern: 'grid', fit_niches: true }), [wide] = niche(); assert.ok(Math.abs(wide - 13.25) < 0.05, `${wide}`); assert.match(said, /the next size: .* (wide|high), its middle/);
});

test('whole tile round a niche also clears its inside, and what is left there is said', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', pattern: 'grid' }); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  const inside = () => job().surfaces.map(s => s.id).filter(id => /niche/.test(id)), said = await call('put_in_wall', { surface: back, opening: 'niche', whole_tile: true });
  assert.match(said, /Sized for whole tile on all four sides/); assert.equal(/Inside it narrow pieces are left/.test(said), narrowOn(job(), inside()) > 0); assert.equal(narrowOn(job(), ['shower-niche-sill', 'shower-niche-top']), 0);
  const origin = fieldOn('shower-niche-back').origin[1], best = await call('move_tile', { layer: fieldOn('shower-niche-back').id, center_on: 'best' });
  assert.equal(fieldOn('shower-niche-back').origin[1], origin, 'its rows still meet those at the sides'); assert.match(best, /its height as it was/); assert.doesNotMatch(best, /no longer meet|do not meet/);
});

test('a hole for a pipe or the valve is no narrow cut', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', pattern: 'grid' }); let shown = 0;
  for (const up of ['40 in', '40 1/2 in', '41 in', '41 1/2 in', '42 in']) {
    const was = kept.get('j')!; await call('put_in_wall', { surface: walls[0], add: 'valve', left: '14 in', up }); const j = job(), s = j.surfaces.find(s => s.id === walls[0])!, laid = layoutSurface(j, s.id), red = narrowPieces(j, laid);
    if (red.length) { shown++; assert.ok(!openProblems(j, s, laid, red).some(t => /narrower than/.test(t))); assert.doesNotMatch(await call('check_job', {}), /narrower than/); } kept.set('j', was);
  }
  assert.ok(shown, 'otherwise this test shows nothing');
  await call('put_in_wall', { surface: walls[0], add: 'niche', left: '9 in', up: '40 in', width: '12 in', height: '12 in' }); const j = job(), s = j.surfaces.find(s => s.id === walls[0])!, laid = layoutSurface(j, s.id); assert.ok(narrowPieces(j, laid).length); assert.ok(openProblems(j, s, laid, narrowPieces(j, laid)).some(t => /narrower than/.test(t)), 'round a niche it is');
});

test('a small area charged by the whole box is said at the price', async () => {
  await shower(); await call('lay_tile', { surfaces: [back], tile: 'white-gloss-3x6' }); const box = async (sqft: number) => { await call('set_material', { id: 'white-gloss-3x6', price: { amount: 100, per: 'pack' }, pack: { kind: 'box', pieces: null, sqft, litres: null } }); return call('price_job', { materials: true }); };
  assert.match(await box(60), /Materials: \$100.00\n.*\n  Charged by the whole box: White gloss 3 x 6, 3\d(\.\d+)? sq ft laid, 1 box of 60\.00 sq ft\./); assert.doesNotMatch(await box(5), /whole box/);
});

test('trim of the wrong height is said first, with the heights that go with the tile', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const trim = (item: string) => call('use_product', { product: 'schluter-jolly-brass', item });
  assert.match(await trim('12.5 mm'), /^WRONG HEIGHT: .* White gloss 3 x 6 \(5\/16 in\)\. In this finish that needs: .*item J 80 MC/); assert.match(await trim('8 mm'), /^In the job:/);
  await call('edit_job', { changes: [{ at: 'materials/white-gloss-3x6', set: { thickness: '1/4 in' } }] }); assert.match(await trim('6 mm'), /^In the job:/);
});

test('a fixture that comes in another metal only is said first, with the metals in which all of it comes', async () => {
  await shower(); const said = await call('choose_fixtures', { finish: 'brass', add: ['hand-shower'], preview: true }); assert.match(said, /^NOT ALL IN brass: Diverter trim.* comes in Chrome/); assert.match(said.split('\n')[0], /Complete in one finish: .*nickel \(/);
  assert.match(said.split('\n')[0], /“leave_out”: \["hand-shower"\]/); assert.doesNotMatch(await call('choose_fixtures', { finish: 'brass', add: ['hand-shower'], leave_out: ['hand-shower'], preview: true }), /NOT ALL IN/); assert.doesNotMatch(await call('choose_fixtures', { finish: 'nickel', add: ['hand-shower'], preview: true }), /NOT ALL IN/);
});

test('a curb gets strips of one large tile and no hexagons or rounds, and warm walls no black metal', async () => {
  for (const take of ['calm', 'light']) { await shower(); await call('lay_tile', { surfaces: walls, tile: zellige('Petrolio') }); const said = await call('carry_idea', { take }), j = job(), pan = j.materials.find(m => m.id === fieldOn('shower-floor').material)!; assert.equal(pan.shape, 'hexagon', 'otherwise this test shows nothing');
    for (const s of j.surfaces.filter(s => /curb/.test(s.id))) { const m = j.materials.find(m => m.id === fieldOn(s.id).material)!; assert.equal(m.shape, 'rectangle'); assert.ok(Math.min(...m.size) > 150 && m.floors === 'yes' && m.wetAreas === 'yes', m.name); assert.equal(narrowOn(j, [s.id]), 0); } assert.match(said, /slab from a stone shop/); }
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const m = job().materials.find(m => m.id === 'white-gloss-3x6')!, lead = (...colors: string[]): Lead => ({ surfaces: walls, tones: colors.map(color => ({ material: { ...m, color }, share: 1 / colors.length })), foot: colors[0], footTile: m, mean: colors.at(-1)! });
  for (const warm of [['#d8b48c'], ['#c98f78'], ['#8a4b2f'], ['#2a2420', '#e6dac4']]) assert.notEqual(metalFor(lead(...warm)).family, 'black', warm.join()); assert.equal(metalFor(lead('#151515', '#f2f2f2')).family, 'black');
});

test('a grout is known by its id in the job also where a product is asked for, and a line by its id alone', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', grout: { product: 'grout-grey' } }); assert.equal(fieldOn(back).grout, 'grout-grey');
  await call('change_look', { surface: back, grout: 'custom-prism' }); const id = fieldOn(back).grout; assert.equal(job().materials.find(m => m.id === id)!.product, 'custom-prism');
  await call('change_look', { surface: back, grout: 'grout-white' }); await call('change_look', { surface: back, grout: { product: id } }); assert.equal(fieldOn(back).grout, id);
  await call('build_up', { grout: id }); assert.equal(job().build!.groutLine, 'custom-prism'); await assert.rejects(call('build_up', { grout: 'grout-white' }), /stand-in/);
});

test('undo of an opened design says what undoing once more takes back', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('choices', { add: { name: 'Second' } }); await call('change_look', { surface: back, tile: 'sage-gloss-2x8' }); await call('choices', { open: job().choices![0].id });
  assert.match(await call('undo', {}), /Only the opening of a design was taken back, so “Second” is open again\. For the change before that, undo once more: .*White gloss 3 x 6 → Sage gloss 2 x 8/); await call('undo', {}); assert.equal(fieldOn(back).material, 'white-gloss-3x6');
});

test('a layer named after its tile is named after the one that took its place', async () => {
  const name = (set: string) => call('edit_job', { changes: [{ at: `layers/${fieldOn(back).id}`, set: { name: set } }] });
  await shower(); await call('lay_tile', { surfaces: [back], tile: zellige('Gesso') }); await name('Zellige Neo, Gesso'); await call('use_product', { ...zellige('Petrolio'), replace: fieldOn(back).material }); assert.match(fieldOn(back).name, /Petrolio/);
  await call('edit_job', { changes: [{ at: `layers/${fieldOn(back).id}`, set: { material: 'white-gloss-3x6' } }] }); assert.match(fieldOn(back).name, /White gloss/i); await name('Feature wall'); await call('change_look', { surface: back, tile: 'sage-gloss-2x8' }); assert.equal(fieldOn(back).name, 'Feature wall');
});

test('a part one tile wide that cuts its tile says the width that keeps it whole, also through edit_job', async () => {
  await shower(); await call('lay_tile', { surfaces: [back], tile: 'white-gloss-3x6' }); const id = /^(\S+) \(tile\)/m.exec(await call('set_material', { type: 'tile', name: 'Liner', size: ['6 in', '1 in'], thickness: '5/16 in', color: '#223344' }))![1], area = (height: string) => ({ left: '0 in', up: '30 in', width: '59 in', height });
  const cut = await call('lay_tile', { surfaces: [back], tile: id, area: area('1 in') }); assert.match(cut, /whole tile takes 1 1\/4 in \(1 row\)/); assert.doesNotMatch(await call('lay_tile', { surfaces: [back], tile: id, area: area('1 1/4 in') }), /At a height of/);
  const l = job().layers.find(l => l.type === 'field' && l.region)!, y = 40 * IN; assert.match(await call('edit_job', { changes: [{ at: `layers/${l.id}`, set: { region: [[0, y], [600, y], [600, y + IN], [0, y + IN]] } }] }), /whole tile takes 1 1\/4 in \(1 row\)/);
});

test('move_tile has the same cut on both sides', async () => {
  await shower({ width: '57 in' }); await call('lay_tile', { surfaces: [back], tile: 'sand-matte-12x12', pattern: 'grid' }); assert.match(await call('move_tile', { layer: fieldOn(back).id, across: 'balanced' }), /left ([\d /]+) in, right \1 in/);
});
