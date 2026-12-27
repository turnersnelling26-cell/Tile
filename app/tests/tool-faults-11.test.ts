// What a fresh AI ran into in a whole design session on 2026-12-27: stars that do not run on round the corners, a niche that leaves the middle without a word, trim of the old height, answers that are too long,
// one matter told many times by check_job, and tile that cannot be drawn and is offered all the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { findings } from '../src/core/findings.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layerAreas } from '../src/core/layout.ts';
import { roomBox } from '../src/core/place.ts';
import { startedJob } from '../src/core/starter.ts';
import { patternLevelProblems, repeatsOf } from '../src/core/repeats.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const run = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(args))).text; }, call = (name: string, args: Record<string, unknown> = {}) => run(name, { job: 'j', ...args });
const walls = ['tub-surround-left-wall', 'tub-surround-back-wall', 'tub-surround-right-wall'], back = walls[1], tile = (w: string) => `${w}-tile`, star = { product: 'marazzi-constellaire-glossy-star-handcrafted', item: 'Callisto, 8 x 8' };
const tub = async () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } }); };
const wall = (id: string) => job().surfaces.find(s => s.id === id)!, box = (id: string) => bounds([wall(id).outline]);
const apart = () => walls.flatMap(w => patternLevelProblems(job(), wall(w))), off = (d: number, step: number) => Math.abs(d - Math.round(d / step) * step);

test('stars run on round the corners when that is asked, from a start on the middle too, and a corner that parts is said at once', async () => {
  await tub(); await call('lay_tile', { surfaces: walls, tile: star }); assert.deepEqual(apart(), []);
  const said = await call('move_tile', { layer: tile(back), center_on: ['30 in', '31 in'] }); assert.match(said, /^Its pattern no longer meets that on: Tub surround left wall; Tub surround right wall\. .*“round_corners”: true/); assert.ok(apart().length);
  for (const center_on of [['30 in', '31 in'], 'middle', 'best']) {
    const said = await call('move_tile', { layer: tile(back), center_on, round_corners: true }); assert.doesNotMatch(said, /no longer meets|does not meet/); assert.match(said, /Tub surround left wall: layer/); assert.deepEqual(apart(), []);
    // Folded open where the tile ends, the stars stand whole steps apart across the corner, less what the blade takes (2 mm).
    const now = job(), of = walls.map(w => now.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === w)!), [l, b, r] = of.map(f => ({ x: f.origin[0], ...roomBox(layerAreas(now, f.surface).get(f)!.room)! })), step = Math.max(...repeatsOf(now, of[1])!.map(v => Math.abs(v[0])));
    assert.ok(off(b.x - b.x0 - (l.x - l.x1) + 2, step) < 0.05); assert.ok(off(r.x - r.x0 - (b.x - b.x1) + 2, step) < 0.05);
  }
  await call('lay_tile', { surfaces: [back], tile: 'white-gloss-3x6' }); assert.match(await call('move_tile', { layer: tile(back), across: 'balanced', round_corners: true }), /^“round_corners” changed nothing: no wall round the corner has the same tile/);
});

test('a niche asked for on the middle and at whole tile gets both, or the answer begins with what it lacks and how to have it', async () => {
  const ask = { surface: back, centered: true, up: '40 in', width: '14 in', height: '14 in', whole_tile: true }, gone = () => { const n = bounds([wall(back).openings[0].outline]), b = box(back); return Math.abs(n.x0 + n.x1 - b.x0 - b.x1) / 2; };
  await tub(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('move_tile', { layer: tile(back), cut: { left: '1 in' } });
  const said = await call('put_in_wall', { ...ask, add: 'niche' }), way = /^NOT CENTERED: .* 1 1\/4 in to the left of the middle.*"across": "([a-z-]+)".* 13 1\/4 in wide/.exec(said)?.[1]; assert.ok(way, said.slice(0, 400)); assert.ok(gone() > 5);
  const opening = wall(back).openings[0].id; await call('move_tile', { layer: tile(back), across: way, round_corners: true }); assert.match(await call('put_in_wall', { ...ask, opening }), /^Sized for whole tile/); assert.ok(gone() < 0.6);
  await tub(); await call('lay_tile', { surfaces: walls, tile: star }); assert.match(await call('put_in_wall', { ...ask, add: 'niche' }), /^NOT CENTERED: .*"center_on": "middle"/); assert.ok(gone() > 0.6);
  await call('move_tile', { layer: tile(back), center_on: 'middle', round_corners: true }); assert.doesNotMatch(await call('put_in_wall', { ...ask, opening }), /NOT CENTERED/); assert.ok(gone() < 0.6);
});

test('trim follows the tile to another thickness, on the sill of a niche too, and trim without such a height is said first', async () => {
  await tub(); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  await call('use_product', { product: 'schluter-jolly-brass', item: 'J 100 MC' }); const strip = job().materials.find(m => m.type === 'strip')!.id, opening = wall(back).openings[0].id, sill = 'tub-surround-niche-sill';
  const skus = (s: string) => [...new Set(wall(s).edges.flatMap(e => e.strips).map(id => job().materials.find(m => m.id === id)!.sku))], trim = () => call('set_behind_and_edges', { trim: { strip, at: [{ surface: back, opening, sides: ['left', 'right', 'top', 'bottom'] }, { surface: sill, sides: ['front'] }] } });
  await trim(); assert.deepEqual([skus(back), skus(sill)], [['J 100 MC'], ['J 100 MC']]);
  const thin = (thickness: string) => call('edit_job', { changes: [{ at: 'materials/white-gloss-3x6', set: { thickness } }] });
  assert.match(await thin('1/4 in'), /The tile has another thickness now, so its trim was changed with it.*J 60 MC\) in place of J 100 MC, on Tub surround back wall, Tub surround niche, sill/); assert.deepEqual([skus(back), skus(sill)], [['J 60 MC'], ['J 60 MC']]);
  assert.match(await thin('1 in'), /^TRIM NO LONGER FITS: JOLLY.*Tub surround back wall/); await thin('1/4 in');
  // Another tile on the walls does the same, and a change that leaves the thickness leaves the trim.
  assert.match(await call('change_look', { surface: back, tile: 'sage-gloss-2x8' }), /J 80 MC|its trim was changed/); assert.deepEqual([skus(back), skus(sill)], [['J 80 MC'], ['J 80 MC']]);
  assert.doesNotMatch(await call('change_look', { surface: back, pattern: 'grid' }), /trim was changed|NO LONGER/);
});

