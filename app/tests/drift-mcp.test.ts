// A free edge of tile, and one tile drifting into another, as a program meets it over MCP.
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
const layers = async () => readJob((await app.read('wall')).text).layers.filter(l => l.type === 'field');

test('drift_tile makes a free edge, fills it with another tile, does it again, and undoes it in one step', async () => {
  const wall = 'backsplash-back-wall'; await good('create_job', { name: 'Wall' }); await good('add_space', { job: 'wall', space: { kind: 'backsplash', width: '72 in', height: '24 in' } }); await good('lay_tile', { job: 'wall', surfaces: [wall], tile: 'white-hex-2', pattern: 'hexagon' });
  const whole = await layers(); assert.match((await call('drift_tile', { job: 'wall', again: true })).text, /No tile ends freely in this job yet/); assert.match((await call('drift_tile', { job: 'wall', surfaces: [wall], where: 'above(hill)' })).text, /hill/); assert.match((await call('drift_tile', { job: 'wall', surfaces: [wall], where: 'y > 90' })).text, /leaves no tile at all/);
  const free = await good('drift_tile', { job: 'wall', surfaces: [wall], where: 'above(edge) < 0', shapes: { edge: { line: [[0, 14], [36, 18], [72, 12]] } } }); assert.match(free, /the wall is bare there/); assert.match(free, /glazed or finished sides/); assert.match(free, /caulk/);
  const [one] = await layers(); assert.ok(one.kept!.omit.length > 50); assert.match(await good('read_job', { job: 'wall' }), /ends along its own tiles where “above\(edge\) < 0”/); assert.match(await good('buying_list', { job: 'wall' }), /Its edge shows along/);
  await good('undo', { job: 'wall' }); assert.deepEqual(await layers(), whole, 'one step of Undo');
  const into = await good('drift_tile', { job: 'wall', surfaces: [wall], where: 'smooth(50, 25, x)', into: { tile: 'white-gloss-3x6' } }); assert.match(into, /pieces? of it cut round the outlines/); assert.match(into, /so it is bedded .* thick for level faces/, 'the hexagon is thinner than the subway tile'); assert.doesNotMatch(into, /proud of/);
  const two = await layers(); assert.equal(two.length, 2); assert.equal(two[0].material, 'white-gloss-3x6'); await good('drift_tile', { job: 'wall', again: true }); assert.deepEqual((await layers())[1].kept, two[1].kept);
  await good('lay_tile', { job: 'wall', surfaces: [wall], tile: 'white-gloss-3x6' }); assert.equal((await layers()).length, 1, 'tile laid anew takes the place of both');
});
test('drift_tile names “tidy” when narrow pieces come out, and with it moves the line and says so', async () => {
  const wall = 'backsplash-back-wall', narrow = async () => Number(/(\d+) cut pieces? ha(?:s|ve) a part narrower/.exec(await good('check_job', { job: 'wall' }))?.[1] ?? 0); await good('lay_tile', { job: 'wall', surfaces: [wall], tile: 'white-hex-2', pattern: 'hexagon' });
  const plain = await good('drift_tile', { job: 'wall', surfaces: [wall], where: 'y < 6 + x / 6', into: { tile: 'white-gloss-3x6' } }), before = await narrow(); assert.ok(before > 0); assert.match(plain, /too narrow to cut well\. Call drift_tile once more with "again": true, "tidy": true/);
  assert.match((await call('drift_tile', { job: 'wall', again: true, tidy_within: '1 in' })).text, /goes with "tidy": true/);
  const tidy = await good('drift_tile', { job: 'wall', again: true, tidy: true, tidy_within: '1 1/2 in' }), after = await narrow(); assert.match(tidy, new RegExp(`Tidy: ${before} narrow pieces?`)); assert.match(tidy, new RegExp(`${after} narrow pieces?.* now\\.`)); assert.ok(after < before, `${before} to ${after}`); assert.match(tidy, after ? /None of the places tried is clean\. Left:/ : /0 narrow pieces/);
  const kept = (await layers())[1].kept; await good('drift_tile', { job: 'wall', again: true }); assert.deepEqual((await layers())[1].kept, kept, 'the same once more keeps what was found');
});
