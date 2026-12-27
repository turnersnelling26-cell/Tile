// More of what fresh AI designers missed on 2026-12-27: a tile by its color whatever its maker calls it, a balanced start in one word, and being told when a surface took no color.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { findProducts, joinCatalog, tileSeries } from '../src/core/products.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { byColor, wantedColor } from '../src/core/nearColor.ts';
import { makeTools } from '../server/tools.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(name === 'find_products' ? args : { job: 'j', ...args }))).text; };
const shower = async (more: Record<string, unknown> = {}) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', ...more } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], Z = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });

test('a tile is found by its color, whatever its maker calls it', async () => {
  const all = findProducts(catalog, { shelf: 'tile' }), near = byColor(all, wantedColor('deep teal')!.color);
  assert.ok(near.slice(0, 5).some(n => n.items[0].name.startsWith('Mystique'))); assert.ok(near.slice(1).every((n, i) => n.gap > 40 || near[i].gap < n.gap + 25));
  const series = Map.groupBy(near, n => `${n.product.maker}/${tileSeries(n.product)}`); assert.ok([...series.values()].every(l => l.length <= 2), 'no series fills the list');
  const said = await call('find_products', { color: 'dark moss green', text: 'glossy', suits: ['wet'], most: 6 }); assert.match(said, /stands for “dark moss green”/); assert.match(said, /Cyclade #\w{6}, the same to the eye: daltile-mythology-glossy-picket; 2 x 5/); assert.equal(said.match(/^- /gm)!.length, 6);
  assert.match(await call('find_products', { color: '#ff00ff' }), /Nothing in the catalog really has this color/);
  await assert.rejects(call('find_products', { color: 'vermouth' }), /Give it as hex/); assert.match(await call('find_products', { color: '#6e2b2a', most: 3 }), /^Tile nearest to #6e2b2a, over all series/);
  await assert.rejects(call('find_products', { color: 'sage', pattern: 'any' }), /not both/);
});

test('balanced is a tile or a joint on the middle, whichever leaves the larger cuts', async () => {
  for (const width of ['60 in', '57 in', '52 1/2 in', '49 in']) {
    await shower({ width }); await call('lay_tile', { surfaces: ['shower-back-wall'], tile: 'sand-matte-12x12', pattern: 'grid' }); const layer = () => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === 'shower-back-wall')!;
    const ends = () => { const l = layoutSurface(job(), 'shower-back-wall').layers.find(x => x.layer.id === layer().id)!.pieces.map(p => { const xs = p.shape.outer.map(q => q[0]); return [Math.min(...xs), Math.max(...xs)]; }), x0 = Math.min(...l.map(p => p[0])), x1 = Math.max(...l.map(p => p[1])); return [l.filter(p => p[0] < x0 + 1).map(p => p[1] - p[0])[0], l.filter(p => p[1] > x1 - 1).map(p => p[1] - p[0])[0]]; };
    const cuts: Record<string, number[]> = {}; for (const across of ['tile-centered', 'joint-centered', 'balanced']) { await call('move_tile', { layer: layer().id, across }); cuts[across] = ends(); }
    assert.ok(Math.abs(cuts.balanced[0] - cuts.balanced[1]) < 1, `${width}: ${cuts.balanced}`); assert.ok(cuts.balanced[0] > Math.max(cuts['tile-centered'][0], cuts['joint-centered'][0]) - 1, `${width}: ${JSON.stringify(cuts)}`);
  }
});

test('compose names a surface whose tile took none of its colors', async () => {
  await shower(); const floor = job().surfaces.find(s => s.type === 'floor' && s.wet)!.id; await call('lay_tile', { surfaces: walls, tile: Z('Gesso') }); await call('lay_tile', { surfaces: [floor], tile: 'white-hex-2', pattern: 'hexagon' });
  const said = await call('compose', { surfaces: walls, with: [floor], tiles: { a: Z('Gesso'), b: Z('Petrolio') }, paint: [{ tiles: ['a', 'b'], tone: 'y / h' }] }); assert.match(said, /NOT COLORED: .*floor.*another shape or size/i);
  assert.doesNotMatch(await call('compose', { surfaces: walls, with: [], tiles: { a: Z('Gesso'), b: Z('Petrolio') }, paint: [{ tiles: ['b'], where: 'y > 1000' }] }), /NOT COLORED/);
});

test('undo after opening another design says that only the opening went back', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: Z('Gesso') }); await call('choices', { add: { name: 'Second' } }); const first = job().choices!.find(c => c.id !== job().openChoice)!; await call('choices', { open: first.id });
  assert.match(await call('undo', {}), /so “Second” is open again\. For the change before that, undo once more/); assert.notEqual(job().openChoice, first.id);
  await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); assert.doesNotMatch(await call('undo', {}), /open again/);
});

test('the id of a tile of the job, sent as a product, is told the way out', async () => {
  await shower(); await assert.rejects(call('lay_tile', { surfaces: walls, tile: { product: 'white-gloss-3x6' } }), /give the id alone/);
});

test('a band that cuts its own tile says which height takes whole rows', async () => {
  await shower(); await call('lay_tile', { surfaces: ['shower-back-wall'], tile: 'sand-matte-12x12', pattern: 'grid' }); const band = (height: string, width = '60 in') => call('lay_tile', { surfaces: ['shower-back-wall'], tile: Z('Gesso'), pattern: 'grid', area: { left: '0 in', up: '40 in', width, height } }), high = () => { const l = layoutSurface(job(), 'shower-back-wall').layers.at(-1)!; return Math.min(...l.pieces.map(p => { const ys = p.shape.outer.map(q => q[1]); return Math.max(...ys) - Math.min(...ys); })); };
  const said = await band('3 in'), fit = /At a height of 3 in, this part cuts its tile\. .* whole tile takes (.*?) \(1 row\)/.exec(said); assert.ok(fit, said); assert.ok(high() < 70);
  assert.doesNotMatch(await band(fit[1].replace('≈ ', '')), /cuts its tile/); assert.ok(high() > 74, `whole rows: ${high()}`);
  assert.match(await band('4 3/8 in', '20 in'), /At a height of .* or .*\(2 rows\).*\n?.*At a width of 20 in/s);
});
