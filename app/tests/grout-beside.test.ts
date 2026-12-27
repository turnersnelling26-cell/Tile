// Grout said by the tile it lies beside: “a little darker than the tile” came out much lighter, because no grout has the word “darker” (a contractor's trial, 27 December 2026). The same trial could not lay an ordinary bullnose as base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { besideTile, BESIDE_TILE } from '../src/core/grouts.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { startedJob } from '../src/core/starter.ts';
import { lab } from '../src/core/wear.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const tools = makeTools({ client, eyes: { look: async () => ({ jpeg: Buffer.from(''), failed: [] }) } as unknown as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };

test('darker and lighter than the tile are steps from its own color', () => {
  const l = (words: string) => lab(besideTile(words, '#94948f'))[0], own = lab('#94948f')[0];
  assert.ok(Math.abs(own - l('a little darker than the tile') - 8) < 1); assert.ok(Math.abs(own - l('darker') - 16) < 1); assert.ok(Math.abs(l('much lighter than the tile') - own - 30) < 1); assert.equal(besideTile('epoxy, warm gray', '#94948f'), 'epoxy, warm gray'); assert.ok(!BESIDE_TILE.test('dark warm gray'));
});

test('a real bullnose 3 in high is laid as the base of a room', async () => {
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'room', width: '86 in', depth: '126 in' } }); const floor = job().surfaces.find(s => s.type === 'floor')!.id;
  await call('lay_tile', { surfaces: [floor], tile: { product: 'msi-sande', item: 'NSANGRE1224' } }); await call('wall_base', { floor, product: 'msi-sande-bullnose', item: 'grey' });
  const base = job().layers.filter(l => l.type === 'field' && l.foot !== undefined); assert.equal(base.length, 4); assert.ok(base.every(l => l.type === 'field' && Math.abs(l.foot! - 76.2) < 1));
});

test('change_look and lay_tile find a grout a little darker or lighter than the tile that lies there', async () => {
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'room', width: '86 in', depth: '126 in' } });
  const floor = job().surfaces.find(s => s.type === 'floor')!.id, gray = { product: 'msi-sande', item: 'NSANGRE1224' };
  const gap = () => { const j = job(), f = j.layers.find(l => l.type === 'field' && l.surface === floor)!, color = (id: string) => lab(j.materials.find(m => m.id === id)!.color)[0]; return color((f as { material: string }).material) - color(f.grout); };
  await call('lay_tile', { surfaces: [floor], tile: gray, grout: 'a little darker than the tile' }); assert.ok(gap() > 2 && gap() < 15, `laid ${gap()}`);
  await call('change_look', { surface: floor, grout: 'much darker than the tile' }); assert.ok(gap() > 18, `much darker ${gap()}`);
  await call('change_look', { surface: floor, grout: { words: 'epoxy, a little lighter than the tile' } }); assert.ok(gap() < -2 && gap() > -16, `lighter ${gap()}`);
});
