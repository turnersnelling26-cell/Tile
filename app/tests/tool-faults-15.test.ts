// Faults mended by hand on 2026-12-27: wall tile on a curb is told as what it is, in Spanish too; a tub that stands free; the wall of the room over a half wall; niche rows once the curb is fitted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { suitability } from '../src/core/checks.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { beginSession } from '../src/core/session.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches } from '../src/core/units.ts';
import { translator } from '../src/install/spanish.ts';
import { shellOf } from '../src/view/shell.ts';
import { catalog } from '../server/catalog.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const begin = (spot: 'shower' | 'tub', words: string, sizes = '5 by 3 feet') => beginSession(catalog(), { spot, sizes, words });

test('wall tile on a curb says that one steps there, and a floor is still called a floor', () => {
  const { job } = begin('shower', 'white tile'), tile = { ...job.materials.find(m => m.type === 'tile')!, floors: 'no' as const }, grout = job.materials.find(m => m.type === 'grout')!.id;
  const laid: Job = { ...job, materials: job.materials.map(m => m.id === tile.id ? tile : m), layers: ['shower-curb-top', 'shower-floor'].map((s, i) => newField(`l${i}`, 'Field', s, tile.id, grout)) }, said = (s: string) => suitability(laid, s).find(x => x.unsuitable && /floors/.test(x.text))!.text;
  assert.equal(said('shower-curb-top'), `${tile.name} is marked as not suitable for floors, and one steps or sits here. Lay a tile that its maker allows on floors.`); assert.equal(said('shower-floor'), `${tile.name} is marked as not suitable for floors.`);
  const es = translator(laid); for (const s of [said('shower-curb-top'), said('shower-floor'), said('shower-curb-top').replace(' is marked', ', Other tile are marked')]) assert.match(String(es(s)), /no aptos? para pisos/);
});

test('before a tub that stands free the size is that of the wall', () => {
  const free = begin('tub', 'a freestanding tub', '9 feet wide').now, usual = begin('tub', 'white tile', '5 by 2.5 feet').now;
  assert.equal(free.free, true); assert.equal(free.drawn.depth, undefined); assert.ok(Math.abs(free.drawn.width! - inches(108)) < 1); assert.equal(usual.free, undefined); assert.ok(usual.drawn.depth);
});

test('no wall of the room goes on above a half wall, which has a body; a wainscot keeps the wall over it', () => {
  for (const side of ['left', 'right'] as const) {
    const { job } = begin('shower', `half wall on the ${side}`), id = `shower-${side}-wall`, shell = shellOf(job)!; assert.equal(shell.recess, null); assert.ok(!shell.outer.has(id)); assert.ok(!shell.beside.has(id), 'nothing is painted over it');
    assert.ok(side === 'left' ? shell.box.p0 < shell.held.p0 - 500 : shell.box.p1 > shell.held.p1 + 500, 'the room goes on past it');
    const past = shell.beside.get('shower-back-wall')!.flatMap(p => p.outer).map(p => toRoom(job.surfaces.find(s => s.id === 'shower-back-wall')!, p)[0]); assert.ok(side === 'left' ? Math.min(...past) < -500 : Math.max(...past) > inches(60) + 500, 'the wall behind runs on past the half wall');
    const body = job.things.find(t => t.name === 'Half wall')!, wall = job.surfaces.find(s => s.id === id)!, xs = wall.outline.map(p => toRoom(wall, p)[0]); assert.ok(Math.abs(body.size[2] - inches(42)) < 1);
    assert.ok(side === 'left' ? body.at.x <= xs[0] && body.at.x > xs[0] - inches(5) : body.at.x >= xs[0] && body.at.x < xs[0] + inches(5), `${body.at.x} beside ${xs[0]}`);
  }
  const { job } = begin('shower', 'white tile'), low: Job = { ...job, surfaces: job.surfaces.map(s => s.type === 'wall' ? { ...s, wet: false, outline: s.outline.map(([x, y]) => [x, Math.min(y, 1000)] as [number, number]) } : s) }; assert.ok(shellOf(low)!.outer.has('shower-left-wall')); assert.ok(shellOf(job)!.recess);
});

test('niche rows stay level with the wall when the curb is fitted, and when the tile is then moved', async () => {
  const kept = new Map<string, { text: string; rev: string }>(); let saves = 0; const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
  const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text), call = async (name: string, args: Record<string, unknown>) => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in', height: '84 in' } });
  const walls = job().surfaces.filter(s => s.type === 'wall').map(s => s.id), wall = 'shower-back-wall', field = (id: string) => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id)!, z = (id: string) => toRoom(job().surfaces.find(s => s.id === id)!, field(id).origin)[2], foot = () => job().surfaces.find(s => s.id === wall)!.place.z;
  await call('lay_tile', { surfaces: walls, tile: { product: 'daltile-stagecraft-undulated-glossy-picket', item: '1469PKT312UNDGL' } }); await call('put_in_wall', { surface: wall, add: 'niche', centered: true, up: '44 in', width: '12 in', height: '20 in', depth: '3.5 in', whole_tile: true });
  const level = (when: string) => assert.ok(Math.abs(z(wall) - z('shower-niche-back')) < 0.1, `${when}: ${z(wall)} and ${z('shower-niche-back')}`), was = foot(); level('laid');
  await call('build_up', { fit_curb: true }); assert.ok(foot() > was + 10, 'the shower went up'); level('curb fitted'); await call('move_tile', { layer: field(wall).id, largest: 'everywhere' }); level('moved');
});
