// All jobs side by side and murals of our own, asked for by a program over MCP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { isTile, readJob } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; };

test('job_result compares all jobs, gives the receipts as a table, and says when something does not go together', async () => {
  for (const name of ['First', 'Second']) { await good('create_job', { name, from: 'kitchen-backsplash' }); await good('job_result', { job: name.toLowerCase(), hours: [{ task: 'walls', on: '2026-12-01', people: 1, hours: 10 }], receipts: [{ on: '2026-12-01', from: 'Daltile', kind: 'materials', amount: 120 }] }); }
  const all = await good('job_result', { all: true }); assert.match(all, /First/); assert.match(all, /Second/); assert.match(all, /not (marked as )?finished/i);
  const table = await good('job_result', { receipts_table: true }); assert.equal(table.match(/Daltile/g)?.length, 2, table); assert.match(table, /120/); const money = await good('job_result', { money_table: true }); assert.match(money, /Date,Job,Client,With,What,In,Out/); assert.equal(money.match(/,Daltile,Materials,,120,/g)?.length, 2, money);
  for (const [args, says] of [[{}, /Give “job”/], [{ job: 'first', keep: true }, /“keep” goes with “all”/], [{ all: true, job: 'first' }, /is for one job/]] as const) { const a = await call('job_result', args); assert.equal(a.failed, true, a.text); assert.match(a.text, says); }
});
test('a mural of ours is listed, laid by its name and drawn anew for another size', async () => {
  const list = await good('picture_on_tile', { job: 'first', art: 'murals' }); for (const id of ['hill-country', 'koi-pond', 'wisteria', 'flower-jar', 'kitchen-garden']) assert.match(list, new RegExp(`${id}/`));
  const now = async () => readJob((await app.read('first')).text), job = await now(), wall = job.surfaces.find(s => s.type === 'wall' && job.layers.some(l => l.surface === s.id && l.type === 'field' && isTile(job.materials.find(m => m.id === l.material)!)))!;
  await good('picture_on_tile', { job: 'first', art: 'kitchen-garden', surfaces: [wall.id], width: '36 in', height: '16 in' }); const laid = (await now()).prints!.at(-1)!, art = (await now()).artworks!.find(a => a.id === laid.art)!;
  await good('picture_on_tile', { job: 'first', change: laid.id, width: '24 in', height: '16 in' }); const next = await now(), p = next.prints!.at(-1)!; assert.equal(next.prints!.length, 1); assert.ok(p.size[0] < laid.size[0]); assert.notDeepEqual(next.artworks!.find(a => a.id === p.art), art, 'not only cropped or pressed together');
  const a = await call('picture_on_tile', { job: 'first', art: 'no-such', surfaces: [wall.id] }); assert.equal(a.failed, true); assert.match(a.text, /hill-country/);
});
