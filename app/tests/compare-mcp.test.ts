// Two to four looks of the same tiled wall in one picture over MCP, so that a program chooses with its eyes and not by names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'ignore' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
type Part = { type: string; text?: string; data?: string };
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 180000 }), c = a.content as Part[]; return { failed: a.isError === true, text: c.map(x => x.text ?? '').join(''), jpeg: c.find(x => x.type === 'image')?.data }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a; };
/** Width and height from the frame header of a JPEG. */
function sizeOf(b: Buffer): [number, number] { for (let i = 2; i < b.length;) { const mark = b[i + 1]; if (mark >= 0xc0 && mark <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return [0, 0]; }

test('look compares up to four choices from one place, and leaves the job as it was', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job: 'bath', space: { kind: 'shower', width: '60 in', depth: '36 in' } });
  await good('lay_tile', { job: 'bath', surfaces: 'walls', tile: 'white-gloss-3x6' });
  const before = (await app.read('bath')).text, wall = 'shower-back-wall';
  const three = await good('look', { job: 'bath', surface: wall, compare: [{}, { pattern: 'herringbone' }, { grout: { look: 'strong' } }] });
  // By hand: 1500 x 1000 shared by three is 500 x 750 each, side by side with 8 px between them, and a line of words above that is 5.5% of 750.
  assert.deepEqual(sizeOf(Buffer.from(three.jpeg!, 'base64')), [1516, 791]); if (process.env.SCREENSHOTS) writeFileSync(`${process.env.SCREENSHOTS}/compare-3.jpg`, Buffer.from(three.jpeg!, 'base64'));
  assert.match(three.text, /A\. As laid: .*3 x 6.*\nB\. .*herringbone.*\nC\. .*running bond/);
  const two = await good('look', { job: 'bath', surface: wall, what: 'drawing', compare: [{ pattern: 'grid' }] }); assert.deepEqual(sizeOf(Buffer.from(two.jpeg!, 'base64')), [1508, 791]); assert.match(two.text, /A\. As laid.*\nB\. .*grid/);
  assert.equal((await app.read('bath')).text, before, 'nothing was changed');
  for (const [args, why] of [[{ compare: [{}, {}] }, /surface/], [{ surface: wall, compare: [{}, { tile: 'moon' }] }, /Choice B: .*moon/], [{ surface: wall, compare: [{}] }, /two to four/], [{ surface: wall, what: 'boards', compare: [{}, { pattern: 'grid' }] }, /./]] as const) { const a = await call('look', { job: 'bath', ...args }); assert.ok(a.failed); assert.match(a.text, why); }
});