test('stars in a niche meet those of the wall, laid with them or after them, and the walls take each other along from any of them', async () => {
  const niche = () => job().surfaces.map(s => s.id).filter(id => /niche/.test(id)), all = () => job().surfaces.flatMap(s => patternLevelProblems(job(), s)), begin = async () => { await tub(); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' }); };
  await begin(); await call('lay_tile', { surfaces: [...walls, ...niche()], tile: star }); assert.deepEqual(all(), []);
  await call('move_tile', { layer: tile(walls[0]), center_on: 'best', round_corners: true }); assert.deepEqual(all(), []);
  await begin(); await call('lay_tile', { surfaces: walls, tile: star }); const was = walls.map(w => job().layers.find(l => l.surface === w)); await call('lay_tile', { surfaces: niche(), tile: star }); assert.deepEqual(all(), []); assert.deepEqual(walls.map(w => job().layers.find(l => l.surface === w)), was, 'what was laid before stays');
});

test('check_job says one matter once, with every surface and its number', async () => {
  await tub(); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' });
  await call('lay_tile', { surfaces: job().surfaces.map(s => s.id), tile: { product: 'daltile-revalia-remix-glossy-fan-mosaic-3', item: 'RV28FAN3GL' } });
  const said = await call('check_job'), rows = said.split('\n').filter(l => /narrower than/.test(l)); assert.equal(rows.length, 1); const [, sum, list] = /PROBLEM: (\d+) cut pieces .*\(red\): (.*?)\. That is of \d+ cuts/.exec(rows[0])!;
  // Nothing is lost by it: the same numbers as each surface gives by itself.
  const own = job().surfaces.flatMap(s => { const n = findings(job(), s).wrong.map(t => /^(\d+) cut pieces?/.exec(t)?.[1]).find(Boolean); return n ? [[s.id, Number(n)] as const] : []; }); assert.ok(own.length > 2);
  assert.deepEqual(new Map(list.split(', ').map(x => { const [id, n] = x.split(' '); return [id, Number(n)] as const; })), new Map(own.sort((a, b) => b[1] - a[1]))); assert.equal(Number(sum), own.reduce((n, x) => n + x[1], 0)); assert.match(said, /^1 problem\./);
});

test('answers say once what holds for all, and stay short', async () => {
  await tub(); const laid = await call('lay_tile', { surfaces: walls, tile: star }), count = (t: string, r: RegExp) => t.match(r)?.length ?? 0;
  assert.equal(count(laid, /Stars and crosses are drawn/g), 1); assert.equal(count(laid, /still open, as after every laying/g), 1); for (const w of walls) assert.match(laid, new RegExp(`layer ${tile(w)}, \\d+ tiles, \\d+ cut`)); assert.ok(laid.length < 2000, `${laid.length}`);
  const read = await call('read_job'); assert.ok(read.length < 2000, `${read.length}`); assert.match(read, /the same as tub-surround-back-wall-tile/); assert.match(read, /not used by anything yet: .*white-hex-2/); assert.match(await call('read_job', { item: 'materials/white-hex-2' }), /hexagon/);
  const trim = await run('find_products', { text: 'jolly brass' }); assert.ok(trim.length < 4700, `${trim.length}`); assert.match(trim, /Satin brass anodized aluminum, .*#c9b275: item J 60 AM \(1\/4 in, 6 mm high or thick\); item J 80 AM/);
});

test('tile that can only be counted says so wherever it is offered, with what can be drawn in its place', async () => {
  await tub(); assert.match(await run('find_products', { text: 'scallop' }), /msi-azul-scallop-mosaic: .*NOT DRAWN, only counted/); const like = /Of this shape \d+ can be drawn: daltile-/;
  for (const product of ['daltile-artefino-vintage-glossy-fish-scale-mosaic-2-x-6', 'marazzi-editorial-polished-fish-scale']) { const said = await run('find_products', { product }); assert.match(said, /cannot be drawn\. Its page calls it fish scale and gives one piece as \d in x 2 in/); assert.match(said, like); }
  const used = await call('use_product', { product: 'msi-azul-scallop-mosaic' }); assert.match(used, /^NOT DRAWN: .*not the size of one piece/); assert.match(used, like); await assert.rejects(call('lay_tile', { surfaces: walls, tile: { product: 'msi-azul-scallop-mosaic' } }), like);
  assert.doesNotMatch(await run('find_products', { text: 'fan mosaic' }), /NOT DRAWN|cannot be drawn/);
});
