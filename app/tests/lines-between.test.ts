// A pencil or liner between the rows of a wall, and what else the AI designers asked for in vain: grout by plain words, colors of a series by too many words or for outdoors, and a tub that drains under its valve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { findGrouts, truest } from '../src/core/grouts.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { colorGap, lab } from '../src/core/wear.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { catalog } from '../server/catalog.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), fresh = () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); };
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ ...name === 'find_products' ? {} : { job: 'j' }, ...args }))).text; };
const shower = () => call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } }), Z = (name: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${name}, 3 x 12` }), LINER = { product: 'daltile-color-wheel-classic-trim', item: 'Liner, 1/2 x 6, shape 1/26' };
const WALLS = ['shower-back-wall', 'shower-left-wall', 'shower-right-wall'];

test('one call lays a liner after every third row, on all walls at one height, and it is counted and composed like tile', async () => {
  fresh(); await shower(); await call('lay_tile', { surfaces: WALLS, tile: Z('Gesso'), lines: { tile: LINER, every: 3 } });
  const j = job(), line = j.materials.find(m => /line$/.test(m.id))!; assert.equal(line.type, 'tile'); assert.equal(line.product, LINER.product); assert.ok(Math.abs(line.size[1] - 12.7) < 0.01);
  /** Heights in the room of the rows, whole ones, from below: which of them are lines. */
  const rows = (id: string) => { const s = j.surfaces.find(s => s.id === id)!, at = new Map<number, boolean>(); for (const p of layoutSurface(j, id).layers[0].pieces) { const b = bounds([p.whole]); at.set(Math.round(toRoom(s, [b.x0, b.y0])[2]), p.material.id === line.id); } return [...at].sort((a, b) => a[0] - b[0]); };
  const all = WALLS.map(rows); assert.match(all[0].map(r => r[1] ? 'l' : 't').join(''), /^t{0,3}(lttt){5,}l?t{0,3}$/); assert.deepEqual(all[0].map(r => r[0]), all[1].map(r => r[0]).slice(-all[0].length)); for (const a of all) assert.deepEqual(a.filter(r => r[1]).map(r => r[0]).slice(-5), all[0].filter(r => r[1]).map(r => r[0]).slice(-5));
  assert.match(await call('buying_list', {}), /Liner, 1\/2 x 6.*uses \d+ tiles, buy \d+ tiles = \d+ pieces/); assert.doesNotMatch(await call('check_job', {}), /does not fit/);
  const dark = Z('Bosco'); await call('compose', { surfaces: ['shower-back-wall'], tiles: { d: dark }, paint: [{ tiles: ['d'] }] }); assert.deepEqual(new Set(layoutSurface(job(), 'shower-back-wall').layers[0].pieces.map(p => p.material.color)), new Set(['#2c4336', line.color]));
  await call('change_look', { surface: 'shower-left-wall', everywhere: false, tile: Z('Argilla') }); assert.deepEqual(new Set(layoutSurface(job(), 'shower-left-wall').layers[0].pieces.map(p => p.material.color)), new Set(['#ad9e90', line.color]), 'every row between the lines changes');
  // Bricks between the lines, and what cannot be.
  await call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso'), pattern: 'running-bond', offset: 0.5, lines: { tile: line.id, every: 2 } }); const l = job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === 'shower-back-wall')!; assert.deepEqual(l.pattern, { type: 'courses', others: [l.material, line.id], offset: 0.5 });
  await assert.rejects(call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso'), pattern: 'herringbone', lines: { tile: LINER, every: 2 } }), /go between level rows/); await assert.rejects(call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso'), lines: { tile: 'grout-white', every: 2 } }), /not a piece that makes a line/);
});
test('grout by plain words is the color that is meant', async () => {
  const c = catalog(); for (const text of ['mid gray', 'mid-gray', 'mid-tone grey', 'middle gray']) assert.deepEqual(findGrouts(c, { text }), findGrouts(c, { text: 'medium gray' }), text); assert.ok(findGrouts(c, { text: 'mid gray' }).length > 20);
  assert.ok(findGrouts(c, { text: 'charcoal' }).every(x => !/espresso|chocolate|mocha|truffle|brown|blue/i.test(x.i.name))); assert.ok(findGrouts(c, { text: 'espresso' }).length); assert.ok(findGrouts(c, { text: 'off-white' }).length);
  for (const x of truest('charcoal', findGrouts(c, { text: 'charcoal' }))) { const [l, a, b] = lab(x.i.color); assert.ok(l > 20 && l < 44 && Math.hypot(a, b) < 6, x.i.name); }
  const lay = async (tile: string, grout: unknown) => { fresh(); await shower(); const text = await call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z(tile), grout }), j = job(), l = j.layers.find((l): l is FieldLayer => l.type === 'field')!; return { text, grout: j.materials.find(m => m.id === l.grout)!, tile: j.materials.find(m => m.id === l.material)! }; };
  for (const tile of ['Gesso', 'Argilla', 'Bosco']) { const mid = lab((await lay(tile, 'mid gray')).grout.color); assert.ok(mid[0] > 48 && mid[0] < 74 && Math.hypot(mid[1], mid[2]) < 9, tile); const coal = lab((await lay(tile, 'charcoal')).grout.color); assert.ok(coal[0] < 44 && Math.hypot(coal[1], coal[2]) < 6, tile); const b = await lay(tile, { look: 'blend' }); assert.ok(colorGap(b.grout.color, b.tile.color) < 10, `${tile}: ${b.grout.name}`); assert.match(b.text, /Blends in beside/); }
});
test('colors of a series are found though a word does not fit, and can be asked for outdoors', async () => {
  assert.match(await call('find_products', { tones: 'zellige neo qwertz 3 x 12' }), /^NOT ALL WORDS FIT: “qwertz” left out; no tile in the catalog has “qwertz” in it\. .*\n\nrectangle, 12 x 3 in as measured: 10 colors/); assert.match(await call('find_products', { tones: 'qwertz' }), /^No series with three/);
  const out = await call('find_products', { tones: 'keystones 2 hexagon', suits: ['exterior'] }); assert.match(out, /^Only tile suited to outdoors by its maker\./); assert.match(out, /Outdoors: yes/); const ids = [...out.matchAll(/"product": "([^"]+)"/g)].map(m => m[1]); assert.ok(ids.length > 3 && ids.every(id => catalog().products.find(p => p.id === id)!.exterior === 'yes'));
  assert.match(await call('find_products', { tones: 'zellige neo 3 x 12', suits: ['exterior'] }), /but none suited to outdoors by its maker/); assert.match(await call('find_products', { tones: 'zellige neo 3 x 12' }), /Outdoors: its maker does not say/);
});
test('the tub drains at the end where the valve is', async () => {
  for (const end of ['left', 'right'] as const) {
    fresh(); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } }); const wall = job().surfaces.find(s => s.id.includes(`${end}-wall`))!.id; const text = await call('choose_fixtures', { finish: 'chrome', wall });
    const tub = job().parts.find(p => p.fixture?.slot === 'tub')!; assert.match(tub.name, new RegExp(`${end} drain`, 'i'), text); assert.match(text, new RegExp(`Its drain is on the ${end} as you stand before it, under the valve`));
    const other = catalog().products.find(p => p.id === tub.product)!.items.find(i => !new RegExp(end, 'i').test(i.name))!; assert.match(await call('choose_fixtures', { wall, swap: [{ place: 'tub', product: tub.product, item: other.sku }] }), /WRONG END: its drain is on the/);
  }
});
