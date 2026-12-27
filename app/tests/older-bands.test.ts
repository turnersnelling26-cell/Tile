// lay_tile says which bands were there before and still lie on the surface: a new band beside an old one, or a new wall under it, is easy to miss.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob, writeJob } from '../src/core/job.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const back = 'tub-surround-back-wall';
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };

test('a band from before is named when another is laid or the wall is laid anew, and it comes out as the answer says', async () => {
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } });
  assert.doesNotMatch(await call('lay_tile', { surfaces: [back], tile: 'white-gloss-3x6' }), /Laid before/);
  const band = (up: string) => call('lay_tile', { surfaces: [back], tile: 'sage-gloss-2x8', area: { left: '0 in', up, width: '60 in', height: '8 in' } });
  const first = await band('30 in'); assert.doesNotMatch(first, /Laid before/, first);
  const old = job().layers.find(l => l.type === 'field' && l.region)!; assert.ok(old, first);
  const second = await band('50 in'); assert.match(second, /Laid before and still there: /); assert.ok(second.includes(`${old.id} on ${back}`), second);
  const whole = await call('lay_tile', { surfaces: [back], tile: 'white-gloss-3x6' }), still = job().layers.filter(l => l.type === 'field' && l.region).length;
  assert.equal(/Laid before and still there/.test(whole), still > 0, whole);
  await call('edit_job', { changes: [{ at: `layers/${old.id}`, remove: true }] }); assert.ok(!job().layers.some(l => l.id === old.id));
});
