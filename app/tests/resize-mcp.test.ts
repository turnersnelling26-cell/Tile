// “The 3 feet includes the curb”, as a program says it: one call, and the drawing is right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, bad = async (args: Record<string, unknown>, says: RegExp) => { const a = await call('resize_space', args); assert.equal(a.failed, true, a.text); assert.match(a.text, says); };
const read = async (id: string) => readJob((await app.read(id)).text);

test('a shower that is drawn gets its right depth in one call, with niche and tile', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' }, curb: { height: '4 1/2 in', width: '4 1/2 in' }, niches: [{ wall: 'left', across: '10 in', up: '44 in', width: '12 in', height: '12 in', depth: '3 1/2 in' }] } });
  assert.match(await good('resize_space', { job: 'bath' }), /- Shower: 60 in wide, 36 in deep inside, 40 1\/2 in with the curb/);
  const before = await read('bath'); await bad({ job: 'bath', depth: '14 in' }, /no longer fits/); await bad({ job: 'bath', space: 'Kitchen', width: '50 in' }, /There are: Shower/); await bad({ job: 'bath', depth: '30 in', depth_with_curb: '36 in' }, /not both/);
  assert.deepEqual((await read('bath')).surfaces, before.surfaces, 'what is refused changes nothing');
  await good('lay_tile', { job: 'bath', surfaces: ['shower-left-wall'], tile: before.materials.find(m => m.type === 'tile')!.id });
  const said = await good('resize_space', { job: 'bath', space: 'shower', depth_with_curb: '36 in' }); assert.match(said, /Now: Shower: 60 in wide, 31 1\/2 in deep inside, 36 in with the curb/); assert.match(said, /layer [^\n]*\n *cuts at the edges/);
  const after = await read('bath'), size = (s: { outline: number[][] }) => [0, 1].map(i => Math.max(...s.outline.map(p => p[i])) - Math.min(...s.outline.map(p => p[i]))), niche = (j: typeof after) => j.surfaces.filter(s => /niche/.test(s.id)); assert.deepEqual(after.surfaces.map(s => s.id), before.surfaces.map(s => s.id)); assert.ok(niche(after).length > 3);
  niche(after).forEach((s, i) => size(s).forEach((v, k) => assert.ok(Math.abs(v - size(niche(before)[i])[k]) < 0.05, s.id)));
  assert.match(await good('resize_space', { job: 'bath', depth_with_curb: '36 in' }), /that size already/); await good('undo', { job: 'bath' }); assert.match(await good('resize_space', { job: 'bath' }), /36 in deep inside/);
});
