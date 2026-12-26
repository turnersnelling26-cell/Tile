// A neo-angle shower over MCP: in a corner of a room, tiled, built up, with the curb as it is bought and nothing left open at its corners.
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
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, kept = async () => readJob((await app.read('bath')).text), job = 'bath';

test('a neo-angle shower in the right corner of a bathroom', async () => {
  await good('create_job', { name: 'Bath' }); await good('add_space', { job, space: { kind: 'room', width: '8 ft', depth: '7 ft' } });
  const wrong = await call('add_space', { job, in: { floor: 'room-floor', wall: 'back' }, space: { kind: 'shower', width: '38 in', depth: '38 in', walls: { left: true }, neo_angle: {} } }); assert.equal(wrong.failed, true); assert.match(wrong.text, /Leave “walls” away/);
  const made = await good('add_space', { job, in: { floor: 'room-floor', wall: 'back' }, space: { kind: 'shower', width: '38 in', depth: '38 in', neo_angle: { corner: 'right' } } }); assert.match(made, /Shower floor, entrance/); assert.match(made, /sheet for the glass shop/);
  // In the corner without having been told where: its right wall stands on the right wall of the room, 96 in along.
  assert.equal(Math.round((await kept()).surfaces.find(s => s.id === 'shower-right-wall')!.place.x), Math.round(inches(96)));
  await good('lay_tile', { job, surfaces: 'all', tile: 'white-gloss-3x6' }); await good('build_up', { job, system: 'schluter' }); assert.match(await good('build_up', { job, fit_curb: true }), /both ends cut 22\.5° from square/); await good('set_behind_and_edges', { job });
  const now = await kept(); assert.equal(now.parts.find(p => p.role === 'slanted-corners')?.sku, 'KERSB 135 K');
  const check = await good('check_job', { job }); assert.doesNotMatch(check, /only a miter|Far from square|does not allow|Neither tile covers|No movement joint/);
  const glass = await good('shower_glass', { job, openings: [{ opening: 'shower-curb-top', stands: 'door', height: '76 in' }] }); assert.match(glass, /angle between the two panes, inside the shower: 135°/);
  assert.match(await good('save_package', { job }), /glass-order\.pdf/);
});
