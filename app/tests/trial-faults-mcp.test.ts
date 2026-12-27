// The small faults of the first trial in real Claude Code, as a program meets them over MCP.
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


test('sides are listed, bare walls compared, a niche goes to another wall, and tile is found in few words', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'point' }, niches: [{ wall: 'right', across: '10 in', up: '44 in', width: '12 in', height: '12 in', depth: '3 1/2 in' }] } });
  const sides = await good('read_job', { job: 'bath', item: 'sides/shower-right-wall' }); assert.match(sides, /- 1: bottom, .* corner with /); assert.match(sides, /can take trim where it shows/); assert.match(sides, /Opening [a-z0-9-]+ \(/);
  const no = await call('read_job', { job: 'bath', item: 'sides/nowhere' }); assert.ok(no.failed); assert.match(no.text, /There is no surface “nowhere”/);
  const before = await read('bath'), tile = before.materials.filter(m => m.type === 'tile').map(m => m.id);
  const seen = await good('look', { job: 'bath', what: 'drawing', surface: 'shower-back-wall', compare: [{ tile: tile[0], pattern: 'grid' }, { tile: tile[1], grout: { look: 'blend' } }] }); assert.match(seen, /A\. [^]*B\. /); assert.deepEqual(await read('bath'), before, 'looking changes nothing');
  const one = await call('look', { job: 'bath', what: 'drawing', surface: 'shower-back-wall', compare: [{ pattern: 'grid' }, { tile: tile[1] }] }); assert.ok(one.failed); assert.match(one.text, /has no tile yet, so give two to four choices, each with a “tile”/);
  const opening = before.surfaces.find(s => s.id === 'shower-right-wall')!.openings[0].id, said = await good('put_in_wall', { job: 'bath', surface: 'shower-right-wall', opening, to_wall: 'shower-left-wall', centered: true }); assert.match(said, /went from Shower right wall to Shower left wall/);
  const after = await read('bath'); assert.equal(after.surfaces.find(s => s.id === 'shower-right-wall')!.openings.length, 0); assert.equal(after.surfaces.find(s => s.id === 'shower-left-wall')!.openings.length, 1); assert.deepEqual(after.surfaces.map(s => s.id), before.surfaces.map(s => s.id));
  const found = await good('find_products', { shelf: 'tile', text: 'marazzi matte', most: 40 }); assert.ok(found.length < 9000, `${found.length}`); const [, id, color, size] = /^- ([a-z0-9-]+): ([A-Z][a-z]+) #[0-9a-f]{6}[^;]*; (\d+ x \d+)/m.exec(found)!;
  await good('use_product', { job: 'bath', product: id, item: `${color}, ${size}` });
});
