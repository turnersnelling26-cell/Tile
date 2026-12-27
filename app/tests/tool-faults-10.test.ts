// What designers who used the tools ran into on 2026-12-27 before noon: slow scales, crosses in another color than was chosen, a glass door that stayed, colors round a niche after trim, ribs on a sill,
// the rim of a tub that is not drawn, one trim height for two tiles, grout in two colors at once, a series without tones, dots in the wrong color, and hexagons asked of a rectangle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isNarrow } from '../src/core/checks.ts';
import { driftedFrom } from '../src/core/compose.ts';
import { bounds } from '../src/core/geometry.ts';
import { findGrouts } from '../src/core/grouts.ts';
import { isShaped, readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { lab } from '../src/core/wear.ts';
import { catalog } from '../server/catalog.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const run = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(args))).text; }, call = (name: string, args: Record<string, unknown>) => run(name, { job: 'j', ...args });
const begin = () => kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }), shower = async () => { begin(); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], back = walls[1], wide = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });
const fieldOn = (surface: string) => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === surface)!, material = (id: string) => job().materials.find(m => m.id === id)!;

test('scales on three walls start where they always did, and a cut that comes again is judged once', async () => {
  begin(); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } }); const on = ['back', 'left', 'right'].map(w => `tub-surround-${w}-wall`);
  await call('put_in_wall', { surface: on[0], add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' }); await call('lay_tile', { surfaces: on, tile: { product: 'daltile-revalia-remix-glossy-fan-mosaic-3', item: 'RV28FAN3GL' } });
  assert.deepEqual(on.map(id => fieldOn(id).origin), [[69.453125, 24.804688], [60.461426, 24.804688], [60.461426, 24.804688]]);
  // Another width, so that nothing is known yet; then the same cuts further along the wall.
  const cuts = layoutSurface(job(), on[0]).layers.flatMap(l => l.pieces).filter(p => p.cut), move = (p: Piece): Piece => { const far = (r: Piece['whole']): Piece['whole'] => r.map(([x, y]) => [x + 254, y + 127]); return { ...p, whole: far(p.whole), shape: { outer: far(p.shape.outer), holes: p.shape.holes.map(far) } }; }, moved = cuts.map(move);
  const judge = (list: Piece[]) => { const from = performance.now(), says = list.map(p => isNarrow(p, 17.3)); return { says, took: performance.now() - from }; }, first = judge(cuts), again = judge(moved); assert.ok(cuts.length > 100); assert.deepEqual(again.says, first.says); assert.ok(again.took < first.took / 2, `${again.took} ms after ${first.took} ms`);
});

test('a cross that was put into the job lies between the stars, also in their own color', async () => {
  await shower(); const star = { product: 'marazzi-constellaire-glossy-star-handcrafted', item: 'Callisto, 8 x 8' }, crosses = () => walls.map(w => material((fieldOn(w).pattern as { others: string[] }).others[0]).name);
  await call('lay_tile', { surfaces: walls, tile: star }); for (const n of crosses()) assert.doesNotMatch(n, /Callisto/); // by itself a star brings a cross that shows
  await call('use_product', { product: 'marazzi-constellaire-glossy-cross-handcrafted', item: 'Callisto, 6 x 6' }); for (const pattern of [undefined, 'star-cross']) { await call('lay_tile', { surfaces: walls, tile: star, ...pattern ? { pattern } : {} }); for (const n of crosses()) assert.match(n, /cross.*Callisto/); }
});

test('a glass door that is left out leaves the drawing too, and glass drawn by hand stays', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('choose_fixtures', {}); const glass = () => job().things.filter(t => /^glass/.test(t.kind)); assert.equal(glass().length, 1);
  assert.match(await call('choose_fixtures', { leave_out: ['shower-door'] }), /Taken out of the drawing with the glass that is left out/); assert.equal(glass().length, 0); assert.ok(job().things.some(t => t.kind === 'shower-head'), 'the rest stays');
  await call('edit_job', { changes: [{ at: 'things', add: { preset: 'glass' } }] }); await call('choose_fixtures', { leave_out: ['shower-door'] }); assert.equal(glass().length, 1);
});

