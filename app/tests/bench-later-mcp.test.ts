// A customer changes their mind: the wall is longer, and now a bench is wanted. One call each, and one step back.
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
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, bad = async (name: string, args: Record<string, unknown>, says: RegExp) => { const a = await call(name, args); assert.equal(a.failed, true, a.text); assert.match(a.text, says); };
const read = async (id: string) => readJob((await app.read(id)).text);

test('a backsplash: wider, up to the ceiling, and back', async () => {
  await good('create_job', { name: 'Kitchen' }); await good('add_space', { job: 'kitchen', space: { kind: 'backsplash', width: '10 ft', height: '18 in' } }); const before = await read('kitchen');
  assert.match(await good('resize_space', { job: 'kitchen' }), /Backsplash: 120 in wide along the counter, tile 18 in high over the counter, from 36 in/);
  assert.match(await good('resize_space', { job: 'kitchen', width: '11 ft 4 in' }), /Now: Backsplash: 136 in wide/); const up = await good('resize_space', { job: 'kitchen', height: 'ceiling' }); assert.match(up, /tile 60 in high/); assert.match(up, /8 ft over the floor was taken/);
  await bad('resize_space', { job: 'kitchen', depth: '20 in' }, /no depth/); await good('undo', { job: 'kitchen' }); await good('undo', { job: 'kitchen' }); assert.deepEqual((await read('kitchen')).surfaces, before.surfaces);
});

test('a bench in a drawn shower: in, another size, with the shower wider, and out', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' } } }); const before = await read('bath');
  await good('lay_tile', { job: 'bath', surfaces: ['shower-left-wall'], tile: 'white-gloss-3x6' }); await bad('seat_or_shelf', { job: 'bath', add: 'bench' }, /which wall/); await bad('seat_or_shelf', { job: 'bath', add: 'bench', surface: 'shower-left-wall', side: '14 in' }, /“depth”/);
  assert.match(await good('seat_or_shelf', { job: 'bath', add: 'bench', surface: 'shower-left-wall' }), /36 in long, 14 in deep, front edge 18 in above the floor\.\nTiled like the wall/);
  assert.match(await good('seat_or_shelf', { job: 'bath', change: 'shower-bench-seat', depth: '12 in' }), /12 in deep, front edge 18 in/); assert.match(await good('resize_space', { job: 'bath', width: '66 in' }), /Now: Shower: 66 in wide/); assert.ok((await read('bath')).surfaces.some(s => s.id === 'shower-bench-end'));
  await good('resize_space', { job: 'bath', width: '60 in' }); await good('seat_or_shelf', { job: 'bath', remove: 'shower-bench-front' }); assert.deepEqual((await read('bath')).surfaces.map(s => s.id), before.surfaces.map(s => s.id)); await bad('seat_or_shelf', { job: 'bath', remove: 'shower-bench-front' }, /no bench/);
});
