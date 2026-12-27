// The tile map as a program meets it over MCP: a composed shower, its rows in words and the page as a picture, and the same page in the saved package.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 180000 }), all = a.content as { text?: string; data?: string }[]; return { failed: a.isError === true, text: all.map(c => c.text ?? '').join(''), picture: all.find(c => c.data)?.data }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a; };

test('a composed shower can be read out row by row, and seen as the setter gets it', async () => {
  const of = (name: string) => ({ product: 'marazzi-zellige-neo-handcrafted-glossy', item: `${name}, 3 x 12` }), surfaces = ['shower-left-wall', 'shower-back-wall', 'shower-right-wall'];
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' } } }); await good('lay_tile', { job: 'bath', surfaces, tile: of('Petrolio'), pattern: 'running-bond' });
  assert.match((await good('tile_map', { job: 'bath' })).text, /No surface of this job needs a tile map/);
  await good('compose', { job: 'bath', surfaces, tiles: { deep: of('Petrolio'), pale: of('Gesso') }, paint: [{ tiles: ['deep', 'pale'], tone: 'y / h' }] });
  const list = await good('tile_map', { job: 'bath' }); for (const s of surfaces) assert.ok(list.text.includes(`(${s})`)); assert.equal(list.picture, undefined);
  const map = await good('tile_map', { job: 'bath', surface: surfaces[1] }), rows = [...map.text.matchAll(/^Row (−?\d+) \((\d+)\): (.*)$/gm)], job = readJob((await app.read('bath')).text), pieces = layoutSurface(job, surfaces[1]).layers.find(l => l.layer.type === 'field')!.pieces;
  assert.ok(map.picture && Buffer.from(map.picture, 'base64').length > 50000); assert.equal(rows.reduce((n, r) => n + +r[2], 0), new Set(pieces.map(p => p.tile)).size); assert.match(map.text, /^A = .*Zellige/m);
  const said = /^How far up the bottom edge of each row is, .*: (row .*)\.$/m.exec(map.text)!, up = [...said[1].matchAll(/row (−?\d+) at ([^,]+)/g)]; assert.ok(up.length >= rows.length - 2); assert.match(up[1][2], /in$/);
  for (const [, , n, said] of rows) assert.equal([...said.matchAll(/(\d+)[A-Z]/g)].reduce((t, m) => t + +m[1], 0), +n);
  assert.equal([...(await good('tile_map', { job: 'bath', surface: surfaces[1], rows: [2, 3], picture: false })).text.matchAll(/^Row \d+ \(/gm)].length, 2); assert.ok((await call('tile_map', { job: 'bath', surface: 'nowhere' })).failed);
});
