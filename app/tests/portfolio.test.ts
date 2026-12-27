// The rooms of real tile shown first on the start page: made from nothing through the MCP tools, the same as the samples kept of them, of tile one can buy, and without a problem left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Client as App } from '../server/client.ts';
import { isTile, readJob, writeJob } from '../src/core/job.ts';
import { sheets } from '../src/install/package.ts';
import { buildScene } from '../src/view/scene.ts';
import { headline, ROOMS } from '../samples/hill-country-shower.ts';
import { dist, ending, jobs } from './home.ts';

const read = (name: string) => readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8');

test('the tools alone build each room as it is kept, and find nothing wrong with it', async () => {
  const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
  const client = new Client({ name: 'test', version: '1' }), app = new App(`http://127.0.0.1:${port}/`, 'app:test');
  ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
  for (const name of ROOMS) {
    let checked = '';
    const job = await headline(async (tool, args) => { const a = await client.callTool({ name: tool, arguments: args }, { timeout: 120000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); assert.notEqual(a.isError, true, `${name}, ${tool}: ${text}`); if (tool === 'check_job') checked = text; return text; }, async id => (await app.read(id)).text, name);
    assert.match(checked, /^0 problems/, name);
    assert.equal(writeJob(job), read(name), `if the change is meant, look at the job and run: node samples/hill-country-shower.ts ${name}`);
  }
});

test('every room is composed of real tile, has a view and a picture for the start page', () => {
  for (const name of ROOMS) {
    const job = readJob(read(name)), used = job.materials.filter(m => isTile(m) && job.layers.some(l => l.type === 'field' && l.material === m.id));
    assert.ok(job.composed?.length, name); assert.ok(used.length > 0, name); for (const m of used) assert.ok(m.product && m.sku && /https:/.test(m.source), `${name}: ${m.name}`);
    assert.ok(job.views.length > 0, name); assert.deepEqual(buildScene(job).failed, [], name);
    for (const s of sheets(job)) assert.deepEqual(s.problems.filter(p => !/^(No wet slip resistance|Not known if)/.test(p)), [], `${name}, ${s.surface.name}`); // what the maker does not say is a thing to ask, and stays on the sheet
    assert.ok(existsSync(new URL(`../src/assets/samples/${name}.webp`, import.meta.url)), `node tools/sample-pictures.ts ${name}`);
  }
});
