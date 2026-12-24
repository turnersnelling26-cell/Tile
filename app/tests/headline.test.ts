// The headline job, made from nothing through the MCP tools as the owner's LLM would, and compared with the sample that is kept of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Client as App } from '../server/client.ts';
import { fixtureProblems, schedule } from '../src/core/fixtures.ts';
import { isTile, readJob, writeJob } from '../src/core/job.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { presentationHtml } from '../src/share/presentation.ts';
import { buildScene } from '../src/view/scene.ts';
import { headline } from '../samples/hill-country-shower.ts';
import { dist, ending, jobs } from './home.ts';

const kept = readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8');

test('the tools alone build a themed shower with real tile, metal, fixtures and what is behind the tile', async () => {
  const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
  const client = new Client({ name: 'test', version: '1' }), app = new App(`http://127.0.0.1:${port}/`, 'app:test');
  ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
  const job = await headline(async (name, args) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); assert.notEqual(a.isError, true, `${name}: ${text}`); return text; }, async id => (await app.read(id)).text);
  assert.equal(writeJob(job), kept, 'if the change is meant, look at the job and run: node samples/hill-country-shower.ts');
  const listed = ((await client.callTool({ name: 'list_jobs', arguments: {} })).content as { text?: string }[])[0].text!; assert.match(listed, /hill-country-shower/); assert.doesNotMatch(listed, /steps/, 'the list of calls is not a sample to start from');
});

test('the headline job is ready to show and to build from', () => {
  const job = readJob(kept), list = sheets(job), { failed } = buildScene(job);
  assert.deepEqual(failed, []); assert.ok(job.views.length > 0);
  // Every tile, and every fixture, is a real product with a number and the page it was read on.
  for (const m of job.materials.filter(m => isTile(m) && job.layers.some(l => l.type === 'field' && (l.material === m.id || l.mix?.type === 'flowers' && l.mix.material === m.id)))) assert.ok(m.product && m.sku && /https:/.test(m.source), m.name);
  for (const { part } of schedule(job)) assert.ok(part.product && part.sku && /https:/.test(part.source), part.name);
  assert.deepEqual(fixtureProblems(job), []); assert.ok(schedule(job).length >= 8);
  for (const s of list) assert.deepEqual(s.problems.filter(p => /movement joint|corner|do not meet|cannot be|nowhere|overlap|limit is/i.test(p)), [], s.surface.name);
  assert.match(packageHtml(job, 'today', list), /T17297-RB/); assert.match(presentationHtml(job, 'today', list), /SHDR-1660760-06/);
});
