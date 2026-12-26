// Suggested designs over MCP: what could go in one place of a design, the design with that tile, laid in the job, and errors that say what to do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };

test('colors from a picture the user showed: the nearest real tile, how near it comes, and errors that say what to give', async () => {
  await call('create_job', { name: 'Picture' }); await call('add_space', { job: 'picture', name: 'Fireplace', space: { kind: 'fireplace' } });
  const like = { walls: { color: '#4f6f62', made: 'glaze' } }, ask = (more: object) => call('suggest_designs', { job: 'picture', ...more }), a = await ask({ like }); assert.equal(a.failed, false, a.text); assert.match(a.text, /(Close to|Near) your picture[^:]*, #4f6f62: this tile is drawn as #[0-9a-f]{6}/);
  const id = / \((fire-[a-z]+-\d)\)\./.exec(a.text)![1], added = await ask({ like, add: [id] }); assert.equal(added.failed, false, added.text); assert.match((await app.read('picture')).text, /Its colors follow a picture you liked/);
  assert.match((await ask({ like, color: 'green' })).text, /not both/); assert.match((await ask({ like: { walls: { color: 'green' } } })).text, /six hex digits/);
});

test('a fireplace: four designs, one tile of the second changed, and that design laid', async () => {
  await call('create_job', { name: 'Fire' }); assert.equal((await call('add_space', { job: 'fire', name: 'Fireplace', space: { kind: 'fireplace' } })).failed, false);
  const ask = (more: object = {}) => call('suggest_designs', { job: 'fire', ...more }), first = await ask(); assert.equal(first.failed, false, first.text); assert.equal(first.text.match(/^.+ \(fire-[a-z]+-1\)\. /gm)!.length, 4); assert.equal(first.text.match(/No price yet/g)!.length, 1);
  const near = await ask({ swap: [{ design: 'fire-glaze-1', place: 'face' }] }); assert.equal(near.failed, false, near.text); const items = [...near.text.matchAll(/, item (.+) \((near in color|another color|another size)\)$/gm)].map(m => m[1]); assert.ok(items.length >= 3, near.text);
  const seen = await ask({ swap: [{ design: 'fire-glaze-1', place: 'face', tile: items[0] }] }); assert.ok(seen.text.includes(`item ${items[0]};`), seen.text); assert.match(seen.text, /Nothing is laid yet/); assert.equal(readJob((await app.read('fire')).text).layers.length, 0);
  for (const [swap, says] of [[{ design: 'fire-9', place: 'face' }, /no design “fire-9”.*fire-glaze-1/], [{ design: 'fire-glaze-1', place: 'tread' }, /no tile at “tread”.*face, hearth/], [{ design: 'fire-glaze-1', place: 'hearth', tile: items[0] }, /not for this place \(hearth\)/], [{ design: 'fire-glaze-1', place: 'face', tile: 'nothing' }, /no tile with item number/]] as const) { const a = await ask({ swap: [swap] }); assert.ok(a.failed); assert.match(a.text, says); }
  const laid = await ask({ swap: [{ design: 'fire-glaze-1', place: 'face', tile: items[0] }], use: 'fire-glaze-1' }); assert.equal(laid.failed, false, laid.text);
  const job = readJob((await app.read('fire')).text), l = job.layers.find(l => l.surface === 'fireplace-front') as FieldLayer; assert.equal(job.materials.find(m => m.id === l.material)!.sku, items[0]); assert.equal(new Set(job.layers.map(l => l.surface)).size, job.surfaces.length);
});