test('trim and the build-up leave no row in the old color round a niche', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: wide('Petrolio'), pattern: 'grid' }); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  await call('compose', { surfaces: walls, with: job().surfaces.map(s => s.id).filter(id => /niche/.test(id)), tiles: { light: wide('Gesso'), dark: wide('Argilla') }, paint: [{ tiles: ['light'] }, { tiles: ['dark'], where: 'y < 50' }] }); await call('set_material', { name: 'Edge profile', type: 'strip', color: '#888888' });
  const strip = job().materials.find(m => m.type === 'strip')!.id, opening = job().surfaces.find(s => s.id === back)!.openings[0].id, said = await call('set_behind_and_edges', { trim: { strip, shows: '1/2 in', at: [{ surface: back, opening, sides: ['left', 'right', 'top', 'bottom'] }] } });
  assert.match(said, /painted again by its own recipe/); assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null }); await call('build_up', {}); assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null });
  // Tiles changed by hand are not painted over.
  const l = fieldOn(back), i = job().layers.findIndex(x => x.id === l.id), one = l.swaps[0]; assert.ok(i >= 0); const mine = job(); (mine.layers[i] as FieldLayer).swaps = l.swaps.filter(s => s !== one); kept.set('j', { text: writeJob(mine), rev: 'x' });
  assert.doesNotMatch(await call('set_behind_and_edges', { trim: { strip, shows: '1/8 in', at: [{ surface: back, opening, sides: ['left', 'right', 'top', 'bottom'] }] } }), /was painted again/);
});

test('ribbed colors of a composition do not lie on the sill of a niche', async () => {
  await shower(); const flat = { product: 'daltile-indoterra-matte', item: 'Natural, 2 x 9' }, ribbed = { product: 'daltile-indoterra-reverse-fluted-matte', item: 'Riverbed, 2 x 9' };
  await call('lay_tile', { surfaces: walls, tile: flat, pattern: 'grid' }); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' }); const inside = job().surfaces.map(s => s.id).filter(id => /niche/.test(id)), sill = inside.find(id => /sill/.test(id))!;
  const lies = (id: string) => layoutSurface(job(), id).layers.flatMap(l => l.pieces).map(p => isShaped(p.material)), said = await call('compose', { surfaces: walls, with: inside, tiles: { rib: ribbed }, paint: [{ tiles: ['rib'] }] });
  assert.ok(lies(back).length && lies(back).every(x => x), 'otherwise this test shows nothing'); assert.ok(lies(sill).length && lies(sill).every(x => !x)); assert.match(said, /faces up, so it keeps flat tile/); await call('compose', { again: true }); assert.ok(lies(sill).every(x => !x)); assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null });
});

test('tile runs to the rim of a tub that is on the list and not drawn', async () => {
  begin(); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } }); await call('lay_tile', { surfaces: 'walls', tile: 'white-gloss-3x6' }); assert.match(await call('choose_fixtures', {}), /It is 16 5\/8 in high, and the tile starts 20 in/); assert.ok(!job().things.some(t => t.kind === 'tub'));
  const said = await call('choose_fixtures', { tile_to_tub: true }); assert.match(said, /now starts at the rim of the tub, 16 5\/8 in above the floor, not 20 in/); assert.doesNotMatch(said, /the tile starts 20 in/);
  for (const s of job().surfaces.filter(s => s.type === 'wall')) { const b = bounds([s.outline]); assert.ok(Math.abs(toRoom(s, [b.x0, b.y0])[2] - inches(16.625)) < 0.5, s.id); }
  const again = await call('choose_fixtures', { tile_to_tub: true }); assert.doesNotMatch(again, /the tile starts \d/); assert.match(again, /changed nothing: the tile starts at the rim of the tub already/);
});

