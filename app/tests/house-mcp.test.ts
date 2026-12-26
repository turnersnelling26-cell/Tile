// A house in one tile over MCP: rooms stood behind each other’s doorways, rows that run on, a joint where tile runs too far through a doorway, cabinets that stand nowhere, and tile under them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; };

test('rooms are put behind doorways, and one tile runs through them', async () => {
  const job = 'house', door = (wall: string, across: string, next = 'tile') => ({ type: 'door', wall, across, width: '3 ft', next }); await good('create_job', { name: 'House' });
  await good('add_space', { job, name: 'Living', space: { kind: 'room', width: '22 ft', depth: '16 ft', holes: [door('right', '3 ft')] } });
  const bad = await call('add_space', { job, name: 'Den', space: { kind: 'room', width: '10 ft', depth: '16 ft', holes: [door('front', '3 ft')] }, behind: { floor: 'living-floor', door: 'door' } }); assert.ok(bad.failed); assert.match(bad.text, /no doorway on the side towards Living floor\. Give it among its “holes”, on the left wall/);
  assert.match(await good('add_space', { job, name: 'Den', space: { kind: 'room', width: '10 ft', depth: '16 ft', holes: [door('left', '8 ft')] } }), /no floor of the job lies behind it yet\. Add the room there with “behind”/); await good('undo', { job });
  assert.match(await good('add_space', { job, name: 'Den', space: { kind: 'room', width: '10 ft', depth: '16 ft', holes: [door('left', '8 ft')] }, behind: { floor: 'living-floor', door: 'door' } }), /Den floor goes on 4 1\/2 in into the doorway to Living floor.*1\.1[23] sq ft/);
  assert.doesNotMatch(await good('lay_tile', { job, surfaces: 'floors', tile: 'charcoal-matte-12x24' }), /do not run on/);
  assert.match(await good('movement_joints', { job, put: true }), /Den floor: a joint in the doorway \(Door\), because tile ran 32 ft 4 1\/2 in/);
  assert.match(await good('move_tile', { job, layer: 'living-floor-tile', across: 'full-first' }), /Moved with it, because the tile runs on through the doorways: Den floor/); assert.doesNotMatch(await good('check_job', { job }), /do not run on|without a movement joint/);
  const add = (x: string, y: string) => good('edit_job', { job, changes: [{ at: 'things', add: { preset: 'base-cabinets', surface: 'living-floor', name: 'Island', at: { x, y, z: 0 }, size: ['84 in', '40 in', '34.5 in'] } }] });
  assert.match(await add('5 ft', '6 ft'), /LOOK: Island does not stand on a floor.*Living floor reaches from x 0 in to 264 in and from y -192 in \(front\) to 0 in/); await good('undo', { job }); assert.doesNotMatch(await add('60 in', '-60 in'), /LOOK/);
  const said = await good('buying_list', { job }), cut = /edit_job with (\{.*\})\./.exec(said); assert.match(said, /ASK: tile, mat and mortar are counted under Island \(23\.33 sq ft\)/); await good('edit_job', { job, changes: [JSON.parse(cut![1])] }); assert.doesNotMatch(await good('buying_list', { job }), /ASK: tile/);
});
