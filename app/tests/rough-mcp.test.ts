// A rough price for the first phone call, asked for by a program over MCP.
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

test('it asks for what is missing, keeps what the user says, and makes the job', async () => {
  const none = await good('rough_price', { spaces: [{ kind: 'floor', width: "10'", depth: '96 in' }] }); assert.match(none, /NO PRICE YET for a floor of 10' x 8'\. Ask the user for: what tile costs a sq ft; what everything besides tile costs a sq ft where it stays dry; a rate for “Set floor tile”/); assert.doesNotMatch(none, /For the client/);
  const told = await good('rough_price', { spaces: [{ kind: 'floor', width: "10'", depth: '96 in' }], costs: { tile: [9, 4], dry: 3 }, rates: [{ work: 'Set floor tile', rate: 14 }] }); assert.match(told, /ROUGH PRICE: \$1,700 to \$2,400[^]*For the client:[^]*not a quote/);
  const next = await good('rough_price', { spaces: [{ kind: 'floor' }], make_job: { name: 'Lane floor', client: 'Pat Lane' } }); assert.match(next, /ROUGH PRICE: \$1,700 to \$2,400[^]*Not said, so a usual size stands in: width of the floor, depth of the floor[^]*Made the job lane-floor/);
  const job = await read('lane-floor'); assert.equal(job.client, 'Pat Lane'); assert.match(job.notes, /Rough price told on [^:]*: \$1,700 to \$2,400/); assert.equal(job.layers.length, 0);
  const a = await call('rough_price', { spaces: [{ kind: 'floor' }], rates: [{ work: 'Paint', rate: 1 }] }); assert.ok(a.failed); assert.match(a.text, /No work here is called “Paint”\. There is: Set floor tile/); assert.ok((await call('rough_price', { spaces: [{ kind: 'floor', width: 'wide' }] })).failed);
});
