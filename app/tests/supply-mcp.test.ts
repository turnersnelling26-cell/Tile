// Orders to suppliers over MCP: written from the buying list, checked in, compared with a drawing that changed, and in the package.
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
const call = async (args: Record<string, unknown>, name = 'supplier_orders') => { const a = await client.callTool({ name, arguments: { job: 'bath', ...args } }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; }, good = async (args: Record<string, unknown>, name?: string) => { const a = await call(args, name); assert.equal(a.failed, false, a.text); return a.text; }, kept = async () => readJob((await app.read('bath')).text);

test('the tile goes to one supplier, comes in two shades, and an order that was sent stays', async () => {
  const made = await client.callTool({ name: 'create_job', arguments: { name: 'Bath', from: 'marble-bathroom' } }); assert.ok(!made.isError, JSON.stringify(made.content));
  const first = await good({}); assert.match(first, /On no order yet:\n  Tile and stone \(tile\):/); const key = /\((material\/[^)]+)\)/.exec(first)![1];
  const wrote = await good({ write: { to: 'Daltile showroom', what: ['tile'], needed_by: '2020-01-02', deliver_to: '12 Oak St' } }); assert.match(wrote, /^Written, not sent/); assert.match(wrote, /Order 1 to Daltile showroom[^\n]*not marked as sent, needed by 2020-01-02, LATE/); assert.doesNotMatch(wrote, /Tile and stone \(tile\):/);
  assert.match((await call({ write: { to: 'X', what: ['tile'] } })).text, /ordered already/); assert.match((await call({ write: { to: 'X', what: ['part/none'] } })).text, /nothing “part\/none”/); assert.match((await call({ came: { order: 7, lines: [{ what: key, count: 1 }] } })).text, /no order 7\. There are: 1 to Daltile showroom/);
  await good({ came: { order: 1, lines: [{ what: key, count: 1, lot: 'A12' }] } }); assert.match(await good({ came: { order: 1, lines: [{ what: key, count: 1, lot: 'B04' }] } }), /Look at this: .*2 lots \(A12, B04\)/); assert.equal((await kept()).site.lots[0].lot, 'A12, B04');
  assert.match((await call({ take_back: 1 })).text, /came already/); await good({}, 'undo'); assert.match(await good({}), /1 here, lot A12/);
  assert.match(await good({}), /over all jobs: Daltile showroom\. Write/);
  const two = await good({ write: { to: 'Supply house', what: ['setting'] } }); assert.match(two, /Order 2 to Supply house/); assert.doesNotMatch(await good({ take_back: 2 }), /Order 2/);
});
