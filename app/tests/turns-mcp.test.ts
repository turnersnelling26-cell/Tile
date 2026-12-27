// Turning tiles, and composing again, as a program meets it over MCP.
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
const read = async (id: string) => readJob((await app.read(id)).text), field = async () => { const l = (await read('bath')).layers.find(l => l.surface === 'shower-back-wall'); assert.ok(l?.type === 'field'); return l; };

test('compose turns tile, keeps its recipe, and does it again in one step', async () => {
  const back = 'shower-back-wall'; await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' } } });
  await good('lay_tile', { job: 'bath', surfaces: [back], tile: 'sand-matte-12x12', pattern: 'grid' });
  assert.match((await call('compose', { job: 'bath', again: true })).text, /Nothing is composed in this job yet/); assert.match((await call('compose', { job: 'bath', surfaces: [back], turn: 'swirl' })).text, /There is: circles, /);
  assert.match(await good('compose', { job: 'bath', surfaces: [back], turn: 'circles' }), /\d+ of them turned/); const first = await field(); assert.ok(first.turns!.length > 10); assert.match(await good('read_job', { job: 'bath' }), /COMPOSED[^]*over shower-back-wall, in inches: .*"circles"/);
  await good('compose', { job: 'bath', tiles: { a: 'sand-matte-12x12' }, paint: [{ tiles: ['a'] }] }); assert.deepEqual((await field()).turns, first.turns, 'colors alone leave the turns');
  await good('compose', { job: 'bath', turn: [{ turn: 'mod(col + row, 4)', where: 'y > h / 2' }] }); assert.notDeepEqual((await field()).turns, first.turns);
  const recipe = JSON.parse(await good('read_job', { job: 'bath', item: 'composed' })); assert.deepEqual(recipe[0].tiles, { a: 'sand-matte-12x12' }); assert.equal(recipe[0].turn[0].where, 'y > h / 2');
  const before = await field(); await good('lay_tile', { job: 'bath', surfaces: [back], tile: 'sand-matte-12x12', pattern: 'grid' }); assert.equal((await field()).turns, undefined); await good('compose', { job: 'bath', again: true }); assert.ok((await field()).turns!.length > 5); assert.ok(before.turns);
  await good('undo', { job: 'bath' }); assert.equal((await field()).turns, undefined, 'one step of Undo');
});
