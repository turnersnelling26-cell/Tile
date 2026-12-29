// The real MCP server and launcher with sign-in on: they start the app, work and take pictures without a password, and turn sign-in off for an owner who forgot it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client as Mcp } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob, writeJob } from '../src/core/job.ts';
import { keyOf, People } from '../server/people.ts';
import { Store } from '../server/store.ts';
import { dist, ending, jobs } from './home.ts';

test('the assistant works and sees with sign-in on, and the launcher can turn it off', async () => {
  await new People(jobs).start('Sam', 'four white tiles'); new Store(jobs).create(writeJob({ ...readJob(readFileSync(new URL('../samples/star-entry.json', import.meta.url), 'utf8')), id: 'hall', name: 'Star hall' }), 'app:1');
  const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
  const env = { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, at = (f: string) => fileURLToPath(new URL(`../server/${f}`, import.meta.url)), launch = (...flags: string[]) => execFileSync(process.execPath, [at('launch.ts'), ...flags], { env, encoding: 'utf8' });
  const mcp = new Mcp({ name: 'test', version: '1' }); await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [at('mcp.ts')], env, stderr: 'inherit' })); ending.push(async () => { await mcp.close(); try { launch('--stop'); } catch { /* stopped already */ } await new Promise(d => setTimeout(d, 500)); });
  assert.equal((await fetch(`http://127.0.0.1:${port}/api/jobs`)).status, 401); assert.ok(keyOf(jobs));
  const list = await mcp.callTool({ name: 'list_jobs', arguments: {} }); assert.match((list.content as { text: string }[])[0].text, /Star hall/);
  const look = await mcp.callTool({ name: 'look', arguments: { job: 'hall' } }, { timeout: 120000 }); assert.ok(!look.isError, JSON.stringify(look.content).slice(0, 300)); assert.ok((look.content as { type: string }[]).some(c => c.type === 'image'));
  assert.match(launch('--sign-in-off', '--quiet'), /Sign-in is off/); assert.equal((await fetch(`http://127.0.0.1:${port}/api/jobs`)).status, 200); assert.equal(new People(jobs).list().length, 1, 'the people are kept');
  assert.match(launch('--stop'), /stopped/); assert.match(launch('--help'), /--sign-in-off/);
});
