// A shower beside the published limits for a wheelchair, asked for by a program over MCP.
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

test('a roll-in shower is compared, kept as asked for, put into the package and taken out again', async () => {
  const { text } = await call('create_job', { name: 'Access' }), job = /\(id ([a-z0-9-]+)\)/.exec(text)![1]; await good('add_space', { job, space: { kind: 'shower', width: '60 in', depth: '36 in', drain: { type: 'linear', along: 'back' } } });
  const looked = await good('accessible', { job, try: 'roll-in' }); if (process.env.SAY) console.log(looked); assert.match(looked, /2010 ADA Standards/); assert.equal(readJob((await app.read(job)).text).access, undefined, 'trying changes nothing');
  const kept = await good('accessible', { job, shower: 'roll-in' }); assert.ok(readJob((await app.read(job)).text).access); assert.match(kept, /access-board\.gov/); await good('accessible', { job, on: false }); assert.equal(readJob((await app.read(job)).text).access, undefined);
});
