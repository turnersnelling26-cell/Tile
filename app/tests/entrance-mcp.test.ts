// The entrance of a shower without a curb over MCP: what the contractor decided goes into the job, is no longer asked, and can be taken back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob } from '../src/core/job.ts';
import { inches } from '../src/core/units.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, kept = async () => readJob((await app.read('bath')).text);

test('build_up keeps how the floors meet and how far the membrane runs, and says so', async () => {
  await good('create_job', { name: 'Bath' });
  await good('add_space', { job: 'bath', name: 'Room', space: { kind: 'room', width: '10 ft', depth: '9 ft' } });
  await good('add_space', { job: 'bath', name: 'Shower', space: { kind: 'shower', width: '48 in', depth: '48 in', curb: null } }); await good('lay_tile', { job: 'bath', surfaces: 'all', tile: 'white-gloss-3x6' });
  const open = await good('build_up', { job: 'bath' }); assert.match(open, /ENTRANCE WITHOUT A CURB/); assert.match(open, /How far does the waterproofing go on/); assert.equal((await kept()).entry, undefined);
  const said = await good('build_up', { job: 'bath', entrance: { floor: 'joists-lower', agreed: '1 5/8 in, with the framer', membrane: '3 ft' } });
  assert.deepEqual((await kept()).entry, { floor: 'joists-lower', note: '1 5/8 in, with the framer', membrane: inches(36) }); assert.doesNotMatch(said, /How far does the waterproofing go on/);
  const plan = await good('work_plan', { job: 'bath' }); assert.match(plan, /recess \(/); assert.match(plan, /FLOORS LEVEL AT THE SHOWER ENTRANCE/); assert.match(plan, /1 5\/8 in, with the framer/);
  // One of them does not take the others away, and all can be opened again.
  await good('build_up', { job: 'bath', entrance: { membrane: 'whole' } }); assert.deepEqual((await kept()).entry, { floor: 'joists-lower', note: '1 5/8 in, with the framer', membrane: 'whole' });
  await good('build_up', { job: 'bath', entrance: { floor: 'open', agreed: '', membrane: 'open' } }); assert.equal((await kept()).entry, undefined);
  await good('create_job', { name: 'Hall' }); await good('add_space', { job: 'hall', name: 'Shower', space: { kind: 'shower', width: '60 in', depth: '36 in', curb: { height: '4 in', width: '4 in' } } });
  const no = await call('build_up', { job: 'hall', entrance: { floor: 'other' } }); assert.ok(no.failed); assert.match(no.text, /this job has none/);
});