test('trim for several surfaces in one call has on each the height of its tile', async () => {
  await shower(); await call('set_material', { name: 'Thick wall tile', type: 'tile', shape: 'rectangle', size: ['12 in', '3 in'], thickness: '3/8 in', color: '#dddddd' }); await call('set_material', { name: 'Thin curb tile', type: 'tile', shape: 'rectangle', size: ['12 in', '3 in'], thickness: '1/4 in', color: '#777777' });
  const [thick, thin] = ['Thick', 'Thin'].map(n => job().materials.find(m => m.name.startsWith(n))!.id), top = 'shower-curb-top'; await call('lay_tile', { surfaces: walls, tile: thick }); await call('lay_tile', { surfaces: [top], tile: thin });
  await call('use_product', { product: 'schluter-schiene-stainless', item: 'E 100' }); const strip = job().materials.find(m => m.product === 'schluter-schiene-stainless')!.id, on = (id: string) => [...new Set(job().surfaces.find(s => s.id === id)!.edges.flatMap(e => e.strips))].map(material).filter(m => m.product === 'schluter-schiene-stainless').map(m => m.sku);
  assert.match(await call('set_behind_and_edges', { trim: { strip, at: [{ surface: walls[0], sides: ['top'] }, { surface: top, sides: ['front', 'back'] }] } }), /curb, top.*same profile in its own height.*E 60/i); assert.deepEqual(on(walls[0]), ['E 100']); assert.deepEqual(on(top), ['E 60']);
  // For one surface alone the profile that was named is the one that is meant.
  await call('set_behind_and_edges', { trim: { strip, at: [{ surface: top, sides: ['front', 'back'] }] } }); assert.deepEqual(on(top), ['E 100']);
});

test('grout in two colors at once is answered with the real ones nearest to their mixture', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  const colorOf = async (grout: unknown) => { const said = await call('change_look', { surface: back, grout }); return { said, lab: lab(material(fieldOn(back).grout).color) }; };
  for (const grout of ['light blue gray', { look: 'soft', words: 'light blue gray' }]) { const { said, lab: [l, , b] } = await colorOf(grout); assert.match(said, /No grout is light blue gray by name; this one comes nearest/); assert.ok(l > 65 && b < -2, `${l} ${b}`); }
  for (const grout of ['dark red brown', { words: 'dark red brown' }]) { const { said, lab: [l, a, b] } = await colorOf(grout); assert.match(said, /No grout is dark red brown by name/); assert.ok(l < 50 && a > 8 && b > 5, `${l} ${a} ${b}`); }
  assert.match(await run('find_products', { grout: 'clay, red brown' }), /No grout is clay red brown by name\. Nearest to it:/); assert.ok(findGrouts(catalog(), { text: 'dark red brown epoxy' }).every(x => /epoxy/i.test(`${x.p.kind} ${x.p.name}`))); assert.equal(findGrouts(catalog(), { text: 'warm gray' }).some(x => x.near), false);
});

test('tones of a series that looks like concrete are given, and of veined marble not', async () => {
  const said = await run('find_products', { tones: 'indoterra matte 2 x 9' }); assert.doesNotMatch(said, /NOT ALL WORDS FIT/); assert.match(said, /9 x 2 in as measured: 6 colors/); assert.match(said, /"daltile-indoterra-matte", "item": "Riverbed, 2 x 9"/);
  assert.match(await run('find_products', { tones: 'carrara 3 x 6' }), /NOT ALL WORDS FIT|No series/);
});

test('a sheet named after two colors of its series has its dots in the second', async () => {
  await shower(); const dots = async (item: string) => { await call('lay_tile', { surfaces: [back], tile: { product: 'daltile-relicca-mixed-octagon-dot-mosaic-2', item } }); return material((fieldOn(back).pattern as { others: string[] }).others[0]).color; };
  assert.ok(lab(await dots('Pristine Nook, 2 in mosaic'))[0] < 40); assert.ok(lab(await dots('Pristine, 2 in mosaic'))[0] > 85);
});

test('hexagons asked of a rectangle are refused with what does fit, and the job stays as it was', async () => {
  await shower(); const was = kept.get('j')!.text; await assert.rejects(call('lay_tile', { surfaces: walls, tile: wide('Gesso'), pattern: 'hexagon' }), /cannot be laid as hexagon, and nothing was laid\. Its shape is rectangle, and hexagon takes the shape hexagon\. It can be laid as .*grid.*or one of this job: white-hex-2/); assert.equal(kept.get('j')!.text, was);
  await assert.rejects(call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', pattern: 'fish-scale' }), /nothing was laid/); await call('lay_tile', { surfaces: walls, tile: 'white-hex-2', pattern: 'hexagon' }); assert.equal(fieldOn(back).material, 'white-hex-2');
});
