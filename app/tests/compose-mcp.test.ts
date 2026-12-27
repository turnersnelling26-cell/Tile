// `compose` as a program meets it over MCP: a whole wall from real tile.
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
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; };
const read = async (id: string) => readJob((await app.read(id)).text);


test('compose shades a shower round its corners with products of the catalog', async () => {
  const Z = 'marazzi-zellige-neo-handcrafted-glossy', of = (name: string) => ({ product: Z, item: `${name}, 3 x 12` }), surfaces = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'];
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' } } });
  const ask = { job: 'bath', surfaces, tiles: { deep: of('Petrolio'), pale: of('Gesso') }, paint: [{ tiles: ['deep', 'pale'], tone: 'y / h' }] };
  const bare = await call('compose', ask); assert.ok(bare.failed); assert.match(bare.text, /Lay it first/);
  await good('lay_tile', { job: 'bath', surfaces, tile: of('Petrolio'), pattern: 'running-bond', turned: 90 });
  assert.match(await good('compose', ask), /Composed over .*tiles:[^]*Petrolio[^]*%/);
  const job = await read('bath'), swaps = job.layers.filter(l => surfaces.includes(l.surface)).map(l => l.type === 'field' ? l.swaps.length : 0); assert.equal(swaps.length, 3); assert.ok(swaps.every(n => n > 10));
  const wrong = await call('compose', { ...ask, paint: [{ tiles: ['deep'], tone: 'height' }] }); assert.ok(wrong.failed); assert.match(wrong.text, /there is no “height”/); assert.deepEqual(await read('bath'), job);
  assert.match(await good('buying_list', { job: 'bath' }), /Gesso/);
});
