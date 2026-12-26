// Glass made to measure over MCP: read without changing anything, typed in, taken back, and on paper; errors that say what to do.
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

test('shower_glass: what is known and not, typed like a tape says it, and the sheet in the package', async () => {
  await good('create_job', { name: 'Bath' }); assert.match(await good('shower_glass', { job: 'bath' }), /There is no shower/);
  await good('add_space', { job: 'bath', name: 'Shower', space: { kind: 'shower', width: '60 in', depth: '36 in' } }); await good('lay_tile', { job: 'bath', surfaces: 'all', tile: 'white-gloss-3x6' }); const first = await good('shower_glass', { job: 'bath' }), before = await kept();
  assert.match(first, /no glass asked for yet/); assert.match(first, /Height of the glass: NOT KNOWN/); assert.equal(before.glass, undefined);
  const typed = await good('shower_glass', { job: 'bath', openings: [{ stands: 'door', height: `6' 6"`, hinges: 'left', pane_width: '28 in', width_bottom: '59 1/4 in', lean_left: '3/8 in', lean_right: '-1/8 in' }] });
  assert.match(typed, /Glass made to measure: started/); assert.match(typed, /Width at the bottom: 59 1\/4 in \(taped on site\)/); assert.match(typed, /Hinges, seen from outside: left/); assert.match(typed, /WOOD: Shower left wall: it carries the hinges/);
  const [g] = (await kept()).glass!; assert.deepEqual(g, { surface: 'shower-curb-top', side: 0, use: 'door', height: inches(78), widths: { bottom: inches(59.25) }, lean: { left: inches(0.375), right: -inches(0.125) }, hinge: 'left', pane: inches(28) });
  // One more size does not take the others away.
  await good('shower_glass', { job: 'bath', openings: [{ width_top: '59 in' }] }); assert.deepEqual((await kept()).glass![0].widths, { bottom: inches(59.25), top: inches(59) });
  assert.match(await good('save_package', { job: 'bath' }), /glass-order\.pdf \(2 pages/);
  for (const [opening, says] of [[{ opening: 'door-1' }, /no opening “door-1”.*shower-curb-top \(Shower curb\)/], [{ height: '0 in' }, /height must be more than zero/i], [{ height: 'tall' }, /not a length/]] as const) { const a = await call('shower_glass', { job: 'bath', openings: [opening] }); assert.ok(a.failed); assert.match(a.text, says); }
  await good('shower_glass', { job: 'bath', openings: [{ forget: true }] }); assert.equal((await kept()).glass, undefined);
});

test('over a tub: its rim, and what is not for a tub is refused for a shower', async () => {
  const read = async (id: string) => readJob((await app.read(id)).text);
  await good('create_job', { name: 'Tub bath' }); await good('add_space', { job: 'tub-bath', name: 'Tub', space: { kind: 'tub', width: '60 in', depth: '32 in', rim: '20 in' } }); await good('lay_tile', { job: 'tub-bath', surfaces: 'all', tile: 'white-gloss-3x6' });
  await good('choose_fixtures', { job: 'tub-bath' }); const first = await good('shower_glass', { job: 'tub-bath' }); assert.match(first, /outside the tub/); assert.match(first, /Width of the front rim of the tub: NOT KNOWN/); assert.match(first, /Shower head: (at the (left|right) end|on the wall behind the tub) \(from the drawing\)/); assert.match(first, /Width at the bottom: 59 \S+ in|Width at the bottom: 59 in/);
  const typed = await good('shower_glass', { job: 'tub-bath', openings: [{ stands: 'fixed', height: '58 in', pane_width: '34 in', from_left: 0, rim_width: '3 in', higher_at_right: '-1/8 in', falls_in: '1/8 in', shower_head: 'left', lean_left: '1/4 in' }] });
  assert.match(typed, /Rim of the tub, from left to right: 1\/8 in higher at the left \(taped on site\)/); assert.match(typed, /WOOD: Tub left wall: it holds the edge of the glass\. .*over the front rim of the tub, with its middle about/); assert.match(typed, /whether its rim carries this glass/);
  const [g] = (await read('tub-bath')).glass!; assert.deepEqual([g.rim, g.rise, g.fall, g.head], [inches(3), -inches(0.125), inches(0.125), 'left']); assert.match(await good('save_package', { job: 'tub-bath' }), /glass-order\.pdf/);
  const wrong = await call('shower_glass', { job: 'bath', openings: [{ rim_width: '3 in' }] }); assert.ok(wrong.failed); assert.match(wrong.text, /Shower curb is not a tub/);
});
