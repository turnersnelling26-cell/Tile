// What the client who changed her mind in seven messages ran into on 2026-12-27: a valve out of reach of the bench, a grout in too many words, shapes she did not want, and tile for a shower floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { seatReach } from '../src/core/seatReach.ts';
import { makeTools } from '../server/tools.ts';

const dir = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse(name === 'find_products' ? args : { job: 'j', ...args }))).text; };
const shower = async (more: Record<string, unknown> = {}) => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', ...more } }); };
const walls = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'];

test('what is out of reach of the seat is said by every tool that puts it there', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  assert.doesNotMatch(await call('choose_fixtures', { finish: 'chrome', wall: walls[2] }), /OUT OF REACH/); assert.deepEqual(seatReach(job()), []);
  await shower({ bench: { along: 'left', depth: '15 in', height: '18 in' } }); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' });
  const far = await call('choose_fixtures', { finish: 'chrome', wall: walls[2] }); assert.match(far, /OUT OF REACH for somebody who sits on .*valve/i);
  const valve = seatReach(job()).find(r => /valve/i.test(r.name))!; assert.ok(!valve.ok); assert.ok(Math.abs(valve.aside - 45 * 25.4) < 30, `${valve.aside}`);
  assert.match(await call('check_job', {}), /OUT OF REACH/); assert.match(await call('accessible', { show: 'check' }).catch(() => call('accessible', {})), /OUT OF REACH/);
  assert.match(await call('put_in_wall', { surface: walls[0], add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' }), /OUT OF REACH/); assert.ok(seatReach(job()).find(r => /niche/i.test(r.name))!.ok, 'the niche over the bench');
});

test('too many words for a grout leave out what no grout says', async () => {
  await shower(); const said = await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', grout: 'warm light grey-green' }); assert.match(said, /No grout has all of these words, so it was looked for as “.*”, without: /);
  await assert.rejects(call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', grout: 'flurbish wobbly' }));
});

test('a search for a shower floor shows only what its maker allows there', async () => {
  const said = await call('find_products', { shelf: 'tile', text: 'hexagon', suits: ['shower_floor'], most: 10 }), ids = catalog.products.filter(p => said.includes(p.id)); assert.ok(ids.length); const ok = new Set(catalog.products.filter(p => p.showerFloor === 'yes').map(p => p.id));
  for (const line of said.split('\n').filter(l => /^- /.test(l))) { const id = catalog.products.map(p => p.id).filter(id => line.includes(id)).sort((a, b) => b.length - a.length)[0]; if (id) assert.ok(ok.has(id), line); }
});

test('shapes that are not wanted are not offered to go with a wall', async () => {
  await shower(); await call('lay_tile', { surfaces: walls, tile: { product: 'marazzi-zellige-neo-handcrafted-glossy', item: 'Petrolio, 3 x 12' }, pattern: 'running-bond' }); const way = async (without?: string[]) => { const j = kept.get('j')!; await call('carry_idea', { take: 'calm', ...without ? { without } : {} }); const shapes = job().materials.filter(m => job().layers.some(l => 'material' in l && l.material === m.id)).map(m => m.shape); kept.set('j', j); return shapes; };
  assert.ok((await way()).includes('hexagon') || (await way()).includes('round'), 'otherwise this test shows nothing'); const left = await way(['hexagon', 'round']); assert.ok(!left.includes('hexagon') && !left.includes('round'), left.join());
});


test('a start that leaves strips is told of a better one, and largest: true is understood', async () => {
  await shower({ width: '57 in', depth: '32 1/2 in' }); const said = await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); assert.match(said, /A BETTER START is there for .*shower-[a-z-]+-tile \(smallest cut .* in now, .* in then\).*: move_tile/);
  const [, id] = /there for (\S+) \(/.exec(said)!, before = kept.get('j')!.text; await call('move_tile', { layer: id, largest: true }); assert.notEqual(kept.get('j')!.text, before);
  await shower({ width: '60 in' }); assert.doesNotMatch(await call('lay_tile', { surfaces: ['shower-back-wall'], tile: 'sand-matte-12x12', pattern: 'grid' }), /BETTER START/);
});

test('composing in another series names what still has the old tile', async () => {
  const of = (color: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${color}, 3 x 12` }); await shower(); await call('lay_tile', { surfaces: walls, tile: of('Gesso') }); await call('put_in_wall', { surface: walls[1], add: 'niche', centered: true, up: '42 in', width: '12 in', height: '12 in' });
  await call('compose', { surfaces: walls, tiles: { a: of('Gesso'), b: of('Lana') }, paint: [{ tiles: ['a', 'b'], tone: 'y / h' }] });
  const said = await call('compose', { surfaces: walls, tiles: { a: of('Petrolio'), b: of('Cielo') }, paint: [{ tiles: ['a', 'b'], tone: 'y / h' }] }); assert.match(said, /^LEFT IN THE OLD TILE: .*niche.* still have .*Gesso/i);
  const inside = job().surfaces.filter(s => /niche/.test(s.id)).map(s => s.id); assert.doesNotMatch(await call('compose', { surfaces: walls, with: inside, tiles: { a: of('Petrolio'), b: of('Cielo') }, paint: [{ tiles: ['a', 'b'], tone: 'y / h' }] }), /LEFT IN THE OLD/);
});

test('light set while one of several designs is open is said to be for all of them', async () => {
  await shower(); await call('choices', { add: { name: 'Second' } }); assert.match(await call('edit_job', { changes: [{ at: 'lighting', set: { mood: 'graze' } }] }), /it is now this way in every design of this job/);
  await shower(); assert.doesNotMatch(await call('edit_job', { changes: [{ at: 'lighting', set: { mood: 'graze' } }] }), /every design/);
});
