// What two designers who used the tools ran into on 2026-12-27: another tile laid than was asked for, walls that went along with the inside of a niche, lines between upright tile, the grout of a border, the front of a curb, and a tile named that lies nowhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { driftedFrom } from '../src/core/compose.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const shower = async () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'], back = walls[1], wide = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` });
const fieldOn = (surface: string) => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === surface)!;
const stacked = { product: 'marazzi-cotto-revival-glossy-stacked-handcrafted', item: 'Pollen Crackle, 1 x 6' }, laidAs = () => job().materials.find(m => m.id === fieldOn(back).material)!.name;

test('lay_tile lays the tile that was asked for, off its sheets where the pattern asks for that, or lays nothing and names what fits', async () => {
  await shower(); assert.doesNotMatch(await call('lay_tile', { surfaces: walls, tile: stacked, pattern: 'running-bond' }), /NOT the tile/); assert.match(laidAs(), /Pollen Crackle/); assert.equal(fieldOn(back).pattern.type, 'running-bond');
  const was = kept.get('j')!.text; await assert.rejects(call('lay_tile', { surfaces: walls, tile: stacked, pattern: 'four-sizes' }), /cannot be laid as .*nothing was laid\. It can be laid as grid, running-bond.*without “pattern” it is grid/); assert.equal(kept.get('j')!.text, was);
  await assert.rejects(call('lay_tile', { surfaces: walls, tile: stacked, pattern: 'hexagon' }), /cannot be laid as hexagon, and nothing was laid.*It can be laid as grid, running-bond/); assert.equal(kept.get('j')!.text, was); // another shape is refused as well, since later that day
});

test('moving the inside of a niche leaves the walls, moving the wall takes it along, and composed tile is painted again', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: wide('Petrolio'), pattern: 'grid' }); await call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  await call('compose', { surfaces: walls, with: job().surfaces.map(s => s.id).filter(id => /niche/.test(id)), tiles: { light: wide('Gesso'), dark: wide('Argilla') }, paint: [{ tiles: ['light'] }, { tiles: ['dark'], where: 'y < 10' }] });
  // Petrolio is the tile under the composition: every single one was given another color.
  assert.ok(job().layers.some(l => l.type === 'field' && /Petrolio/.test(job().materials.find(m => m.id === l.material)!.name)), 'otherwise this test shows nothing'); const checked = await call('check_job', {}); assert.doesNotMatch(checked, /Petrolio/); assert.match(checked, /Gesso/);
  const inside = fieldOn('shower-niche-back').id, of = () => walls.map(w => fieldOn(w));
  for (const how of [{ up: 'balanced' }, { up: 'tile-centered', round_corners: true }, { largest: true }]) {
    const was = of(), before = fieldOn('shower-niche-back').origin, said = await call('move_tile', { layer: inside, ...how }), what = JSON.stringify(how); assert.deepEqual(of(), was, what); assert.notDeepEqual(fieldOn('shower-niche-back').origin, before, what);
    assert.match(said, /walls round it stay/, what); assert.match(said, /painted again by its own recipe/, what); assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null }, what);
  }
  const was = fieldOn('shower-niche-back').origin; assert.match(await call('move_tile', { layer: fieldOn(back).id, up: 'full-last', round_corners: true }), /painted again by its own recipe/); assert.notDeepEqual(fieldOn('shower-niche-back').origin, was); assert.deepEqual(driftedFrom(job()), { surfaces: [], why: null });
});

test('lines between the columns of upright tile stand upright, at one height round the corners', async () => {
  await shower(); assert.match(await call('lay_tile', { surfaces: walls, tile: wide('Gesso'), pattern: 'grid', turned: 90, lines: { tile: stacked, every: 3 } }), /lines stand upright/);
  const j = job(), thin = layoutSurface(j, back).layers.flatMap(l => l.pieces).filter(p => /Pollen/.test(p.material.name)), b = thin.map(p => bounds([p.whole])); assert.ok(thin.length > 20); assert.ok(b.every(x => x.y1 - x.y0 > 5 * (x.x1 - x.x0)));
  const at = [...new Set(b.map(x => Math.round(x.x0)))].sort((p, q) => p - q), steps = at.slice(1).map((x, i) => x - at[i]); assert.ok(at.length > 3); assert.ok(Math.max(...steps) - Math.min(...steps) <= 1, steps.join()); assert.equal(new Set(walls.map(w => fieldOn(w).origin[1])).size, 1);
  await assert.rejects(call('lay_tile', { surfaces: walls, tile: wide('Gesso'), pattern: 'grid', turned: 45, lines: { tile: stacked, every: 3 } }), /give 90 for upright lines/);
});

test('a border takes the grout of the field it lies in, unless told otherwise', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: wide('Petrolio'), pattern: 'grid', grout: 'grout-charcoal' }); const add = (more: object) => call('edit_job', { changes: [{ at: 'layers', add: { type: 'border', surface: back, material: 'sage-gloss-2x8', ...more } }] });
  await add({ name: 'One' }); await add({ name: 'Two', grout: 'grout-white' }); assert.deepEqual(job().layers.filter(l => l.type === 'border').map(l => l.grout), ['grout-charcoal', 'grout-white']);
});

test('on top of a curb “front” is the side of the entrance and “back” that of the shower', async () => {
  for (const [name, faces] of [['front', 'shower-curb-outside'], ['back', 'shower-curb-inside']]) {
    await shower(); await call('lay_tile', { surfaces: ['shower-curb-top'], tile: 'white-gloss-3x6' }); await call('set_material', { name: 'Edge profile', type: 'strip', color: '#888888' }); const strip = job().materials.find(m => m.type === 'strip')!.id;
    await call('set_behind_and_edges', { trim: { strip, at: [{ surface: 'shower-curb-top', sides: [name] }] } }); const said = (await call('read_job', { item: 'sides/shower-curb-top' })).split('\n').filter(t => /Edge profile/.test(t)); assert.equal(said.length, 1, name); assert.match(said[0], new RegExp(`\\(${name}, .*${faces}`));
  }
});
